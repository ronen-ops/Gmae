import {
  AuthenticatedUser,
  CharacterId,
  ChatMessageEntry,
  ClanInfo,
  ClanSummary,
  DirectMessageEntry,
  FriendEntry,
  FriendRequestEntry,
  LeaderboardEntry,
  MatchHistoryRecord,
  MetaProgress,
  ProfileVisibility,
  PublicProfile,
} from '../shared/types';

// Session token strictly kept in JS memory (never localStorage / sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(`/api${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const socialApi = {
  register: (payload: {
    email: string;
    username: string;
    password: string;
    guestMeta?: MetaProgress;
  }) =>
    apiFetch<{ token: string; user: AuthenticatedUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: AuthenticatedUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  me: () => apiFetch<{ user: AuthenticatedUser }>('/auth/me'),

  forgotPassword: (email: string) =>
    apiFetch<{ ok: boolean; message: string; previewResetCode?: string }>(
      '/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) }
    ),

  resetPassword: (payload: { email: string; code: string; newPassword: string }) =>
    apiFetch<{ ok: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  transferGuest: (guestMeta: MetaProgress) =>
    apiFetch<{ user: AuthenticatedUser }>('/auth/transfer-guest', {
      method: 'POST',
      body: JSON.stringify({ guestMeta }),
    }),

  updateProfile: (payload: {
    username?: string;
    avatarId?: CharacterId;
    bio?: string;
    visibility?: ProfileVisibility;
    appearOffline?: boolean;
    allowDms?: 'all' | 'friends' | 'none';
    allowInvites?: 'all' | 'friends' | 'none';
  }) =>
    apiFetch<{ user: AuthenticatedUser }>('/profile/update', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  searchPlayers: (q: string) =>
    apiFetch<{ players: PublicProfile[] }>(`/profile/search?q=${encodeURIComponent(q)}`),

  getPublicProfile: (userId: string) =>
    apiFetch<{ profile: PublicProfile }>(`/profile/${encodeURIComponent(userId)}`),

  getFriends: () =>
    apiFetch<{
      friends: FriendEntry[];
      incomingRequests: FriendRequestEntry[];
      outgoingRequests: FriendRequestEntry[];
      blockedIds: string[];
      blocked: Array<{ userId: string; username: string; avatarId: string }>;
      recentlyPlayed: Array<{
        userId: string;
        username: string;
        avatarId: string;
        rankTier: string;
        lastPlayed: number;
      }>;
    }>('/friends'),

  sendFriendRequest: (targetUserId: string) =>
    apiFetch<{ ok: boolean }>('/friends/request', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  respondFriendRequest: (requestId: string, accept: boolean) =>
    apiFetch<{ ok: boolean }>('/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, accept }),
    }),

  removeFriend: (targetUserId: string) =>
    apiFetch<{ ok: boolean }>('/friends/remove', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  blockPlayer: (targetUserId: string) =>
    apiFetch<{ ok: boolean }>('/friends/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  unblockPlayer: (targetUserId: string) =>
    apiFetch<{ ok: boolean }>('/friends/unblock', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  getDms: (otherId: string) =>
    apiFetch<{ messages: DirectMessageEntry[] }>(`/dms/${encodeURIComponent(otherId)}`),

  sendDm: (otherId: string, body: string) =>
    apiFetch<{ message: DirectMessageEntry }>(`/dms/${encodeURIComponent(otherId)}`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  listClans: (q = '') =>
    apiFetch<{ clans: ClanSummary[] }>(`/clans?q=${encodeURIComponent(q)}`),

  getClan: (clanId: string) =>
    apiFetch<{ clan: ClanInfo }>(`/clans/${encodeURIComponent(clanId)}`),

  createClan: (payload: { name: string; tag: string; emblemId: string; motto: string }) =>
    apiFetch<{ clan: ClanInfo; user: AuthenticatedUser }>('/clans/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinClan: (clanId: string) =>
    apiFetch<{ clan: ClanInfo; user: AuthenticatedUser }>('/clans/join', {
      method: 'POST',
      body: JSON.stringify({ clanId }),
    }),

  leaveClan: () =>
    apiFetch<{ user: AuthenticatedUser }>('/clans/leave', { method: 'POST' }),

  setClanRole: (targetUserId: string, role: 'officer' | 'member') =>
    apiFetch<{ clan: ClanInfo }>('/clans/role', {
      method: 'POST',
      body: JSON.stringify({ targetUserId, role }),
    }),

  kickClanMember: (targetUserId: string) =>
    apiFetch<{ clan: ClanInfo }>('/clans/kick', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),

  getClanChat: (clanId: string) =>
    apiFetch<{ messages: ChatMessageEntry[] }>(`/clans/${encodeURIComponent(clanId)}/chat`),

  getLeaderboards: (params: {
    metric: string;
    scope: 'global' | 'friends' | 'clan';
    timeframe: 'all' | 'seasonal' | 'weekly' | 'daily';
  }) =>
    apiFetch<{
      entries: LeaderboardEntry[];
      clans: Array<{
        rank: number;
        id: string;
        name: string;
        tag: string;
        emblemId: string;
        level: number;
        xp: number;
        wins: number;
      }>;
    }>(
      `/leaderboards?metric=${encodeURIComponent(params.metric)}&scope=${encodeURIComponent(params.scope)}&timeframe=${encodeURIComponent(params.timeframe)}`
    ),

  getMatchHistory: () =>
    apiFetch<{ matches: MatchHistoryRecord[] }>('/matches/history'),

  recordSoloMatch: (payload: {
    won: boolean;
    kills: number;
    deaths: number;
    wavesCleared: number;
    heists: number;
    combos: number;
    damageDealt: number;
    characterId: CharacterId;
    weaponDamage: Record<string, number>;
    elapsedSec: number;
    mode: string;
    district: string;
    heat: number;
  }) =>
    apiFetch<{
      user: AuthenticatedUser;
      progression: { rankDelta: number; unlockedAchievements: string[] };
    }>('/matches/solo-record', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  claimMission: (missionId: string) =>
    apiFetch<{ user: AuthenticatedUser }>('/missions/claim', {
      method: 'POST',
      body: JSON.stringify({ missionId }),
    }),

  claimDailyLogin: () =>
    apiFetch<{ user: AuthenticatedUser; repBonus: number }>('/missions/daily-login', {
      method: 'POST',
    }),

  claimSeasonTier: (tier: number) =>
    apiFetch<{ user: AuthenticatedUser }>('/season/claim', {
      method: 'POST',
      body: JSON.stringify({ tier }),
    }),

  unlockCosmetic: (cosmeticId: string) =>
    apiFetch<{ user: AuthenticatedUser }>('/cosmetics/unlock', {
      method: 'POST',
      body: JSON.stringify({ cosmeticId }),
    }),

  equipCosmetic: (cosmeticId: string) =>
    apiFetch<{ user: AuthenticatedUser }>('/cosmetics/equip', {
      method: 'POST',
      body: JSON.stringify({ cosmeticId }),
    }),

  unlockCharacter: (characterId: CharacterId) =>
    apiFetch<{ user: AuthenticatedUser }>('/characters/unlock', {
      method: 'POST',
      body: JSON.stringify({ characterId }),
    }),

  reportPlayer: (payload: {
    reportedUserId: string;
    reason: string;
    details?: string;
    matchId?: string;
  }) =>
    apiFetch<{ ok: boolean }>('/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
