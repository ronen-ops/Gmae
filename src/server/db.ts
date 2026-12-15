import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_COSMETICS,
  DEFAULT_MISSIONS,
  getRankForPoints,
} from '../shared/content';
import {
  AuthenticatedUser,
  CharacterId,
  ClanInfo,
  ClanMemberInfo,
  ClanSummary,
  CosmeticLoadout,
  DirectMessageEntry,
  FriendEntry,
  FriendRequestEntry,
  LeaderboardEntry,
  MatchHistoryPlayerRow,
  MatchHistoryRecord,
  MissionProgress,
  PublicProfile,
  RankTierId,
} from '../shared/types';

export function createDatabase(dbFilePath?: string): DatabaseSync {
  const target =
    dbFilePath || path.resolve(process.cwd(), 'data', 'mafias_shot.db');
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }
  const db = new DatabaseSync(target);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      avatar_id TEXT NOT NULL DEFAULT 'rook',
      bio TEXT NOT NULL DEFAULT 'Syndicate operative ready for action.',
      visibility TEXT NOT NULL DEFAULT 'public',
      appear_offline INTEGER NOT NULL DEFAULT 0,
      allow_dms TEXT NOT NULL DEFAULT 'all',
      allow_invites TEXT NOT NULL DEFAULT 'all',
      account_level INTEGER NOT NULL DEFAULT 1,
      account_xp INTEGER NOT NULL DEFAULT 0,
      reputation INTEGER NOT NULL DEFAULT 0,
      rank_tier TEXT NOT NULL DEFAULT 'street_rookie',
      rank_points INTEGER NOT NULL DEFAULT 400,
      placement_played INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      eliminations INTEGER NOT NULL DEFAULT 0,
      highest_wave INTEGER NOT NULL DEFAULT 0,
      fastest_boss_sec INTEGER,
      highest_heat_cleared INTEGER NOT NULL DEFAULT 0,
      heists_completed INTEGER NOT NULL DEFAULT 0,
      favorite_character TEXT NOT NULL DEFAULT 'rook',
      cosmetics_json TEXT NOT NULL,
      unlocked_cosmetics_json TEXT NOT NULL,
      unlocked_characters_json TEXT NOT NULL,
      achievements_json TEXT NOT NULL,
      character_xp_json TEXT NOT NULL,
      weapon_xp_json TEXT NOT NULL,
      missions_json TEXT NOT NULL,
      season_xp INTEGER NOT NULL DEFAULT 0,
      season_claimed_json TEXT NOT NULL DEFAULT '[]',
      login_streak INTEGER NOT NULL DEFAULT 1,
      last_login_date TEXT NOT NULL DEFAULT '',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      user_a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      UNIQUE(user_a, user_b)
    );

    CREATE TABLE IF NOT EXISTS blocks (
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id)
    );

    CREATE TABLE IF NOT EXISTS direct_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      read_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS clans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      tag TEXT NOT NULL UNIQUE COLLATE NOCASE,
      emblem_id TEXT NOT NULL,
      motto TEXT NOT NULL DEFAULT 'Honor among thieves.',
      leader_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      weekly_progress INTEGER NOT NULL DEFAULT 0,
      achievements_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clan_members (
      clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (clan_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS clan_invites (
      id TEXT PRIMARY KEY,
      clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invitee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clan_messages (
      id TEXT PRIMARY KEY,
      clan_id TEXT NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      district TEXT NOT NULL,
      region TEXT NOT NULL,
      winner_team TEXT NOT NULL,
      duration_sec INTEGER NOT NULL,
      waves_cleared INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_players (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT,
      display_name TEXT NOT NULL,
      is_bot INTEGER NOT NULL DEFAULT 0,
      character_id TEXT NOT NULL,
      team TEXT NOT NULL,
      kills INTEGER NOT NULL,
      deaths INTEGER NOT NULL,
      damage_dealt INTEGER NOT NULL,
      heists INTEGER NOT NULL,
      rank_delta INTEGER NOT NULL DEFAULT 0,
      placement INTEGER NOT NULL DEFAULT 1,
      weapon_breakdown_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reported_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      match_id TEXT,
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_profiles_rank ON user_profiles(rank_points DESC);
    CREATE INDEX IF NOT EXISTS idx_profiles_wins ON user_profiles(wins DESC);
    CREATE INDEX IF NOT EXISTS idx_profiles_wave ON user_profiles(highest_wave DESC);
    CREATE INDEX IF NOT EXISTS idx_dm_pair ON direct_messages(sender_id, receiver_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_match_players_user ON match_players(user_id);
  `);

  return db;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function rowToPublicProfile(
  db: DatabaseSync,
  row: Record<string, unknown>,
  presenceLookup?: (uid: string) => {
    status: 'online' | 'in_match' | 'searching' | 'offline';
    mode: string | null;
    roomCode: string | null;
  }
): PublicProfile {
  const userId = String(row.user_id);
  const clanRow = db
    .prepare(
      `SELECT c.id, c.name, c.tag, c.emblem_id FROM clan_members cm
       JOIN clans c ON c.id = cm.clan_id WHERE cm.user_id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  const pres = presenceLookup ? presenceLookup(userId) : undefined;

  return {
    userId,
    username: String(row.username),
    avatarId: String(row.avatar_id || 'rook'),
    bio: String(row.bio || ''),
    visibility: (row.visibility as PublicProfile['visibility']) || 'public',
    accountLevel: Number(row.account_level || 1),
    accountXp: Number(row.account_xp || 0),
    reputation: Number(row.reputation || 0),
    rankTier: (row.rank_tier as RankTierId) || 'street_rookie',
    rankPoints: Number(row.rank_points || 400),
    placementPlayed: Number(row.placement_played || 0),
    wins: Number(row.wins || 0),
    losses: Number(row.losses || 0),
    eliminations: Number(row.eliminations || 0),
    highestWave: Number(row.highest_wave || 0),
    fastestBossSec: row.fastest_boss_sec != null ? Number(row.fastest_boss_sec) : null,
    highestHeatCleared: Number(row.highest_heat_cleared || 0),
    heistsCompleted: Number(row.heists_completed || 0),
    favoriteCharacter: (row.favorite_character as CharacterId) || 'rook',
    clanId: clanRow ? String(clanRow.id) : null,
    clanName: clanRow ? String(clanRow.name) : null,
    clanTag: clanRow ? String(clanRow.tag) : null,
    clanEmblemId: clanRow ? String(clanRow.emblem_id) : null,
    cosmetics: safeJsonParse<CosmeticLoadout>(
      String(row.cosmetics_json || ''),
      { ...DEFAULT_COSMETICS }
    ),
    unlockedCosmetics: safeJsonParse<string[]>(
      String(row.unlocked_cosmetics_json || ''),
      Object.values(DEFAULT_COSMETICS)
    ),
    unlockedCharacters: safeJsonParse<CharacterId[]>(
      String(row.unlocked_characters_json || ''),
      ['rook', 'brick', 'vee']
    ),
    achievements: safeJsonParse<string[]>(String(row.achievements_json || ''), []),
    characterXp: safeJsonParse<Record<string, number>>(String(row.character_xp_json || ''), {}),
    weaponXp: safeJsonParse<Record<string, number>>(String(row.weapon_xp_json || ''), {}),
    seasonXp: Number(row.season_xp || 0),
    seasonClaimed: safeJsonParse<number[]>(String(row.season_claimed_json || ''), []),
    loginStreak: Number(row.login_streak || 1),
    onlineStatus: pres?.status ?? 'offline',
    currentMode: (pres?.mode as PublicProfile['currentMode']) ?? null,
    currentRoomCode: pres?.roomCode ?? null,
  };
}

export function getAuthenticatedUser(
  db: DatabaseSync,
  userId: string
): AuthenticatedUser | null {
  const row = db
    .prepare(
      `SELECT u.email, p.* FROM users u
       JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const pub = rowToPublicProfile(db, row);
  const today = new Date().toISOString().slice(0, 10);
  const missions = safeJsonParse<MissionProgress[]>(
    String(row.missions_json || ''),
    DEFAULT_MISSIONS.map((m) => ({ ...m }))
  );

  return {
    ...pub,
    email: String(row.email),
    appearOffline: Number(row.appear_offline || 0) === 1,
    allowDms: (row.allow_dms as AuthenticatedUser['allowDms']) || 'all',
    allowInvites: (row.allow_invites as AuthenticatedUser['allowInvites']) || 'all',
    missions,
    dailyLoginClaimedToday: String(row.last_login_date || '') === today,
  };
}

export function listFriendsForUser(
  db: DatabaseSync,
  userId: string,
  presenceLookup: (uid: string) => {
    status: 'online' | 'in_match' | 'searching' | 'offline';
    mode: string | null;
    roomCode: string | null;
    partyPublic: boolean;
  }
): {
  friends: FriendEntry[];
  incomingRequests: FriendRequestEntry[];
  outgoingRequests: FriendRequestEntry[];
  blockedIds: string[];
} {
  const rows = db
    .prepare(
      `SELECT f.*,
        pa.username AS a_name, pa.avatar_id AS a_avatar, pa.rank_tier AS a_rank, pa.account_level AS a_lvl,
        pb.username AS b_name, pb.avatar_id AS b_avatar, pb.rank_tier AS b_rank, pb.account_level AS b_lvl
       FROM friendships f
       JOIN user_profiles pa ON pa.user_id = f.user_a
       JOIN user_profiles pb ON pb.user_id = f.user_b
       WHERE f.user_a = ? OR f.user_b = ?`
    )
    .all(userId, userId) as Array<Record<string, unknown>>;

  const friends: FriendEntry[] = [];
  const incomingRequests: FriendRequestEntry[] = [];
  const outgoingRequests: FriendRequestEntry[] = [];

  for (const r of rows) {
    const isA = String(r.user_a) === userId;
    const otherId = isA ? String(r.user_b) : String(r.user_a);
    const otherName = isA ? String(r.b_name) : String(r.a_name);
    const otherAvatar = isA ? String(r.b_avatar) : String(r.a_avatar);
    const otherRank = (isA ? r.b_rank : r.a_rank) as RankTierId;
    const otherLevel = Number(isA ? r.b_lvl : r.a_lvl);

    if (String(r.status) === 'accepted') {
      const pres = presenceLookup(otherId);
      const clanRow = db
        .prepare(
          `SELECT c.tag FROM clan_members cm JOIN clans c ON c.id = cm.clan_id WHERE cm.user_id = ?`
        )
        .get(otherId) as { tag?: string } | undefined;
      const unreadRow = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM direct_messages WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL`
        )
        .get(otherId, userId) as { cnt: number };

      friends.push({
        userId: otherId,
        username: otherName,
        avatarId: otherAvatar,
        rankTier: otherRank,
        accountLevel: otherLevel,
        onlineStatus: pres.status,
        currentMode: (pres.mode as FriendEntry['currentMode']) ?? null,
        currentPartyCode: pres.roomCode,
        partyPublic: pres.partyPublic,
        clanTag: clanRow?.tag ?? null,
        unreadDms: Number(unreadRow?.cnt || 0),
      });
    } else if (String(r.status) === 'pending') {
      const reqId = String(r.requester_id);
      if (reqId !== userId) {
        incomingRequests.push({
          id: String(r.id),
          fromUserId: otherId,
          fromUsername: otherName,
          fromAvatarId: otherAvatar,
          toUserId: userId,
          toUsername: '',
          createdAt: Number(r.created_at),
        });
      } else {
        outgoingRequests.push({
          id: String(r.id),
          fromUserId: userId,
          fromUsername: '',
          fromAvatarId: '',
          toUserId: otherId,
          toUsername: otherName,
          createdAt: Number(r.created_at),
        });
      }
    }
  }

  const blockRows = db
    .prepare(`SELECT blocked_id FROM blocks WHERE blocker_id = ?`)
    .all(userId) as Array<{ blocked_id: string }>;

  return {
    friends,
    incomingRequests,
    outgoingRequests,
    blockedIds: blockRows.map((b) => b.blocked_id),
  };
}

export function getClanDetails(
  db: DatabaseSync,
  clanId: string,
  presenceLookup: (uid: string) => 'online' | 'in_match' | 'searching' | 'offline'
): ClanInfo | null {
  const clan = db
    .prepare(`SELECT * FROM clans WHERE id = ?`)
    .get(clanId) as Record<string, unknown> | undefined;
  if (!clan) return null;

  const memberRows = db
    .prepare(
      `SELECT cm.role, cm.joined_at, p.user_id, p.username, p.avatar_id, p.rank_tier
       FROM clan_members cm
       JOIN user_profiles p ON p.user_id = cm.user_id
       WHERE cm.clan_id = ?
       ORDER BY CASE cm.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, cm.joined_at ASC`
    )
    .all(clanId) as Array<Record<string, unknown>>;

  const members: ClanMemberInfo[] = memberRows.map((m) => ({
    userId: String(m.user_id),
    username: String(m.username),
    avatarId: String(m.avatar_id),
    role: (m.role as ClanMemberInfo['role']) || 'member',
    rankTier: (m.rank_tier as RankTierId) || 'street_rookie',
    onlineStatus: presenceLookup(String(m.user_id)),
    joinedAt: Number(m.joined_at),
  }));

  return {
    id: String(clan.id),
    name: String(clan.name),
    tag: String(clan.tag),
    emblemId: String(clan.emblem_id),
    motto: String(clan.motto),
    leaderId: String(clan.leader_id),
    level: Number(clan.level || 1),
    xp: Number(clan.xp || 0),
    wins: Number(clan.wins || 0),
    weeklyProgress: Number(clan.weekly_progress || 0),
    weeklyTarget: 25,
    memberCount: members.length,
    members,
    achievements: safeJsonParse<string[]>(String(clan.achievements_json || '[]'), []),
  };
}

export function listClans(db: DatabaseSync, query = ''): ClanSummary[] {
  const q = `%${query.trim()}%`;
  const rows = db
    .prepare(
      `SELECT c.*, COUNT(cm.user_id) AS member_count
       FROM clans c
       LEFT JOIN clan_members cm ON cm.clan_id = c.id
       WHERE c.name LIKE ? OR c.tag LIKE ?
       GROUP BY c.id
       ORDER BY c.xp DESC, c.wins DESC
       LIMIT 30`
    )
    .all(q, q) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    tag: String(r.tag),
    emblemId: String(r.emblem_id),
    motto: String(r.motto),
    level: Number(r.level || 1),
    xp: Number(r.xp || 0),
    wins: Number(r.wins || 0),
    memberCount: Number(r.member_count || 0),
  }));
}

