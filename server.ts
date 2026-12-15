import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GAME_MODES_CATALOG } from './src/shared/content';
import {
  applyFavorChoice,
  applyLevelChoice,
  applyShopAction,
  createInitialGameState,
  stepGameState,
} from './src/shared/engine';
import { isPvPMode } from './src/shared/modes';
import {
  CharacterId,
  ChatMessageEntry,
  ClientMessage,
  CosmeticLoadout,
  CustomGameRules,
  DistrictId,
  GameMode,
  GameState,
  LiveEventId,
  LobbyMember,
  LobbyState,
  MatchmakingStatus,
  OnlineDashboardSnapshot,
  PlayerInput,
  PublicRoomSummary,
  RankTierId,
  ServerMessage,
  ServerRegion,
} from './src/shared/types';
import { sanitizeChatText, verifySessionToken } from './src/server/auth';
import {
  applyMatchProgressionToUser,
  createDatabase,
  getAuthenticatedUser,
} from './src/server/db';
import { createSocialRouter } from './src/server/socialRoutes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface SocketUser {
  ws: WebSocket;
  userId: string | null;
  displayName: string;
  characterId: CharacterId;
  rankTier: RankTierId;
  rankPoints: number;
  accountLevel: number;
  clanId: string | null;
  clanTag: string | null;
  appearOffline: boolean;
  roomCode: string | null;
  playerId: string | null;
  spectatingRoomCode: string | null;
  chatTimestamps: number[];
}

interface RoomPlayer {
  playerId: string;
  userId?: string;
  sessionToken: string;
  name: string;
  characterId: CharacterId;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  team: string;
  rankTier?: RankTierId;
  cosmetics?: CosmeticLoadout;
  clanTag?: string | null;
  ws: WebSocket | null;
  latestInput: PlayerInput;
}

interface Room {
  roomCode: string;
  district: DistrictId;
  mode: GameMode;
  region: ServerRegion;
  isPublic: boolean;
  isRanked: boolean;
  botBackfill: boolean;
  maxPlayers: number;
  started: boolean;
  matchFinalized: boolean;
  eventId: LiveEventId | null;
  customRules?: CustomGameRules;
  members: RoomPlayer[];
  spectators: Set<WebSocket>;
  gameState: GameState | null;
  lastTickTime: number;
  snapshotCounter: number;
}

interface QueueTicket {
  ws: WebSocket;
  userId: string | null;
  name: string;
  characterId: CharacterId;
  mode: GameMode;
  district: DistrictId;
  ranked: boolean;
  region: ServerRegion;
  rankPoints: number;
  fillBots: boolean;
  cosmetics?: CosmeticLoadout;
  clanTag?: string | null;
  rankTier: RankTierId;
  joinedAt: number;
}

const db = createDatabase();
const rooms = new Map<string, Room>();
const socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();
const socketUsers = new Map<WebSocket, SocketUser>();
const matchmakingQueue: QueueTicket[] = [];
const globalChatHistory: ChatMessageEntry[] = [];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function defaultInput(): PlayerInput {
  return {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    manualAim: false,
    dodgePressed: false,
    abilityPressed: false,
    interactHeld: false,
    interactPressed: false,
    throwBagPressed: false,
    pingPressed: false,
  };
}

