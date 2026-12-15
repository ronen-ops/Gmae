import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, Response } from 'express';

const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function hashResetCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

export function createSession(db: DatabaseSync, userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare(
    `INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`
  ).run(token, userId, now + SESSION_TTL_MS, now);
  return token;
}

export function verifySessionToken(
  db: DatabaseSync,
  token: string | null | undefined
): string | null {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const row = db
    .prepare(`SELECT user_id, expires_at FROM sessions WHERE token = ?`)
    .get(token) as { user_id?: string; expires_at?: number } | undefined;
  if (!row?.user_id) return null;
  if (Number(row.expires_at || 0) < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }
  return String(row.user_id);
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export interface AuthedRequest extends Request {
  authUserId?: string;
}

export function requireAuth(db: DatabaseSync) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    const userId = verifySessionToken(db, token);
    if (!userId) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    req.authUserId = userId;
    next();
  };
}

export function createRateLimiter(options: { windowMs: number; max: number }) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const cur = buckets.get(key);
    if (!cur || cur.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    if (cur.count >= options.max) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    cur.count += 1;
    next();
  };
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validateUsername(username: string): boolean {
  const u = username.trim();
  return u.length >= 3 && u.length <= 18 && /^[a-zA-Z0-9_.\- ]+$/.test(u);
}

const MODERATION_WORDS = ['badword1', 'slur1', 'spamlink'];

export function sanitizeChatText(raw: string, applyFilter = true): string {
  let clean = (raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 280);
  if (applyFilter) {
    for (const w of MODERATION_WORDS) {
      clean = clean.replace(new RegExp(w, 'gi'), '***');
    }
  }
  return clean;
}