export function queryLeaderboard(
  db: DatabaseSync,
  metric:
    | 'rank'
    | 'wins'
    | 'highest_wave'
    | 'eliminations'
    | 'fastest_boss'
    | 'highest_heat'
    | 'heists',
  scope: 'global' | 'friends' | 'clan',
  requesterId?: string,
  timeframe: 'all' | 'seasonal' | 'weekly' | 'daily' = 'all'
): LeaderboardEntry[] {
  let orderCol = 'p.rank_points DESC';
  let scoreExpr = 'p.rank_points';
  let filterClause = '1=1';

  if (metric === 'wins') {
    orderCol = 'p.wins DESC';
    scoreExpr = 'p.wins';
  } else if (metric === 'highest_wave') {
    orderCol = 'p.highest_wave DESC';
    scoreExpr = 'p.highest_wave';
  } else if (metric === 'eliminations') {
    orderCol = 'p.eliminations DESC';
    scoreExpr = 'p.eliminations';
  } else if (metric === 'fastest_boss') {
    filterClause = 'p.fastest_boss_sec IS NOT NULL';
    orderCol = 'p.fastest_boss_sec ASC';
    scoreExpr = 'p.fastest_boss_sec';
  } else if (metric === 'highest_heat') {
    orderCol = 'p.highest_heat_cleared DESC';
    scoreExpr = 'p.highest_heat_cleared';
  } else if (metric === 'heists') {
    orderCol = 'p.heists_completed DESC';
    scoreExpr = 'p.heists_completed';
  }

  let scopeFilter = '';
  const params: Array<string | number> = [];

  if (timeframe === 'daily') {
    scopeFilter += ' AND p.updated_at >= ?';
    params.push(Date.now() - 24 * 60 * 60 * 1000);
  } else if (timeframe === 'weekly') {
    scopeFilter += ' AND p.updated_at >= ?';
    params.push(Date.now() - 7 * 24 * 60 * 60 * 1000);
  }

  if (scope === 'friends' && requesterId) {
    scopeFilter += ` AND (p.user_id = ? OR p.user_id IN (
      SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END
      FROM friendships WHERE (user_a = ? OR user_b = ?) AND status = 'accepted'
    ))`;
    params.push(requesterId, requesterId, requesterId, requesterId);
  } else if (scope === 'clan' && requesterId) {
    scopeFilter += ` AND p.user_id IN (
      SELECT user_id FROM clan_members WHERE clan_id = (
        SELECT clan_id FROM clan_members WHERE user_id = ?
      )
    )`;
    params.push(requesterId);
  }

  const sql = `
    SELECT p.user_id, p.username, p.avatar_id, p.rank_tier, ${scoreExpr} AS score,
           p.wins, p.account_level, c.tag AS clan_tag
    FROM user_profiles p
    LEFT JOIN clan_members cm ON cm.user_id = p.user_id
    LEFT JOIN clans c ON c.id = cm.clan_id
    WHERE ${filterClause} ${scopeFilter}
    ORDER BY ${orderCol}, p.wins DESC
    LIMIT 50
  `;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r, i) => ({
    rank: i + 1,
    userId: String(r.user_id),
    username: String(r.username),
    avatarId: String(r.avatar_id || 'rook'),
    clanTag: r.clan_tag ? String(r.clan_tag) : null,
    rankTier: (r.rank_tier as RankTierId) || 'street_rookie',
    score: Number(r.score || 0),
    secondaryLabel: `Lv.${Number(r.account_level || 1)} · ${Number(r.wins || 0)}W`,
  }));
}

