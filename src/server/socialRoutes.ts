import crypto from 'crypto';
import express, { Router } from 'express';
import { DatabaseSync } from 'node:sqlite';
import {
  CHARACTERS,
  COSMETICS_CATALOG,
  DEFAULT_COSMETICS,
  DEFAULT_MISSIONS,
  SEASON_TRACK,
} from '../shared/content';
import {
  CharacterId,
  CosmeticLoadout,
  MetaProgress,
  MissionProgress,
} from '../shared/types';
import {
  AuthedRequest,
  createRateLimiter,
  createSession,
  extractBearerToken,
  hashPassword,
  hashResetCode,
  requireAuth,
  sanitizeChatText,
  validateEmail,
  validateUsername,
  verifyPassword,
  verifySessionToken,
} from './auth';
import {
  applyMatchProgressionToUser,
  getAuthenticatedUser,
  getClanDetails,
  getMatchHistoryForUser,
  listClans,
  listDirectMessages,
  listFriendsForUser,
  queryLeaderboard,
  rowToPublicProfile,
  safeJsonParse,
} from './db';

export interface PresenceCallbacks {
  getPresence: (uid: string) => {
    status: 'online' | 'in_match' | 'searching' | 'offline';
    mode: string | null;
    roomCode: string | null;
    partyPublic: boolean;
  };
  notifyUser: (uid: string, payload: unknown) => void;
}