function sendMsg(ws: WebSocket | null, msg: ServerMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getPresenceForUser(uid: string): {
  status: 'online' | 'in_match' | 'searching' | 'offline';
  mode: string | null;
  roomCode: string | null;
  partyPublic: boolean;
} {
  for (const su of socketUsers.values()) {
    if (su.userId === uid) {
      if (su.appearOffline) {
        return { status: 'offline', mode: null, roomCode: null, partyPublic: false };
      }
      if (matchmakingQueue.some((q) => q.ws === su.ws)) {
        const q = matchmakingQueue.find((t) => t.ws === su.ws)!;
        return { status: 'searching', mode: q.mode, roomCode: null, partyPublic: false };
      }
      if (su.roomCode) {
        const r = rooms.get(su.roomCode);
        return {
          status: r?.started ? 'in_match' : 'online',
          mode: r?.mode ?? null,
          roomCode: su.roomCode,
          partyPublic: Boolean(r?.isPublic),
        };
      }
      return { status: 'online', mode: null, roomCode: null, partyPublic: false };
    }
  }
  return { status: 'offline', mode: null, roomCode: null, partyPublic: false };
}

function notifyUserSockets(uid: string, payload: unknown): void {
  const raw = JSON.stringify(payload);
  for (const su of socketUsers.values()) {
    if (su.userId === uid && su.ws.readyState === WebSocket.OPEN) {
      su.ws.send(raw);
    }
  }
}

function buildPresencePayload(): {
  dashboard: OnlineDashboardSnapshot;
  publicRooms: PublicRoomSummary[];
} {
  const seenUsers = new Set<string>();
  const players: OnlineDashboardSnapshot['players'] = [];
  let inMatch = 0;
  let searching = 0;
  let available = 0;

  for (const su of socketUsers.values()) {
    if (!su.userId || su.appearOffline) continue;
    if (seenUsers.has(su.userId)) continue;
    seenUsers.add(su.userId);

    const p = getPresenceForUser(su.userId);
    if (p.status === 'offline') continue;
    if (p.status === 'in_match') inMatch += 1;
    else if (p.status === 'searching') searching += 1;
    else available += 1;

    players.push({
      userId: su.userId,
      username: su.displayName,
      avatarId: su.characterId,
      accountLevel: su.accountLevel,
      rankTier: su.rankTier,
      status: p.status,
      mode: p.mode as GameMode | null,
      roomCode: p.roomCode,
      partyPublic: p.partyPublic,
      clanTag: su.clanTag,
    });
  }

  const publicRooms: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.started) continue;
    const host = room.members.find((m) => m.isHost) || room.members[0];
    publicRooms.push({
      roomCode: room.roomCode,
      hostName: host?.name || 'Host',
      mode: room.mode,
      district: room.district,
      region: room.region,
      playerCount: room.members.length,
      maxPlayers: room.maxPlayers,
      isRanked: room.isRanked,
      eventId: room.eventId,
    });
  }

  return {
    dashboard: {
      totalOnline: players.length,
      inMatch,
      searching,
      available,
      players,
    },
    publicRooms,
  };
}

function broadcastPresence(): void {
  const payload = buildPresencePayload();
  const raw = JSON.stringify({ type: 'presence_update', ...payload } satisfies ServerMessage);
  for (const su of socketUsers.values()) {
    if (su.ws.readyState === WebSocket.OPEN) {
      su.ws.send(raw);
    }
  }
}

function toLobbyState(room: Room): LobbyState {
  const members: LobbyMember[] = room.members.map((m) => ({
    playerId: m.playerId,
    userId: m.userId,
    name: m.name,
    characterId: m.characterId,
    ready: m.ready,
    isHost: m.isHost,
    connected: m.connected,
    team: m.team,
    rankTier: m.rankTier,
    cosmetics: m.cosmetics,
    clanTag: m.clanTag,
  }));
  return {
    roomCode: room.roomCode,
    district: room.district,
    mode: room.mode,
    region: room.region,
    isPublic: room.isPublic,
    isRanked: room.isRanked,
    botBackfill: room.botBackfill,
    maxPlayers: room.maxPlayers,
    started: room.started,
    eventId: room.eventId,
    customRules: room.customRules,
    members,
  };
}

function broadcastLobby(room: Room): void {
  const payload: ServerMessage = { type: 'lobby_update', lobby: toLobbyState(room) };
  for (const m of room.members) {
    sendMsg(m.ws, payload);
  }
}

function sanitizeSpectatorState(room: Room, rawState: GameState): { state: GameState; restricted: boolean } {
  const competitive = room.isRanked || isPvPMode(room.mode);
  if (!competitive) {
    return { state: rawState, restricted: false };
  }
  // Hide hostile player exact coordinates & hide enemy fog-of-war info in competitive matches
  const filtered: GameState = {
    ...rawState,
    players: rawState.players.map((p) =>
      p.team === 'syndicate' || !isPvPMode(room.mode)
        ? p
        : { ...p, x: -9999, y: -9999 }
    ),
  };
  return { state: filtered, restricted: true };
}

function broadcastState(room: Room, type: 'match_started' | 'state_snapshot'): void {
  if (!room.gameState) return;
  const payload: ServerMessage = { type, state: room.gameState };
  const raw = JSON.stringify(payload);
  for (const m of room.members) {
    if (m.ws && m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(raw);
    }
  }
  if (room.spectators.size > 0 && type === 'state_snapshot') {
    const { state: specState, restricted } = sanitizeSpectatorState(room, room.gameState);
    const specRaw = JSON.stringify({
      type: 'spectate_state',
      roomCode: room.roomCode,
      state: specState,
      restricted,
    } satisfies ServerMessage);
    for (const sws of room.spectators) {
      if (sws.readyState === WebSocket.OPEN) {
        sws.send(specRaw);
      } else {
        room.spectators.delete(sws);
      }
    }
  }
}

function sanitizeName(raw: string): string {
  const trimmed = (raw || '').trim().slice(0, 18);
  return trimmed || 'Operative';
}