export function getMatchHistoryForUser(
  db: DatabaseSync,
  userId: string
): MatchHistoryRecord[] {
  const matchRows = db
    .prepare(
      `SELECT DISTINCT m.* FROM matches m
       JOIN match_players mp ON mp.match_id = m.id
       WHERE mp.user_id = ?
       ORDER BY m.created_at DESC
       LIMIT 20`
    )
    .all(userId) as Array<Record<string, unknown>>;

  return matchRows.map((m) => {
    const pRows = db
      .prepare(`SELECT * FROM match_players WHERE match_id = ? ORDER BY placement ASC, kills DESC`)
      .all(String(m.id)) as Array<Record<string, unknown>>;
    const players: MatchHistoryPlayerRow[] = pRows.map((pr) => ({
      userId: pr.user_id ? String(pr.user_id) : null,
      displayName: String(pr.display_name),
      isBot: Number(pr.is_bot || 0) === 1,
      characterId: String(pr.character_id) as CharacterId,
      team: String(pr.team),
      kills: Number(pr.kills || 0),
      deaths: Number(pr.deaths || 0),
      damageDealt: Number(pr.damage_dealt || 0),
      heists: Number(pr.heists || 0),
      rankDelta: Number(pr.rank_delta || 0),
      placement: Number(pr.placement || 1),
      weaponBreakdown: safeJsonParse<Record<string, number>>(
        String(pr.weapon_breakdown_json || '{}'),
        {}
      ),
    }));

    return {
      id: String(m.id),
      mode: String(m.mode) as MatchHistoryRecord['mode'],
      district: String(m.district) as MatchHistoryRecord['district'],
      region: String(m.region) as MatchHistoryRecord['region'],
      winnerTeam: String(m.winner_team),
      durationSec: Number(m.duration_sec),
      wavesCleared: Number(m.waves_cleared),
      createdAt: Number(m.created_at),
      players,
    };
  });
}