export function createSocialRouter(
  db: DatabaseSync,
  presence: PresenceCallbacks
): Router {
  const router = express.Router();
  const authLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });
  const writeLimiter = createRateLimiter({ windowMs: 60_000, max: 90 });
  const authed = requireAuth(db);

  // ==================== AUTHENTICATION ====================

  router.post('/auth/register', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const guestMeta = req.body?.guestMeta as MetaProgress | undefined;

    if (!validateEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!validateUsername(username)) {
      res.status(400).json({ error: 'Username must be 3–18 characters (letters, numbers, spaces, _.-).' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existingEmail = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existingEmail) {
      res.status(409).json({ error: 'An account with that email already exists.' });
      return;
    }
    const existingName = db.prepare(`SELECT user_id FROM user_profiles WHERE username = ?`).get(username);
    if (existingName) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const userId = crypto.randomUUID().slice(0, 12);
    const now = Date.now();
    const pwHash = hashPassword(password);
    const today = new Date().toISOString().slice(0, 10);

    const unlockedChars = new Set<CharacterId>(['rook', 'brick', 'vee']);
    if (guestMeta?.unlockedCharacters) {
      for (const c of guestMeta.unlockedCharacters) unlockedChars.add(c);
    }

    db.exec('BEGIN');
    try {
      db.prepare(`INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)`).run(
        userId,
        email,
        pwHash,
        now
      );
      db.prepare(
        `INSERT INTO user_profiles (
          user_id, username, avatar_id, reputation, wins, eliminations, highest_wave,
          heists_completed, cosmetics_json, unlocked_cosmetics_json, unlocked_characters_json,
          achievements_json, character_xp_json, weapon_xp_json, missions_json, last_login_date, updated_at
        ) VALUES (?, ?, 'rook', ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', '{}', ?, ?, ?)`
      ).run(
        userId,
        username,
        Math.max(0, Number(guestMeta?.reputation || 0)),
        Math.max(0, Number(guestMeta?.runsCompleted || 0)),
        Math.max(0, Number(guestMeta?.totalKills || 0)),
        Math.max(0, Number(guestMeta?.bestWave || 0)),
        Math.max(0, Number(guestMeta?.totalHeists || 0)),
        JSON.stringify(DEFAULT_COSMETICS),
        JSON.stringify(Object.values(DEFAULT_COSMETICS)),
        JSON.stringify(Array.from(unlockedChars)),
        JSON.stringify(guestMeta?.achievements || []),
        JSON.stringify(DEFAULT_MISSIONS),
        today,
        now
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: 'Could not create account.' });
      return;
    }

    const token = createSession(db, userId);
    const user = getAuthenticatedUser(db, userId);
    res.json({ token, user });
  });

  router.post('/auth/login', authLimiter, (req, res) => {
    const emailOrUser = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    const row = db
      .prepare(
        `SELECT u.id, u.password_hash FROM users u
         JOIN user_profiles p ON p.user_id = u.id
         WHERE LOWER(u.email) = LOWER(?) OR LOWER(p.username) = LOWER(?)`
      )
      .get(emailOrUser, emailOrUser) as { id?: string; password_hash?: string } | undefined;

    if (!row?.id || !row.password_hash || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }

    const token = createSession(db, row.id);
    const user = getAuthenticatedUser(db, row.id);
    res.json({ token, user });
  });

  router.post('/auth/logout', authed, (req: AuthedRequest, res) => {
    const token = extractBearerToken(req);
    if (token) {
      db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    }
    res.json({ ok: true });
  });

  router.get('/auth/me', authed, (req: AuthedRequest, res) => {
    const user = getAuthenticatedUser(db, req.authUserId!);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user });
  });

  router.post('/auth/forgot-password', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const row = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email) as { id?: string } | undefined;
    if (!row?.id) {
      res.json({ ok: true, message: 'If that email exists, a reset code has been generated.' });
      return;
    }
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const codeHash = hashResetCode(code);
    db.prepare(
      `INSERT INTO password_resets (id, user_id, code_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)`
    ).run(crypto.randomUUID().slice(0, 12), row.id, codeHash, Date.now() + 15 * 60_000);

    res.json({
      ok: true,
      message: 'One-time password reset code issued.',
      previewResetCode: process.env.SMTP_HOST ? undefined : code,
    });
  });

  router.post('/auth/reset-password', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim().toUpperCase();
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }

    const userRow = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email) as { id?: string } | undefined;
    if (!userRow?.id) {
      res.status(400).json({ error: 'Invalid email or reset code.' });
      return;
    }

    const codeHash = hashResetCode(code);
    const resetRow = db
      .prepare(
        `SELECT id FROM password_resets WHERE user_id = ? AND code_hash = ? AND used = 0 AND expires_at > ? ORDER BY expires_at DESC LIMIT 1`
      )
      .get(userRow.id, codeHash, Date.now()) as { id?: string } | undefined;

    if (!resetRow?.id) {
      res.status(400).json({ error: 'Reset code is invalid or expired.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
        hashPassword(newPassword),
        userRow.id
      );
      db.prepare(`UPDATE password_resets SET used = 1 WHERE id = ?`).run(resetRow.id);
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
      res.status(500).json({ error: 'Password reset failed.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/auth/transfer-guest', authed, (req: AuthedRequest, res) => {
    const guestMeta = req.body?.guestMeta as MetaProgress | undefined;
    if (!guestMeta) {
      res.status(400).json({ error: 'No guest progression payload provided.' });
      return;
    }
    const row = db
      .prepare(`SELECT * FROM user_profiles WHERE user_id = ?`)
      .get(req.authUserId!) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const chars = new Set(
      safeJsonParse<CharacterId[]>(String(row.unlocked_characters_json || '["rook","brick","vee"]'), [
        'rook',
        'brick',
        'vee',
      ])
    );
    for (const c of guestMeta.unlockedCharacters || []) chars.add(c);
    const ach = new Set(safeJsonParse<string[]>(String(row.achievements_json || '[]'), []));
    for (const a of guestMeta.achievements || []) ach.add(a);

    db.prepare(
      `UPDATE user_profiles SET
        reputation = reputation + ?,
        wins = wins + ?,
        eliminations = eliminations + ?,
        highest_wave = MAX(highest_wave, ?),
        heists_completed = heists_completed + ?,
        unlocked_characters_json = ?,
        achievements_json = ?,
        updated_at = ?
       WHERE user_id = ?`
    ).run(
      Math.max(0, Number(guestMeta.reputation || 0)),
      Math.max(0, Number(guestMeta.runsCompleted || 0)),
      Math.max(0, Number(guestMeta.totalKills || 0)),
      Math.max(0, Number(guestMeta.bestWave || 0)),
      Math.max(0, Number(guestMeta.totalHeists || 0)),
      JSON.stringify(Array.from(chars)),
      JSON.stringify(Array.from(ach)),
      Date.now(),
      req.authUserId!
    );

    res.json({ user: getAuthenticatedUser(db, req.authUserId!) });
  });

  // ==================== PROFILE & SEARCH ====================

  router.put('/profile/update', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const username = req.body?.username !== undefined ? String(req.body.username).trim() : undefined;
    const avatarId = req.body?.avatarId !== undefined ? String(req.body.avatarId).trim() : undefined;
    const bio = req.body?.bio !== undefined ? sanitizeChatText(String(req.body.bio), true).slice(0, 140) : undefined;
    const visibility = req.body?.visibility;
    const appearOffline = req.body?.appearOffline;
    const allowDms = req.body?.allowDms;
    const allowInvites = req.body?.allowInvites;

    if (username !== undefined) {
      if (!validateUsername(username)) {
        res.status(400).json({ error: 'Username must be 3–18 characters.' });
        return;
      }
      const taken = db
        .prepare(`SELECT user_id FROM user_profiles WHERE username = ? AND user_id != ?`)
        .get(username, uid);
      if (taken) {
        res.status(409).json({ error: 'Username already taken.' });
        return;
      }
      db.prepare(`UPDATE user_profiles SET username = ? WHERE user_id = ?`).run(username, uid);
    }

    if (avatarId && avatarId in CHARACTERS) {
      db.prepare(`UPDATE user_profiles SET avatar_id = ? WHERE user_id = ?`).run(avatarId, uid);
    }
    if (bio !== undefined) {
      db.prepare(`UPDATE user_profiles SET bio = ? WHERE user_id = ?`).run(bio, uid);
    }
    if (visibility === 'public' || visibility === 'friends' || visibility === 'private') {
      db.prepare(`UPDATE user_profiles SET visibility = ? WHERE user_id = ?`).run(visibility, uid);
    }
    if (typeof appearOffline === 'boolean') {
      db.prepare(`UPDATE user_profiles SET appear_offline = ? WHERE user_id = ?`).run(appearOffline ? 1 : 0, uid);
    }
    if (allowDms === 'all' || allowDms === 'friends' || allowDms === 'none') {
      db.prepare(`UPDATE user_profiles SET allow_dms = ? WHERE user_id = ?`).run(allowDms, uid);
    }
    if (allowInvites === 'all' || allowInvites === 'friends' || allowInvites === 'none') {
      db.prepare(`UPDATE user_profiles SET allow_invites = ? WHERE user_id = ?`).run(allowInvites, uid);
    }

    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  router.get('/profile/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    const rows = db
      .prepare(
        `SELECT * FROM user_profiles WHERE username LIKE ? ORDER BY wins DESC, account_level DESC LIMIT 20`
      )
      .all(`%${q}%`) as Array<Record<string, unknown>>;

    const results = rows.map((r) => rowToPublicProfile(db, r, presence.getPresence));
    res.json({ players: results });
  });

  router.get('/profile/:userId', (req, res) => {
    const requesterId = verifySessionToken(db, extractBearerToken(req));
    const targetId = String(req.params.userId);
    const row = db
      .prepare(`SELECT * FROM user_profiles WHERE user_id = ?`)
      .get(targetId) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const vis = String(row.visibility || 'public');
    if (vis === 'private' && requesterId !== targetId) {
      res.status(403).json({ error: 'This player profile is private.' });
      return;
    }
    if (vis === 'friends' && requesterId !== targetId) {
      const friend = requesterId
        ? db
            .prepare(
              `SELECT id FROM friendships WHERE ((user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)) AND status = 'accepted'`
            )
            .get(requesterId, targetId, targetId, requesterId)
        : null;
      if (!friend) {
        res.status(403).json({ error: 'This profile is visible to friends only.' });
        return;
      }
    }

    res.json({ profile: rowToPublicProfile(db, row, presence.getPresence) });
  });

  // ==================== FRIENDS, BLOCKS, RECENTLY PLAYED & DMS ====================

  router.get('/friends', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const data = listFriendsForUser(db, uid, presence.getPresence);

    const blockedRows = db
      .prepare(
        `SELECT b.blocked_id AS user_id, p.username, p.avatar_id
         FROM blocks b
         JOIN user_profiles p ON p.user_id = b.blocked_id
         WHERE b.blocker_id = ?
         ORDER BY b.created_at DESC`
      )
      .all(uid) as Array<Record<string, unknown>>;

    // Recently played human teammates
    const recentRows = db
      .prepare(
        `SELECT DISTINCT mp2.user_id, p.username, p.avatar_id, p.rank_tier, MAX(m.created_at) AS last_played
         FROM match_players mp1
         JOIN match_players mp2 ON mp2.match_id = mp1.match_id
         JOIN matches m ON m.id = mp1.match_id
         JOIN user_profiles p ON p.user_id = mp2.user_id
         WHERE mp1.user_id = ? AND mp2.user_id IS NOT NULL AND mp2.user_id != ?
         GROUP BY mp2.user_id
         ORDER BY last_played DESC
         LIMIT 12`
      )
      .all(uid, uid) as Array<Record<string, unknown>>;

    res.json({
      ...data,
      blocked: blockedRows.map((r) => ({
        userId: String(r.user_id),
        username: String(r.username),
        avatarId: String(r.avatar_id),
      })),
      recentlyPlayed: recentRows.map((r) => ({
        userId: String(r.user_id),
        username: String(r.username),
        avatarId: String(r.avatar_id),
        rankTier: String(r.rank_tier),
        lastPlayed: Number(r.last_played),
      })),
    });
  });

  router.post('/friends/request', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.targetUserId || '');
    if (!targetId || targetId === uid) {
      res.status(400).json({ error: 'Invalid target player.' });
      return;
    }

    const blocked = db
      .prepare(
        `SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`
      )
      .get(uid, targetId, targetId, uid);
    if (blocked) {
      res.status(403).json({ error: 'Cannot send request because one user has blocked the other.' });
      return;
    }

    const [a, b] = uid < targetId ? [uid, targetId] : [targetId, uid];
    const existing = db
      .prepare(`SELECT id, status FROM friendships WHERE user_a = ? AND user_b = ?`)
      .get(a, b) as { id?: string; status?: string } | undefined;
    if (existing) {
      res.status(409).json({
        error: existing.status === 'accepted' ? 'Already friends.' : 'Friend request already pending.',
      });
      return;
    }

    db.prepare(
      `INSERT INTO friendships (id, user_a, user_b, requester_id, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`
    ).run(crypto.randomUUID().slice(0, 12), a, b, uid, Date.now());

    presence.notifyUser(targetId, { type: 'friend_update' });
    res.json({ ok: true });
  });

  router.post('/friends/respond', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const requestId = String(req.body?.requestId || '');
    const accept = Boolean(req.body?.accept);

    const row = db
      .prepare(`SELECT * FROM friendships WHERE id = ?`)
      .get(requestId) as Record<string, unknown> | undefined;
    if (!row || (String(row.user_a) !== uid && String(row.user_b) !== uid)) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const otherId = String(row.user_a) === uid ? String(row.user_b) : String(row.user_a);

    if (accept) {
      db.prepare(`UPDATE friendships SET status = 'accepted' WHERE id = ?`).run(requestId);
    } else {
      db.prepare(`DELETE FROM friendships WHERE id = ?`).run(requestId);
    }

    presence.notifyUser(otherId, { type: 'friend_update' });
    res.json({ ok: true });
  });

  router.post('/friends/remove', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.targetUserId || '');
    const [a, b] = uid < targetId ? [uid, targetId] : [targetId, uid];
    db.prepare(`DELETE FROM friendships WHERE user_a = ? AND user_b = ?`).run(a, b);
    presence.notifyUser(targetId, { type: 'friend_update' });
    res.json({ ok: true });
  });

  router.post('/friends/block', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.targetUserId || '');
    if (!targetId || targetId === uid) {
      res.status(400).json({ error: 'Invalid player.' });
      return;
    }
    const [a, b] = uid < targetId ? [uid, targetId] : [targetId, uid];
    db.exec('BEGIN');
    try {
      db.prepare(`INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)`).run(
        uid,
        targetId,
        Date.now()
      );
      db.prepare(`DELETE FROM friendships WHERE user_a = ? AND user_b = ?`).run(a, b);
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }
    presence.notifyUser(targetId, { type: 'friend_update' });
    res.json({ ok: true });
  });

  router.post('/friends/unblock', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.targetUserId || '');
    db.prepare(`DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?`).run(uid, targetId);
    res.json({ ok: true });
  });

  router.get('/dms/:otherId', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const otherId = String(req.params.otherId);
    res.json({ messages: listDirectMessages(db, uid, otherId) });
  });

  router.post('/dms/:otherId', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const otherId = String(req.params.otherId);
    const body = sanitizeChatText(String(req.body?.body || ''), true);
    if (!body) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const blocked = db
      .prepare(
        `SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`
      )
      .get(uid, otherId, otherId, uid);
    if (blocked) {
      res.status(403).json({ error: 'Messaging blocked between these accounts.' });
      return;
    }

    const targetProfile = db
      .prepare(`SELECT allow_dms FROM user_profiles WHERE user_id = ?`)
      .get(otherId) as { allow_dms?: string } | undefined;
    if (targetProfile?.allow_dms === 'none') {
      res.status(403).json({ error: 'That player has disabled private messages.' });
      return;
    }
    if (targetProfile?.allow_dms === 'friends') {
      const friend = db
        .prepare(
          `SELECT id FROM friendships WHERE ((user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)) AND status = 'accepted'`
        )
        .get(uid, otherId, otherId, uid);
      if (!friend) {
        res.status(403).json({ error: 'That player accepts DMs from friends only.' });
        return;
      }
    }

    const senderProfile = db
      .prepare(`SELECT username FROM user_profiles WHERE user_id = ?`)
      .get(uid) as { username?: string };
    const id = crypto.randomUUID().slice(0, 12);
    const now = Date.now();
    db.prepare(
      `INSERT INTO direct_messages (id, sender_id, receiver_id, body, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(id, uid, otherId, body, now);

    const entry = {
      id,
      senderId: uid,
      receiverId: otherId,
      senderName: String(senderProfile?.username || 'Operative'),
      body,
      createdAt: now,
    };
    presence.notifyUser(otherId, { type: 'dm_received', message: entry });
    res.json({ message: entry });
  });

  // ==================== CLANS / MAFIA FAMILIES ====================

  router.get('/clans', (req, res) => {
    const q = String(req.query.q || '');
    res.json({ clans: listClans(db, q) });
  });

  router.get('/clans/:clanId', (req, res) => {
    const clan = getClanDetails(db, String(req.params.clanId), (uid) => presence.getPresence(uid).status);
    if (!clan) {
      res.status(404).json({ error: 'Mafia Family not found.' });
      return;
    }
    res.json({ clan });
  });

  router.post('/clans/create', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const name = String(req.body?.name || '').trim();
    const tag = String(req.body?.tag || '').trim().toUpperCase();
    const emblemId = String(req.body?.emblemId || 'crown');
    const motto = sanitizeChatText(String(req.body?.motto || 'Honor among thieves.'), true).slice(0, 90);

    if (name.length < 3 || name.length > 24) {
      res.status(400).json({ error: 'Family name must be 3–24 characters.' });
      return;
    }
    if (!/^[A-Z0-9]{2,5}$/.test(tag)) {
      res.status(400).json({ error: 'Family tag must be 2–5 alphanumeric characters.' });
      return;
    }

    const existingMembership = db.prepare(`SELECT clan_id FROM clan_members WHERE user_id = ?`).get(uid);
    if (existingMembership) {
      res.status(409).json({ error: 'Leave your current Mafia Family before creating a new one.' });
      return;
    }

    const dup = db.prepare(`SELECT id FROM clans WHERE LOWER(name) = LOWER(?) OR LOWER(tag) = LOWER(?)`).get(name, tag);
    if (dup) {
      res.status(409).json({ error: 'Family name or tag is already taken.' });
      return;
    }

    const clanId = crypto.randomUUID().slice(0, 12);
    const now = Date.now();
    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO clans (id, name, tag, emblem_id, motto, leader_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(clanId, name, tag, emblemId, motto, uid, now);
      db.prepare(
        `INSERT INTO clan_members (clan_id, user_id, role, joined_at) VALUES (?, ?, 'leader', ?)`
      ).run(clanId, uid, now);
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
      res.status(500).json({ error: 'Could not create Mafia Family.' });
      return;
    }

    const clan = getClanDetails(db, clanId, (id) => presence.getPresence(id).status);
    res.json({ clan, user: getAuthenticatedUser(db, uid) });
  });

  router.post('/clans/join', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const clanId = String(req.body?.clanId || '');
    const existing = db.prepare(`SELECT clan_id FROM clan_members WHERE user_id = ?`).get(uid);
    if (existing) {
      res.status(409).json({ error: 'You are already in a Mafia Family.' });
      return;
    }
    const clanExists = db.prepare(`SELECT id FROM clans WHERE id = ?`).get(clanId);
    if (!clanExists) {
      res.status(404).json({ error: 'Mafia Family not found.' });
      return;
    }
    db.prepare(`INSERT INTO clan_members (clan_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)`).run(
      clanId,
      uid,
      Date.now()
    );
    const clan = getClanDetails(db, clanId, (id) => presence.getPresence(id).status);
    res.json({ clan, user: getAuthenticatedUser(db, uid) });
  });

  router.post('/clans/leave', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const mem = db
      .prepare(`SELECT clan_id, role FROM clan_members WHERE user_id = ?`)
      .get(uid) as { clan_id?: string; role?: string } | undefined;
    if (!mem?.clan_id) {
      res.status(400).json({ error: 'Not in a Mafia Family.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`DELETE FROM clan_members WHERE user_id = ?`).run(uid);
      if (mem.role === 'leader') {
        const nextMember = db
          .prepare(
            `SELECT user_id FROM clan_members WHERE clan_id = ? ORDER BY CASE role WHEN 'officer' THEN 0 ELSE 1 END, joined_at ASC LIMIT 1`
          )
          .get(mem.clan_id) as { user_id?: string } | undefined;
        if (nextMember?.user_id) {
          db.prepare(`UPDATE clan_members SET role = 'leader' WHERE clan_id = ? AND user_id = ?`).run(
            mem.clan_id,
            nextMember.user_id
          );
          db.prepare(`UPDATE clans SET leader_id = ? WHERE id = ?`).run(nextMember.user_id, mem.clan_id);
        } else {
          db.prepare(`DELETE FROM clans WHERE id = ?`).run(mem.clan_id);
        }
      }
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }

    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  router.post('/clans/role', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.targetUserId || '');
    const role = req.body?.role === 'officer' ? 'officer' : 'member';
    const actor = db
      .prepare(`SELECT clan_id, role FROM clan_members WHERE user_id = ?`)
      .get(uid) as { clan_id?: string; role?: string } | undefined;
    if (!actor?.clan_id || actor.role !== 'leader') {
      res.status(403).json({ error: 'Only the Don (leader) can change member roles.' });
      return;
    }
    db.prepare(`UPDATE clan_members SET role = ? WHERE clan_id = ? AND user_id = ? AND role != 'leader'`).run(
      role,
      actor.clan_id,
      targetId
    );
    const clan = getClanDetails(db, actor.clan_id, (id) => presence.getPresence(id).status);
    res.json({ clan });
  });

  router.post('/clans/kick', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.targetUserId || '');
    const actor = db
      .prepare(`SELECT clan_id, role FROM clan_members WHERE user_id = ?`)
      .get(uid) as { clan_id?: string; role?: string } | undefined;
    if (!actor?.clan_id || (actor.role !== 'leader' && actor.role !== 'officer')) {
      res.status(403).json({ error: 'Insufficient family permissions.' });
      return;
    }
    if (targetId === uid) {
      res.status(400).json({ error: 'Use Leave Family instead.' });
      return;
    }
    db.prepare(`DELETE FROM clan_members WHERE clan_id = ? AND user_id = ? AND role != 'leader'`).run(
      actor.clan_id,
      targetId
    );
    const clan = getClanDetails(db, actor.clan_id, (id) => presence.getPresence(id).status);
    res.json({ clan });
  });

  router.get('/clans/:clanId/chat', authed, (req: AuthedRequest, res) => {
    const clanId = String(req.params.clanId);
    const mem = db
      .prepare(`SELECT 1 FROM clan_members WHERE clan_id = ? AND user_id = ?`)
      .get(clanId, req.authUserId!);
    if (!mem) {
      res.status(403).json({ error: 'Join this family to read family chat.' });
      return;
    }
    const rows = db
      .prepare(`SELECT * FROM clan_messages WHERE clan_id = ? ORDER BY created_at DESC LIMIT 50`)
      .all(clanId) as Array<Record<string, unknown>>;
    res.json({
      messages: rows.reverse().map((r) => ({
        id: String(r.id),
        channel: 'clan' as const,
        senderId: String(r.sender_id),
        senderName: String(r.sender_name),
        body: String(r.body),
        createdAt: Number(r.created_at),
      })),
    });
  });

  // ==================== LEADERBOARDS & MATCH HISTORY ====================

  router.get('/leaderboards', (req, res) => {
    const requesterId = verifySessionToken(db, extractBearerToken(req)) ?? undefined;
    const metric = (String(req.query.metric || 'rank') as Parameters<typeof queryLeaderboard>[1]);
    const scope = (String(req.query.scope || 'global') as 'global' | 'friends' | 'clan');
    const timeframe = (String(req.query.timeframe || 'all') as 'all' | 'seasonal' | 'weekly' | 'daily');

    const entries = queryLeaderboard(db, metric, scope, requesterId, timeframe);
    const clanRows = db
      .prepare(`SELECT id, name, tag, emblem_id, level, xp, wins FROM clans ORDER BY xp DESC, wins DESC LIMIT 20`)
      .all() as Array<Record<string, unknown>>;

    res.json({
      entries,
      clans: clanRows.map((c, idx) => ({
        rank: idx + 1,
        id: String(c.id),
        name: String(c.name),
        tag: String(c.tag),
        emblemId: String(c.emblem_id),
        level: Number(c.level || 1),
        xp: Number(c.xp || 0),
        wins: Number(c.wins || 0),
      })),
    });
  });

  router.get('/matches/history', authed, (req: AuthedRequest, res) => {
    res.json({ matches: getMatchHistoryForUser(db, req.authUserId!) });
  });

  router.post('/matches/solo-record', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const body = req.body || {};
    const matchId = crypto.randomUUID().slice(0, 12);
    const now = Date.now();
    const won = Boolean(body.won);
    const kills = Math.max(0, Number(body.kills || 0));
    const deaths = Math.max(0, Number(body.deaths || 0));
    const wavesCleared = Math.max(0, Number(body.wavesCleared || 1));
    const heists = Math.max(0, Number(body.heists || 0));
    const combos = Math.max(0, Number(body.combos || 0));
    const damageDealt = Math.max(0, Number(body.damageDealt || 0));
    const characterId = (String(body.characterId || 'rook') in CHARACTERS ? String(body.characterId) : 'rook') as CharacterId;
    const weaponDamage = (body.weaponDamage && typeof body.weaponDamage === 'object' ? body.weaponDamage : {}) as Record<string, number>;
    const elapsedSec = Math.max(1, Number(body.elapsedSec || 60));
    const mode = String(body.mode || 'standard');
    const district = String(body.district || 'downtown');

    const profile = db.prepare(`SELECT username FROM user_profiles WHERE user_id = ?`).get(uid) as { username?: string };
    const prog = applyMatchProgressionToUser(db, {
      userId: uid,
      won,
      kills,
      deaths,
      wavesCleared,
      heists,
      combos,
      characterId,
      weaponDamage,
      isCompetitive: false,
      elapsedSec,
      bossDefeated: won && (mode === 'standard' || mode === 'boss_rush'),
      heatCleared: Number(body.heat || 0),
    });

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO matches (id, mode, district, region, winner_team, duration_sec, waves_cleared, created_at)
         VALUES (?, ?, ?, 'na-east', ?, ?, ?, ?)`
      ).run(matchId, mode, district, won ? 'crew' : 'enemies', Math.round(elapsedSec), wavesCleared, now);

      db.prepare(
        `INSERT INTO match_players (id, match_id, user_id, display_name, is_bot, character_id, team, kills, deaths, damage_dealt, heists, rank_delta, placement, weapon_breakdown_json)
         VALUES (?, ?, ?, ?, 0, ?, 'crew', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID().slice(0, 12),
        matchId,
        uid,
        String(profile?.username || 'Operative'),
        characterId,
        kills,
        deaths,
        Math.round(damageDealt),
        heists,
        prog.rankDelta,
        won ? 1 : 2,
        JSON.stringify(weaponDamage)
      );
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }

    res.json({ user: getAuthenticatedUser(db, uid), progression: prog });
  });

  // ==================== MISSIONS, SEASON TRACK, COSMETICS & UNLOCKS ====================

  router.post('/missions/claim', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const missionId = String(req.body?.missionId || '');
    const row = db.prepare(`SELECT missions_json FROM user_profiles WHERE user_id = ?`).get(uid) as { missions_json?: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const missions = safeJsonParse<MissionProgress[]>(row.missions_json, DEFAULT_MISSIONS.map((m) => ({ ...m })));
    const target = missions.find((m) => m.id === missionId);
    if (!target || target.claimed || target.progress < target.target) {
      res.status(400).json({ error: 'Mission is not ready to claim.' });
      return;
    }
    target.claimed = true;
    db.prepare(
      `UPDATE user_profiles SET reputation = reputation + ?, season_xp = season_xp + ?, missions_json = ?, updated_at = ? WHERE user_id = ?`
    ).run(target.rewardRep, target.rewardSeasonXp, JSON.stringify(missions), Date.now(), uid);

    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  router.post('/missions/daily-login', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const today = new Date().toISOString().slice(0, 10);
    const row = db
      .prepare(`SELECT last_login_date, login_streak FROM user_profiles WHERE user_id = ?`)
      .get(uid) as { last_login_date?: string; login_streak?: number } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    if (row.last_login_date === today) {
      res.status(400).json({ error: 'Today’s login reward was already claimed.' });
      return;
    }
    const nextStreak = Math.min(7, Number(row.login_streak || 0) + 1);
    const repBonus = 30 + nextStreak * 10;
    db.prepare(
      `UPDATE user_profiles SET reputation = reputation + ?, season_xp = season_xp + 50, login_streak = ?, last_login_date = ?, updated_at = ? WHERE user_id = ?`
    ).run(repBonus, nextStreak, today, Date.now(), uid);

    res.json({ user: getAuthenticatedUser(db, uid), repBonus });
  });

  router.post('/season/claim', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const tierNum = Number(req.body?.tier || 0);
    const tierDef = SEASON_TRACK.find((t) => t.tier === tierNum);
    if (!tierDef) {
      res.status(400).json({ error: 'Invalid season tier.' });
      return;
    }
    const row = db
      .prepare(`SELECT season_xp, season_claimed_json, unlocked_cosmetics_json FROM user_profiles WHERE user_id = ?`)
      .get(uid) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    if (Number(row.season_xp || 0) < tierDef.requiredXp) {
      res.status(400).json({ error: 'Not enough Season XP for this tier.' });
      return;
    }
    const claimed = safeJsonParse<number[]>(String(row.season_claimed_json || '[]'), []);
    if (claimed.includes(tierNum)) {
      res.status(400).json({ error: 'Tier already claimed.' });
      return;
    }
    claimed.push(tierNum);
    const unlockedCos = new Set(
      safeJsonParse<string[]>(String(row.unlocked_cosmetics_json || '[]'), Object.values(DEFAULT_COSMETICS))
    );
    if (tierDef.cosmeticId) unlockedCos.add(tierDef.cosmeticId);

    db.prepare(
      `UPDATE user_profiles SET reputation = reputation + ?, season_claimed_json = ?, unlocked_cosmetics_json = ?, updated_at = ? WHERE user_id = ?`
    ).run(
      tierDef.repBonus,
      JSON.stringify(claimed),
      JSON.stringify(Array.from(unlockedCos)),
      Date.now(),
      uid
    );

    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  router.post('/cosmetics/unlock', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const cosmeticId = String(req.body?.cosmeticId || '');
    const def = COSMETICS_CATALOG.find((c) => c.id === cosmeticId);
    if (!def) {
      res.status(404).json({ error: 'Cosmetic item not found.' });
      return;
    }
    const row = db
      .prepare(`SELECT reputation, unlocked_cosmetics_json FROM user_profiles WHERE user_id = ?`)
      .get(uid) as { reputation?: number; unlocked_cosmetics_json?: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const unlocked = new Set(
      safeJsonParse<string[]>(row.unlocked_cosmetics_json, Object.values(DEFAULT_COSMETICS))
    );
    if (unlocked.has(cosmeticId)) {
      res.json({ user: getAuthenticatedUser(db, uid) });
      return;
    }
    if (Number(row.reputation || 0) < def.costRep) {
      res.status(400).json({ error: `Requires ${def.costRep} Reputation.` });
      return;
    }
    unlocked.add(cosmeticId);
    db.prepare(
      `UPDATE user_profiles SET reputation = reputation - ?, unlocked_cosmetics_json = ?, updated_at = ? WHERE user_id = ?`
    ).run(def.costRep, JSON.stringify(Array.from(unlocked)), Date.now(), uid);

    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  router.post('/cosmetics/equip', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const cosmeticId = String(req.body?.cosmeticId || '');
    const def = COSMETICS_CATALOG.find((c) => c.id === cosmeticId);
    if (!def) {
      res.status(404).json({ error: 'Cosmetic item not found.' });
      return;
    }
    const row = db
      .prepare(`SELECT cosmetics_json, unlocked_cosmetics_json FROM user_profiles WHERE user_id = ?`)
      .get(uid) as { cosmetics_json?: string; unlocked_cosmetics_json?: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const unlocked = safeJsonParse<string[]>(row.unlocked_cosmetics_json, Object.values(DEFAULT_COSMETICS));
    if (!unlocked.includes(cosmeticId) && def.costRep > 0) {
      res.status(403).json({ error: 'Unlock this cosmetic first.' });
      return;
    }
    const loadout = safeJsonParse<CosmeticLoadout>(row.cosmetics_json, { ...DEFAULT_COSMETICS });
    loadout[def.slot] = cosmeticId;
    db.prepare(`UPDATE user_profiles SET cosmetics_json = ?, updated_at = ? WHERE user_id = ?`).run(
      JSON.stringify(loadout),
      Date.now(),
      uid
    );
    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  router.post('/characters/unlock', authed, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const cid = String(req.body?.characterId || '') as CharacterId;
    const def = CHARACTERS[cid];
    if (!def) {
      res.status(404).json({ error: 'Character not found.' });
      return;
    }
    const row = db
      .prepare(`SELECT reputation, unlocked_characters_json FROM user_profiles WHERE user_id = ?`)
      .get(uid) as { reputation?: number; unlocked_characters_json?: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const unlocked = new Set(safeJsonParse<CharacterId[]>(row.unlocked_characters_json, ['rook', 'brick', 'vee']));
    if (unlocked.has(cid)) {
      res.json({ user: getAuthenticatedUser(db, uid) });
      return;
    }
    if (Number(row.reputation || 0) < def.unlockCostRep) {
      res.status(400).json({ error: `Requires ${def.unlockCostRep} Reputation.` });
      return;
    }
    unlocked.add(cid);
    db.prepare(
      `UPDATE user_profiles SET reputation = reputation - ?, unlocked_characters_json = ?, updated_at = ? WHERE user_id = ?`
    ).run(def.unlockCostRep, JSON.stringify(Array.from(unlocked)), Date.now(), uid);

    res.json({ user: getAuthenticatedUser(db, uid) });
  });

  // ==================== PLAYER REPORTS ====================

  router.post('/reports', authed, writeLimiter, (req: AuthedRequest, res) => {
    const uid = req.authUserId!;
    const targetId = String(req.body?.reportedUserId || '');
    const reason = sanitizeChatText(String(req.body?.reason || 'Disruptive conduct'), true).slice(0, 64);
    const details = sanitizeChatText(String(req.body?.details || ''), true).slice(0, 240);
    const matchId = req.body?.matchId ? String(req.body.matchId) : null;

    if (!targetId || targetId === uid) {
      res.status(400).json({ error: 'Invalid report target.' });
      return;
    }
    db.prepare(
      `INSERT INTO reports (id, reporter_id, reported_user_id, match_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID().slice(0, 12), uid, targetId, matchId, reason, details, Date.now());
    res.json({ ok: true });
  });

  return router;
}