function startRoomMatch(room: Room): void {
  room.started = true;
  room.matchFinalized = false;
  room.gameState = createInitialGameState({
    mode: room.mode,
    district: room.district,
    eventId: room.eventId,
    customRules: room.customRules,
    botBackfill: room.botBackfill,
    isCompetitive: room.isRanked,
    players: room.members.map((m, idx) => ({
      id: m.playerId,
      userId: m.userId,
      name: m.name,
      characterId: m.characterId,
      isHost: m.isHost,
      team: m.team || (isPvPMode(room.mode) ? (idx % 2 === 0 ? 'syndicate' : 'cartel') : 'crew'),
      cosmetics: m.cosmetics,
    })),
  });
  for (const m of room.members) {
    const sp = room.gameState.players.find((p) => p.id === m.playerId);
    if (sp) sp.connected = m.connected;
  }
  room.lastTickTime = Date.now();
  broadcastState(room, 'match_started');
  broadcastPresence();
}

function finalizeRoomMatch(room: Room): void {
  if (!room.gameState || room.matchFinalized) return;
  room.matchFinalized = true;
  const gs = room.gameState;
  const matchId = crypto.randomUUID().slice(0, 12);
  const now = Date.now();
  const winnerTeam =
    gs.winnerTeam || (gs.phase === 'victory' ? 'crew' : 'enemies');

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO matches (id, mode, district, region, winner_team, duration_sec, waves_cleared, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      matchId,
      gs.mode,
      gs.district,
      room.region,
      winnerTeam,
      Math.round(gs.elapsedSeconds),
      gs.wave,
      now
    );

    const sortedPlayers = [...gs.players].sort((a, b) => b.kills - a.kills || b.damageDealt - a.damageDealt);

    sortedPlayers.forEach((p, idx) => {
      const won =
        gs.phase === 'victory' &&
        (gs.winnerPlayerId
          ? gs.winnerPlayerId === p.id
          : gs.winnerTeam
            ? gs.winnerTeam === p.team
            : true);

      let rankDelta = 0;
      let promotedTo: RankTierId | null = null;
      let unlockedAch: string[] = [];

      if (p.userId && !p.isBot) {
        const res = applyMatchProgressionToUser(db, {
          userId: p.userId,
          won,
          kills: p.kills,
          deaths: p.deaths,
          wavesCleared: gs.wave,
          heists: p.heistsCompleted,
          combos: p.combosTriggered,
          characterId: p.characterId,
          weaponDamage: p.weaponDamage,
          isCompetitive: room.isRanked || gs.mode === 'ranked_arena',
          abandoned: !p.connected && room.isRanked,
          elapsedSec: gs.elapsedSeconds,
          bossDefeated: gs.phase === 'victory' && (gs.mode === 'standard' || gs.mode === 'boss_rush'),
          heatCleared: gs.heat,
        });
        rankDelta = res.rankDelta;
        promotedTo = res.promotedTo;
        unlockedAch = res.unlockedAchievements;

        notifyUserSockets(p.userId, {
          type: 'progression_updated',
          rankDelta,
          promotedTo,
          unlockedAchievements: unlockedAch,
        } satisfies ServerMessage);
      }

      db.prepare(
        `INSERT INTO match_players (
          id, match_id, user_id, display_name, is_bot, character_id, team,
          kills, deaths, damage_dealt, heists, rank_delta, placement, weapon_breakdown_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID().slice(0, 12),
        matchId,
        p.userId ?? null,
        p.name,
        p.isBot ? 1 : 0,
        p.characterId,
        p.team,
        p.kills,
        p.deaths,
        Math.round(p.damageDealt),
        p.heistsCompleted,
        rankDelta,
        won ? 1 : idx + 2,
        JSON.stringify(p.weaponDamage)
      );
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Failed to finalize match:', err);
  }
}

function removeFromQueue(ws: WebSocket): void {
  for (let i = matchmakingQueue.length - 1; i >= 0; i--) {
    if (matchmakingQueue[i].ws === ws) {
      matchmakingQueue.splice(i, 1);
    }
  }
}

function processMatchmakingQueue(): void {
  if (matchmakingQueue.length === 0) return;
  const now = Date.now();

  // Group by mode + region + ranked
  const groups = new Map<string, QueueTicket[]>();
  for (const t of matchmakingQueue) {
    const key = `${t.mode}:${t.region}:${t.ranked ? 'r' : 'c'}`;
    const arr = groups.get(key) || [];
    arr.push(t);
    groups.set(key, arr);
  }

  for (const group of groups.values()) {
    const first = group[0];
    const minHumans = first.fillBots ? 1 : isPvPMode(first.mode) ? 2 : 2;
    const waitedSec = (now - first.joinedAt) / 1000;

    // Broadcast queue status to everyone waiting in this bucket
    for (const t of group) {
      sendMsg(t.ws, {
        type: 'matchmaking_update',
        status: {
          searching: true,
          mode: t.mode,
          ranked: t.ranked,
          region: t.region,
          queuedCount: group.length,
          estimatedWaitSec: first.fillBots ? 2 : Math.max(5, 18 - group.length * 4),
          startedAt: t.joinedAt,
        } satisfies MatchmakingStatus,
      });
    }

    const readyToForm =
      group.length >= minHumans && (group.length >= 2 || (first.fillBots && waitedSec >= 1.5));
    if (!readyToForm) continue;

    // Pop up to mode maxPlayers into a new room
    const modeMax = GAME_MODES_CATALOG[first.mode]?.maxPlayers ?? 4;
    const picked = group.slice(0, modeMax);
    for (const p of picked) {
      removeFromQueue(p.ws);
    }

    const roomCode = generateRoomCode();
    const members: RoomPlayer[] = picked.map((t, idx) => {
      const playerId = crypto.randomUUID().slice(0, 8);
      const su = socketUsers.get(t.ws);
      if (su) {
        su.roomCode = roomCode;
        su.playerId = playerId;
      }
      socketMeta.set(t.ws, { roomCode, playerId });
      return {
        playerId,
        userId: t.userId ?? undefined,
        sessionToken: crypto.randomUUID(),
        name: t.name,
        characterId: t.characterId,
        ready: true,
        isHost: idx === 0,
        connected: true,
        disconnectedAt: null,
        team: isPvPMode(first.mode) ? (idx % 2 === 0 ? 'syndicate' : 'cartel') : 'crew',
        rankTier: t.rankTier,
        cosmetics: t.cosmetics,
        clanTag: t.clanTag,
        ws: t.ws,
        latestInput: defaultInput(),
      };
    });

    const room: Room = {
      roomCode,
      district: first.district,
      mode: first.mode,
      region: first.region,
      isPublic: false,
      isRanked: first.ranked,
      botBackfill: first.fillBots,
      maxPlayers: modeMax,
      started: false,
      matchFinalized: false,
      eventId: null,
      members,
      spectators: new Set(),
      gameState: null,
      lastTickTime: now,
      snapshotCounter: 0,
    };
    rooms.set(roomCode, room);

    for (const m of members) {
      sendMsg(m.ws, {
        type: 'matchmaking_update',
        status: {
          searching: false,
          mode: room.mode,
          ranked: room.isRanked,
          region: room.region,
          queuedCount: 0,
          estimatedWaitSec: 0,
          startedAt: 0,
        },
      });
      sendMsg(m.ws, {
        type: 'welcome',
        playerId: m.playerId,
        sessionToken: m.sessionToken,
        roomCode,
        lobby: toLobbyState(room),
      });
    }
    startRoomMatch(room);
  }
}

function handleDisconnect(ws: WebSocket): void {
  removeFromQueue(ws);
  socketUsers.delete(ws);

  // Clean from any spectator lists
  for (const r of rooms.values()) {
    r.spectators.delete(ws);
  }

  const meta = socketMeta.get(ws);
  if (!meta) {
    broadcastPresence();
    return;
  }
  socketMeta.delete(ws);
  const room = rooms.get(meta.roomCode);
  if (!room) {
    broadcastPresence();
    return;
  }

  const member = room.members.find((m) => m.playerId === meta.playerId);
  if (!member) {
    broadcastPresence();
    return;
  }

  member.connected = false;
  member.disconnectedAt = Date.now();
  member.ws = null;

  if (room.gameState) {
    const gp = room.gameState.players.find((p) => p.id === member.playerId);
    if (gp) gp.connected = false;
  }

  if (member.isHost) {
    const nextHost = room.members.find((m) => m.connected);
    if (nextHost) {
      member.isHost = false;
      nextHost.isHost = true;
      if (room.gameState) {
        for (const p of room.gameState.players) {
          p.isHost = p.id === nextHost.playerId;
        }
      }
    }
  }

  broadcastLobby(room);
  broadcastPresence();
}

async function bootstrap(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: rooms.size,
      online: socketUsers.size,
      uptime: process.uptime(),
    });
  });

  app.use(
    '/api',
    createSocialRouter(db, {
      getPresence: getPresenceForUser,
      notifyUser: notifyUserSockets,
    })
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const su: SocketUser = {
      ws,
      userId: null,
      displayName: 'Guest Operative',
      characterId: 'rook',
      rankTier: 'street_rookie',
      rankPoints: 400,
      accountLevel: 1,
      clanId: null,
      clanTag: null,
      appearOffline: false,
      roomCode: null,
      playerId: null,
      spectatingRoomCode: null,
      chatTimestamps: [],
    };
    socketUsers.set(ws, su);
    sendMsg(ws, { type: 'presence_update', ...buildPresencePayload() });
    for (const hist of globalChatHistory.slice(-15)) {
      sendMsg(ws, { type: 'chat_message', message: hist });
    }

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendMsg(ws, { type: 'error', code: 'BAD_JSON', message: 'Invalid packet format.' });
        return;
      }

      if (msg.type === 'ping_server') {
        sendMsg(ws, { type: 'pong', sentAt: msg.sentAt });
        return;
      }

      if (msg.type === 'authenticate') {
        const uid = verifySessionToken(db, msg.token);
        if (uid) {
          const profile = getAuthenticatedUser(db, uid);
          if (profile) {
            su.userId = profile.userId;
            su.displayName = profile.username;
            su.rankTier = profile.rankTier;
            su.rankPoints = profile.rankPoints;
            su.accountLevel = profile.accountLevel;
            su.clanId = profile.clanId;
            su.clanTag = profile.clanTag;
            su.appearOffline = Boolean(msg.appearOffline ?? profile.appearOffline);
          }
        } else {
          su.userId = null;
          su.displayName = sanitizeName(msg.guestName || 'Guest');
          su.clanId = null;
          su.clanTag = null;
          su.appearOffline = false;
        }
        if (msg.characterId) su.characterId = msg.characterId;
        broadcastPresence();
        return;
      }

      if (msg.type === 'chat_send') {
        const now = Date.now();
        su.chatTimestamps = su.chatTimestamps.filter((t) => now - t < 5000);
        if (su.chatTimestamps.length >= 4) {
          sendMsg(ws, { type: 'error', code: 'RATE_LIMIT', message: 'Slow down chat messages.' });
          return;
        }
        su.chatTimestamps.push(now);

        const body = sanitizeChatText(msg.body, true);
        if (!body) return;

        const entry: ChatMessageEntry = {
          id: crypto.randomUUID().slice(0, 10),
          channel: msg.channel,
          senderId: su.userId || su.playerId || 'guest',
          senderName: su.displayName,
          clanTag: su.clanTag,
          body,
          createdAt: now,
        };

        if (msg.channel === 'global') {
          globalChatHistory.push(entry);
          if (globalChatHistory.length > 50) globalChatHistory.shift();
          const pkt = JSON.stringify({ type: 'chat_message', message: entry } satisfies ServerMessage);
          for (const target of socketUsers.values()) {
            if (target.ws.readyState === WebSocket.OPEN) {
              target.ws.send(pkt);
            }
          }
        } else if (msg.channel === 'clan' && su.clanId) {
          if (su.userId) {
            db.prepare(
              `INSERT INTO clan_messages (id, clan_id, sender_id, sender_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)`
            ).run(entry.id, su.clanId, su.userId, su.displayName, body, now);
          }
          for (const target of socketUsers.values()) {
            if (target.clanId === su.clanId && target.ws.readyState === WebSocket.OPEN) {
              sendMsg(target.ws, { type: 'chat_message', message: entry });
            }
          }
        } else if ((msg.channel === 'party' || msg.channel === 'team') && su.roomCode) {
          const room = rooms.get(su.roomCode);
          if (!room) return;
          const senderMember = room.members.find((m) => m.playerId === su.playerId);
          for (const m of room.members) {
            if (msg.channel === 'team' && senderMember && m.team !== senderMember.team) continue;
            sendMsg(m.ws, { type: 'chat_message', message: entry });
          }
        }
        return;
      }

      if (msg.type === 'invite_friend') {
        if (!su.userId || !su.roomCode) {
          sendMsg(ws, { type: 'error', code: 'INVITE_ERR', message: 'Sign in and join a party first.' });
          return;
        }
        const room = rooms.get(su.roomCode);
        if (!room) return;

        const targetPref = db
          .prepare(`SELECT allow_invites FROM user_profiles WHERE user_id = ?`)
          .get(msg.targetUserId) as { allow_invites?: string } | undefined;
        if (targetPref?.allow_invites === 'none') {
          sendMsg(ws, { type: 'error', code: 'INVITE_BLOCKED', message: 'Player disabled party invitations.' });
          return;
        }

        notifyUserSockets(msg.targetUserId, {
          type: 'party_invite',
          invite: {
            id: crypto.randomUUID().slice(0, 10),
            fromUserId: su.userId,
            fromUsername: su.displayName,
            roomCode: room.roomCode,
            mode: room.mode,
            district: room.district,
            createdAt: Date.now(),
          },
        } satisfies ServerMessage);
        return;
      }

      if (msg.type === 'start_matchmaking') {
        removeFromQueue(ws);
        const authedProf = su.userId ? getAuthenticatedUser(db, su.userId) : null;
        matchmakingQueue.push({
          ws,
          userId: su.userId,
          name: su.displayName,
          characterId: msg.characterId || su.characterId,
          mode: msg.mode,
          district: msg.district,
          ranked: Boolean(msg.ranked),
          region: msg.region || 'na-east',
          rankPoints: su.rankPoints,
          fillBots: Boolean(msg.fillBots),
          cosmetics: authedProf?.cosmetics,
          clanTag: su.clanTag,
          rankTier: su.rankTier,
          joinedAt: Date.now(),
        });
        processMatchmakingQueue();
        broadcastPresence();
        return;
      }

      if (msg.type === 'cancel_matchmaking') {
        removeFromQueue(ws);
        sendMsg(ws, {
          type: 'matchmaking_update',
          status: {
            searching: false,
            mode: 'standard',
            ranked: false,
            region: 'na-east',
            queuedCount: 0,
            estimatedWaitSec: 0,
            startedAt: 0,
          },
        });
        broadcastPresence();
        return;
      }

      if (msg.type === 'spectate_room') {
        const code = (msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room || !room.started || !room.gameState) {
          sendMsg(ws, { type: 'error', code: 'SPEC_ERR', message: 'No active match found for that room.' });
          return;
        }
        su.spectatingRoomCode = code;
        room.spectators.add(ws);
        const { state: specState, restricted } = sanitizeSpectatorState(room, room.gameState);
        sendMsg(ws, { type: 'spectate_state', roomCode: code, state: specState, restricted });
        return;
      }

      if (msg.type === 'stop_spectate') {
        if (su.spectatingRoomCode) {
          rooms.get(su.spectatingRoomCode)?.spectators.delete(ws);
          su.spectatingRoomCode = null;
        }
        return;
      }

      if (msg.type === 'create_room') {
        removeFromQueue(ws);
        const roomCode = generateRoomCode();
        const playerId = crypto.randomUUID().slice(0, 8);
        const sessionToken = crypto.randomUUID();
        const name = sanitizeName(msg.name || su.displayName);
        const mode: GameMode = msg.mode || 'standard';
        const maxPlayers =
          mode === 'custom' && msg.customRules
            ? Math.min(20, Math.max(1, msg.customRules.maxPlayers))
            : GAME_MODES_CATALOG[mode]?.maxPlayers ?? 4;

        const host: RoomPlayer = {
          playerId,
          userId: su.userId ?? undefined,
          sessionToken,
          name,
          characterId: msg.characterId || 'rook',
          ready: true,
          isHost: true,
          connected: true,
          disconnectedAt: null,
          team: isPvPMode(mode) ? 'syndicate' : 'crew',
          rankTier: su.rankTier,
          cosmetics: msg.cosmetics,
          clanTag: su.clanTag,
          ws,
          latestInput: defaultInput(),
        };
        const room: Room = {
          roomCode,
          district: msg.district || 'downtown',
          mode,
          region: msg.region || 'na-east',
          isPublic: Boolean(msg.isPublic),
          isRanked: Boolean(msg.isRanked),
          botBackfill: msg.botBackfill !== undefined ? Boolean(msg.botBackfill) : false,
          maxPlayers,
          started: false,
          matchFinalized: false,
          eventId: msg.eventId ?? null,
          customRules: msg.customRules,
          members: [host],
          spectators: new Set(),
          gameState: null,
          lastTickTime: Date.now(),
          snapshotCounter: 0,
        };
        rooms.set(roomCode, room);
        socketMeta.set(ws, { roomCode, playerId });
        su.roomCode = roomCode;
        su.playerId = playerId;
        sendMsg(ws, {
          type: 'welcome',
          playerId,
          sessionToken,
          roomCode,
          lobby: toLobbyState(room),
        });
        broadcastPresence();
        return;
      }

      if (msg.type === 'join_room') {
        removeFromQueue(ws);
        const code = (msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: `Room "${code}" not found.` });
          return;
        }
        if (room.started) {
          sendMsg(ws, { type: 'error', code: 'MATCH_IN_PROGRESS', message: 'Match already in progress in that room.' });
          return;
        }
        if (room.members.length >= room.maxPlayers) {
          sendMsg(ws, { type: 'error', code: 'ROOM_FULL', message: `Room is full (${room.maxPlayers}/${room.maxPlayers}).` });
          return;
        }
        const name = sanitizeName(msg.name || su.displayName);
        if (room.members.some((m) => m.name.toLowerCase() === name.toLowerCase() && m.connected)) {
          sendMsg(ws, { type: 'error', code: 'NAME_TAKEN', message: `Name "${name}" is already in this crew.` });
          return;
        }
        const playerId = crypto.randomUUID().slice(0, 8);
        const sessionToken = crypto.randomUUID();
        const synCount = room.members.filter((m) => m.team === 'syndicate').length;
        const carCount = room.members.filter((m) => m.team === 'cartel').length;
        const team = isPvPMode(room.mode) ? (synCount <= carCount ? 'syndicate' : 'cartel') : 'crew';

        const member: RoomPlayer = {
          playerId,
          userId: su.userId ?? undefined,
          sessionToken,
          name,
          characterId: msg.characterId || 'vee',
          ready: false,
          isHost: false,
          connected: true,
          disconnectedAt: null,
          team,
          rankTier: su.rankTier,
          cosmetics: msg.cosmetics,
          clanTag: su.clanTag,
          ws,
          latestInput: defaultInput(),
        };
        room.members.push(member);
        socketMeta.set(ws, { roomCode: code, playerId });
        su.roomCode = code;
        su.playerId = playerId;
        sendMsg(ws, {
          type: 'welcome',
          playerId,
          sessionToken,
          roomCode: code,
          lobby: toLobbyState(room),
        });
        broadcastLobby(room);
        broadcastPresence();
        return;
      }

      if (msg.type === 'leave_room') {
        const meta = socketMeta.get(ws);
        if (meta) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            const idx = room.members.findIndex((m) => m.playerId === meta.playerId);
            if (idx >= 0) {
              const removed = room.members.splice(idx, 1)[0];
              if (removed.isHost && room.members.length > 0) {
                room.members[0].isHost = true;
              }
              if (room.members.length === 0) rooms.delete(meta.roomCode);
              else broadcastLobby(room);
            }
          }
          socketMeta.delete(ws);
        }
        su.roomCode = null;
        su.playerId = null;
        sendMsg(ws, { type: 'left_room' });
        broadcastPresence();
        return;
      }

      if (msg.type === 'reconnect_room') {
        const code = (msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Session room expired.' });
          return;
        }
        const member = room.members.find((m) => m.sessionToken === msg.sessionToken);
        if (!member) {
          sendMsg(ws, { type: 'error', code: 'SESSION_INVALID', message: 'Session token invalid.' });
          return;
        }
        member.ws = ws;
        member.connected = true;
        member.disconnectedAt = null;
        if (room.gameState) {
          const gp = room.gameState.players.find((p) => p.id === member.playerId);
          if (gp) gp.connected = true;
        }
        socketMeta.set(ws, { roomCode: code, playerId: member.playerId });
        su.roomCode = code;
        su.playerId = member.playerId;
        sendMsg(ws, {
          type: 'welcome',
          playerId: member.playerId,
          sessionToken: member.sessionToken,
          roomCode: code,
          lobby: toLobbyState(room),
        });
        if (room.started && room.gameState) {
          sendMsg(ws, { type: 'match_started', state: room.gameState });
        } else {
          broadcastLobby(room);
        }
        broadcastPresence();
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const member = room.members.find((m) => m.playerId === meta.playerId);
      if (!member) return;

      if (msg.type === 'voice_signal') {
        const target = room.members.find((m) => m.playerId === msg.targetPlayerId);
        if (target?.ws) {
          sendMsg(target.ws, {
            type: 'voice_signal',
            fromPlayerId: member.playerId,
            fromName: member.name,
            signalType: msg.signalType,
            payload: msg.payload,
          });
        }
        return;
      }

      if (msg.type === 'update_lobby') {
        if (msg.characterId) member.characterId = msg.characterId;
        if (typeof msg.ready === 'boolean') member.ready = msg.ready;
        if (msg.team) member.team = msg.team;
        if (member.isHost) {
          if (msg.district) room.district = msg.district;
          if (msg.mode) {
            room.mode = msg.mode;
            room.maxPlayers = GAME_MODES_CATALOG[msg.mode]?.maxPlayers ?? 4;
          }
          if (typeof msg.isPublic === 'boolean') room.isPublic = msg.isPublic;
          if (msg.region) room.region = msg.region;
          if (typeof msg.botBackfill === 'boolean') room.botBackfill = msg.botBackfill;
          if (msg.eventId !== undefined) room.eventId = msg.eventId;
          if (msg.customRules) {
            room.customRules = msg.customRules;
            if (room.mode === 'custom') {
              room.maxPlayers = Math.min(20, Math.max(1, msg.customRules.maxPlayers));
            }
          }
        }
        broadcastLobby(room);
        broadcastPresence();
        return;
      }

      if (msg.type === 'kick_member' && member.isHost) {
        const idx = room.members.findIndex((m) => m.playerId === msg.targetPlayerId && !m.isHost);
        if (idx >= 0) {
          const kicked = room.members.splice(idx, 1)[0];
          if (kicked.ws) {
            socketMeta.delete(kicked.ws);
            const ksu = socketUsers.get(kicked.ws);
            if (ksu) {
              ksu.roomCode = null;
              ksu.playerId = null;
            }
            sendMsg(kicked.ws, { type: 'left_room' });
            sendMsg(kicked.ws, { type: 'error', code: 'KICKED', message: 'You were removed from the party.' });
          }
          broadcastLobby(room);
          broadcastPresence();
        }
        return;
      }

      if (msg.type === 'start_match') {
        if (!member.isHost) {
          sendMsg(ws, { type: 'error', code: 'NOT_HOST', message: 'Only the party leader can start.' });
          return;
        }
        startRoomMatch(room);
        return;
      }

      if (msg.type === 'restart_match') {
        if (!member.isHost) return;
        startRoomMatch(room);
        return;
      }

      if (msg.type === 'input' && room.gameState) {
        const prev = member.latestInput;
        member.latestInput = {
          ...msg.input,
          dodgePressed: prev.dodgePressed || msg.input.dodgePressed,
          abilityPressed: prev.abilityPressed || msg.input.abilityPressed,
          interactPressed: prev.interactPressed || msg.input.interactPressed,
          throwBagPressed: prev.throwBagPressed || msg.input.throwBagPressed,
          pingPressed: prev.pingPressed || msg.input.pingPressed,
          emotePressed: prev.emotePressed || msg.input.emotePressed,
          quickComm: msg.input.quickComm || prev.quickComm,
        };
        return;
      }

      if (msg.type === 'shop_action' && room.gameState) {
        const res = applyShopAction(room.gameState, member.playerId, msg.action);
        if (!res.ok && res.error) {
          sendMsg(ws, { type: 'error', code: 'SHOP_ERROR', message: res.error });
        } else {
          broadcastState(room, 'state_snapshot');
        }
        return;
      }

      if (msg.type === 'vote_heat' && room.gameState && room.gameState.heatVote) {
        room.gameState.heatVote.votes[member.playerId] = msg.choice;
        broadcastState(room, 'state_snapshot');
        return;
      }

      if (msg.type === 'level_choice' && room.gameState) {
        applyLevelChoice(room.gameState, member.playerId, msg.choiceIndex);
        broadcastState(room, 'state_snapshot');
        return;
      }

      if (msg.type === 'favor_choice' && room.gameState) {
        applyFavorChoice(room.gameState, member.playerId, msg.favorId);
        broadcastState(room, 'state_snapshot');
      }
    });

    ws.on('close', () => handleDisconnect(ws));
  });

  // Matchmaking periodic tick (every 1s)
  setInterval(() => {
    processMatchmakingQueue();
  }, 1000);

  // Authoritative 30Hz simulation loop + 15Hz state broadcast + 60s retention prune
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      for (let i = room.members.length - 1; i >= 0; i--) {
        const m = room.members[i];
        if (!m.connected && m.disconnectedAt && now - m.disconnectedAt > 60_000) {
          room.members.splice(i, 1);
        }
      }
      if (room.members.length === 0) {
        rooms.delete(code);
        broadcastPresence();
        continue;
      }

      if (!room.started || !room.gameState) continue;

      const dt = Math.min(0.05, (now - room.lastTickTime) / 1000);
      room.lastTickTime = now;

      const inputs: Record<string, PlayerInput> = {};
      for (const m of room.members) {
        inputs[m.playerId] = { ...m.latestInput };
        m.latestInput.dodgePressed = false;
        m.latestInput.abilityPressed = false;
        m.latestInput.interactPressed = false;
        m.latestInput.throwBagPressed = false;
        m.latestInput.pingPressed = false;
        m.latestInput.emotePressed = false;
        m.latestInput.quickComm = undefined;
      }

      stepGameState(room.gameState, inputs, dt);

      if (
        (room.gameState.phase === 'victory' || room.gameState.phase === 'defeat') &&
        !room.matchFinalized
      ) {
        finalizeRoomMatch(room);
        broadcastState(room, 'state_snapshot');
      }

      room.snapshotCounter += 1;
      if (room.snapshotCounter % 2 === 0) {
        broadcastState(room, 'state_snapshot');
      }
    }
  }, 33);

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mafia's Shot server listening on http://localhost:${PORT}`);
  });
}

bootstrap();