export function applyMatchProgressionToUser(
  db: DatabaseSync,
  params: {
    userId: string;
    won: boolean;
    kills: number;
    deaths: number;
    wavesCleared: number;
    heists: number;
    combos: number;
    characterId: CharacterId;
    weaponDamage: Record<string, number>;
    isCompetitive: boolean;
    abandoned?: boolean;
    elapsedSec: number;
    bossDefeated: boolean;
    heatCleared: number;
    eventBonusMult?: number;
  }
): {
  repGain: number;
  rankDelta: number;
  promotedTo: RankTierId | null;
  unlockedAchievements: string[];
} {
  const row = db
    .prepare(`SELECT * FROM user_profiles WHERE user_id = ?`)
    .get(params.userId) as Record<string, unknown> | undefined;
  if (!row) {
    return { repGain: 0, rankDelta: 0, promotedTo: null, unlockedAchievements: [] };
  }

  const mult = params.eventBonusMult ?? 1;
  const repGain = params.abandoned
    ? 0
    : Math.round(
        (params.wavesCleared * 15 +
          params.kills * 1.5 +
          params.heists * 20 +
          params.combos * 5 +
          (params.won ? 120 : 20)) *
          mult
      );
  const xpGain = params.abandoned ? 0 : Math.round(60 + params.kills * 3 + params.wavesCleared * 18 + (params.won ? 100 : 0));
  const seasonXpGain = params.abandoned ? 0 : Math.round(45 + params.kills * 2 + (params.won ? 85 : 15));

  const prevRankPoints = Number(row.rank_points || 400);
  const prevTier = (row.rank_tier as RankTierId) || 'street_rookie';
  let rankDelta = 0;
  if (params.isCompetitive) {
    if (params.abandoned) {
      rankDelta = -35;
    } else if (params.won) {
      rankDelta = 28 + Math.min(14, Math.floor(params.kills / 2));
    } else {
      rankDelta = -16 + Math.min(8, Math.floor(params.kills / 3));
    }
  }
  const nextRankPoints = Math.max(0, prevRankPoints + rankDelta);
  const nextTier = getRankForPoints(nextRankPoints).id;
  const promotedTo = nextTier !== prevTier && nextRankPoints > prevRankPoints ? nextTier : null;

  const prevAccountXp = Number(row.account_xp || 0) + xpGain;
  const nextAccountLevel = Math.max(1, 1 + Math.floor(prevAccountXp / 250));

  const charXp = safeJsonParse<Record<string, number>>(String(row.character_xp_json || '{}'), {});
  charXp[params.characterId] = (charXp[params.characterId] || 0) + xpGain;

  const weaponXp = safeJsonParse<Record<string, number>>(String(row.weapon_xp_json || '{}'), {});
  for (const [wid, dmg] of Object.entries(params.weaponDamage)) {
    weaponXp[wid] = (weaponXp[wid] || 0) + Math.max(5, Math.round(dmg / 20));
  }

  const ach = new Set(safeJsonParse<string[]>(String(row.achievements_json || '[]'), []));
  const newlyUnlocked: string[] = [];
  const grantAch = (name: string) => {
    if (!ach.has(name)) {
      ach.add(name);
      newlyUnlocked.push(name);
    }
  };
  if (params.heists >= 1) grantAch('First Score');
  if (params.combos >= 5) grantAch('Crew Synergy');
  if (params.won) grantAch('Clean Getaway');
  if (params.kills >= 25) grantAch('Street Sweeper');
  if (params.wavesCleared >= 12) grantAch('District Legend');

  const unlockedChars = new Set(
    safeJsonParse<CharacterId[]>(String(row.unlocked_characters_json || '["rook","brick","vee"]'), [
      'rook',
      'brick',
      'vee',
    ])
  );
  if (params.won) unlockedChars.add('stitch');

  const missions = safeJsonParse<MissionProgress[]>(
    String(row.missions_json || ''),
    DEFAULT_MISSIONS.map((m) => ({ ...m }))
  );
  for (const m of missions) {
    if (m.claimed) continue;
    if (m.metric === 'kills') m.progress = Math.min(m.target, m.progress + params.kills);
    if (m.metric === 'heists') m.progress = Math.min(m.target, m.progress + params.heists);
    if (m.metric === 'combos') m.progress = Math.min(m.target, m.progress + params.combos);
    if (m.metric === 'waves') m.progress = Math.min(m.target, m.progress + params.wavesCleared);
    if (m.metric === 'matches' && !params.abandoned) m.progress = Math.min(m.target, m.progress + 1);
    if (m.metric === 'wins' && params.won) m.progress = Math.min(m.target, m.progress + 1);
  }

  const prevFastest = row.fastest_boss_sec != null ? Number(row.fastest_boss_sec) : null;
  const nextFastest =
    params.bossDefeated && (prevFastest == null || params.elapsedSec < prevFastest)
      ? Math.round(params.elapsedSec)
      : prevFastest;

  db.prepare(
    `UPDATE user_profiles SET
      account_level = ?,
      account_xp = ?,
      reputation = reputation + ?,
      rank_tier = ?,
      rank_points = ?,
      placement_played = placement_played + ?,
      wins = wins + ?,
      losses = losses + ?,
      eliminations = eliminations + ?,
      highest_wave = MAX(highest_wave, ?),
      fastest_boss_sec = ?,
      highest_heat_cleared = MAX(highest_heat_cleared, ?),
      heists_completed = heists_completed + ?,
      favorite_character = ?,
      unlocked_characters_json = ?,
      achievements_json = ?,
      character_xp_json = ?,
      weapon_xp_json = ?,
      missions_json = ?,
      season_xp = season_xp + ?,
      updated_at = ?
     WHERE user_id = ?`
  ).run(
    nextAccountLevel,
    prevAccountXp,
    repGain,
    nextTier,
    nextRankPoints,
    params.isCompetitive ? 1 : 0,
    params.won ? 1 : 0,
    params.won ? 0 : 1,
    params.kills,
    params.wavesCleared,
    nextFastest,
    params.won ? params.heatCleared : 0,
    params.heists,
    params.characterId,
    JSON.stringify(Array.from(unlockedChars)),
    JSON.stringify(Array.from(ach)),
    JSON.stringify(charXp),
    JSON.stringify(weaponXp),
    JSON.stringify(missions),
    seasonXpGain,
    Date.now(),
    params.userId
  );

  // Also advance player's clan XP & wins if in a Mafia Family
  const clanRow = db
    .prepare(`SELECT clan_id FROM clan_members WHERE user_id = ?`)
    .get(params.userId) as { clan_id?: string } | undefined;
  if (clanRow?.clan_id && !params.abandoned) {
    db.prepare(
      `UPDATE clans SET
        xp = xp + ?,
        wins = wins + ?,
        weekly_progress = weekly_progress + ?,
        level = 1 + ((xp + ?) / 500)
       WHERE id = ?`
    ).run(
      xpGain,
      params.won ? 1 : 0,
      params.won ? 1 : 0,
      xpGain,
      clanRow.clan_id
    );
  }

  return { repGain, rankDelta, promotedTo, unlockedAchievements: newlyUnlocked };
}

export function listDirectMessages(
  db: DatabaseSync,
  userA: string,
  userB: string
): DirectMessageEntry[] {
  db.prepare(
    `UPDATE direct_messages SET read_at = ? WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL`
  ).run(Date.now(), userB, userA);

  const rows = db
    .prepare(
      `SELECT dm.*, p.username AS sender_name
       FROM direct_messages dm
       JOIN user_profiles p ON p.user_id = dm.sender_id
       WHERE (dm.sender_id = ? AND dm.receiver_id = ?) OR (dm.sender_id = ? AND dm.receiver_id = ?)
       ORDER BY dm.created_at ASC
       LIMIT 100`
    )
    .all(userA, userB, userB, userA) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    senderId: String(r.sender_id),
    receiverId: String(r.receiver_id),
    senderName: String(r.sender_name),
    body: String(r.body),
    createdAt: Number(r.created_at),
  }));
}
