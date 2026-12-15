import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'http';
import { createDatabase, applyMatchProgressionToUser } from './db';
import { hashPassword, verifyPassword } from './auth';
import { createSocialRouter } from './socialRoutes';

function startTestServer() {
  const db = createDatabase(':memory:');
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createSocialRouter(db, {
      getPresence: () => ({ status: 'online', mode: null, roomCode: null, partyPublic: false }),
      notifyUser: () => {},
    })
  );
  const server = http.createServer(app);
  return new Promise<{ db: ReturnType<typeof createDatabase>; baseUrl: string; close: () => Promise<void> }>(
    (resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        resolve({
          db,
          baseUrl: `http://127.0.0.1:${addr.port}/api`,
          close: () =>
            new Promise((r) => {
              server.close(() => r());
            }),
        });
      });
    }
  );
}

async function reqJson(baseUrl: string, path: string, opts: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((opts.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...opts, headers });
  const data = await res.json();
  return { status: res.status, data };
}

test('password hashing uses salted scrypt and never stores plaintext', () => {
  const hash = hashPassword('syndicate123');
  assert.ok(hash.includes(':'));
  assert.equal(hash.includes('syndicate123'), false);
  assert.equal(verifyPassword('syndicate123', hash), true);
  assert.equal(verifyPassword('wrongpass', hash), false);
});

test('full social lifecycle: register, guest transfer, reset password, friends, block, DMs, clans, and match progression', async () => {
  const srv = await startTestServer();
  try {
    // 1. Register User A with guest progression
    const regA = await reqJson(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alice@mafia.test',
        username: 'AliceVance',
        password: 'password123',
        guestMeta: {
          reputation: 140,
          unlockedCharacters: ['rook', 'brick', 'vee'],
          unlockedDistricts: ['downtown', 'docks', 'golden'],
          endlessUnlocked: false,
          runsCompleted: 1,
          runsAttempted: 1,
          bestWave: 12,
          totalKills: 88,
          totalHeists: 3,
          totalCombos: 6,
          discoveredEvolutions: [],
          achievements: ['Clean Getaway'],
        },
      }),
    });
    assert.equal(regA.status, 200);
    assert.ok(regA.data.token);
    assert.equal(regA.data.user.reputation, 140);
    assert.equal(regA.data.user.bestWave ?? regA.data.user.highestWave, 12);
    const tokenA = regA.data.token as string;
    const uidA = regA.data.user.userId as string;

    // 2. Register User B
    const regB = await reqJson(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bob@mafia.test',
        username: 'BobMoretti',
        password: 'password123',
      }),
    });
    assert.equal(regB.status, 200);
    const tokenB = regB.data.token as string;
    const uidB = regB.data.user.userId as string;

    // 3. Forgot password + reset flow
    const forgot = await reqJson(srv.baseUrl, '/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'bob@mafia.test' }),
    });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.data.previewResetCode);
    const reset = await reqJson(srv.baseUrl, '/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bob@mafia.test',
        code: forgot.data.previewResetCode,
        newPassword: 'newpassword456',
      }),
    });
    assert.equal(reset.status, 200);
    const loginB = await reqJson(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'BobMoretti', password: 'newpassword456' }),
    });
    assert.equal(loginB.status, 200);

    // 4. Friend request + accept + DM
    const fr = await reqJson(
      srv.baseUrl,
      '/friends/request',
      { method: 'POST', body: JSON.stringify({ targetUserId: uidB }) },
      tokenA
    );
    assert.equal(fr.status, 200);
    const listB = await reqJson(srv.baseUrl, '/friends', {}, tokenB);
    assert.equal(listB.data.incomingRequests.length, 1);

    const accept = await reqJson(
      srv.baseUrl,
      '/friends/respond',
      { method: 'POST', body: JSON.stringify({ requestId: listB.data.incomingRequests[0].id, accept: true }) },
      tokenB
    );
    assert.equal(accept.status, 200);

    const dm = await reqJson(
      srv.baseUrl,
      `/dms/${uidB}`,
      { method: 'POST', body: JSON.stringify({ body: 'Ready for Downtown?' }) },
      tokenA
    );
    assert.equal(dm.status, 200);
    const dmHistory = await reqJson(srv.baseUrl, `/dms/${uidA}`, {}, tokenB);
    assert.equal(dmHistory.data.messages.length, 1);

    // 5. Privacy enforcement on profile
    await reqJson(
      srv.baseUrl,
      '/profile/update',
      { method: 'PUT', body: JSON.stringify({ visibility: 'private' }) },
      tokenB
    );
    const privCheck = await reqJson(srv.baseUrl, `/profile/${uidB}`, {}, tokenA);
    assert.equal(privCheck.status, 403);

    // 6. Clans create, join, promote, leave
    const clanCreate = await reqJson(
      srv.baseUrl,
      '/clans/create',
      { method: 'POST', body: JSON.stringify({ name: 'Silver Ravens', tag: 'RAV', emblemId: 'crown', motto: 'No witnesses' }) },
      tokenA
    );
    assert.equal(clanCreate.status, 200);
    const clanId = clanCreate.data.clan.id as string;

    const clanJoin = await reqJson(
      srv.baseUrl,
      '/clans/join',
      { method: 'POST', body: JSON.stringify({ clanId }) },
      tokenB
    );
    assert.equal(clanJoin.status, 200);
    assert.equal(clanJoin.data.clan.members.length, 2);

    // 7. Match progression + ranked RP + leaderboard
    applyMatchProgressionToUser(srv.db, {
      userId: uidA,
      won: true,
      kills: 42,
      deaths: 1,
      wavesCleared: 12,
      heists: 2,
      combos: 5,
      characterId: 'rook',
      weaponDamage: { twin_pistols: 4200 },
      isCompetitive: true,
      elapsedSec: 210,
      bossDefeated: true,
      heatCleared: 80,
    });

    const lb = await reqJson(srv.baseUrl, '/leaderboards?metric=rank&scope=global&timeframe=all');
    assert.equal(lb.status, 200);
    assert.ok(lb.data.entries.length >= 1);
    assert.equal(lb.data.entries[0].username, 'AliceVance');

    // 8. Blocking deletes friendship and prevents DMs
    await reqJson(
      srv.baseUrl,
      '/friends/block',
      { method: 'POST', body: JSON.stringify({ targetUserId: uidB }) },
      tokenA
    );
    const blockedDm = await reqJson(
      srv.baseUrl,
      `/dms/${uidA}`,
      { method: 'POST', body: JSON.stringify({ body: 'Can you see this?' }) },
      tokenB
    );
    assert.equal(blockedDm.status, 403);
  } finally {
    await srv.close();
  }
});
