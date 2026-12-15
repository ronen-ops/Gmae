import React, { useCallback, useEffect, useState } from 'react';
import { Eye, MessageSquare, Search, Shield, Trophy, UserPlus, Users } from 'lucide-react';
import { socialApi } from '../client/api';
import { CHARACTER_PORTRAITS } from '../client/portraits';
import { CHARACTERS, CLAN_EMBLEMS, COSMETICS_CATALOG, getRankForPoints } from '../shared/content';
import {
  AuthenticatedUser,
  CharacterId,
  ClanInfo,
  ClanSummary,
  DirectMessageEntry,
  FriendEntry,
  FriendRequestEntry,
  LeaderboardEntry,
  LobbyState,
  OnlineDashboardSnapshot,
  PublicProfile,
} from '../shared/types';

interface PublicProfileModalProps {
  profile: PublicProfile;
  currentUserId?: string;
  onClose: () => void;
  onAddFriend?: (uid: string) => void;
  onBlockPlayer?: (uid: string) => void;
  onReportPlayer?: (uid: string, name: string) => void;
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({
  profile,
  currentUserId,
  onClose,
  onAddFriend,
  onBlockPlayer,
  onReportPlayer,
}) => {
  const rank = getRankForPoints(profile.rankPoints);
  const totalMatches = profile.wins + profile.losses;
  const winPct = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;
  const titleDef = COSMETICS_CATALOG.find((c) => c.id === profile.cosmetics?.titleId);
  const bannerDef = COSMETICS_CATALOG.find((c) => c.id === profile.cosmetics?.bannerId);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#101520] border border-slate-700 rounded-lg overflow-hidden shadow-2xl">
        <div
          className="p-5 border-b border-slate-800 flex items-center justify-between gap-4"
          style={{ background: `linear-gradient(120deg, ${bannerDef?.color || '#1e293b'}33, #101520)` }}
        >
          <div className="flex items-center gap-4">
            <img
              src={CHARACTER_PORTRAITS[(profile.avatarId as CharacterId) || 'rook']}
              alt={profile.username}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-md object-cover border-2 border-amber-500/60"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                {profile.clanTag && (
                  <span className="px-1.5 py-0.5 bg-amber-500/20 border border-amber-500/50 rounded text-[11px] font-mono-num text-amber-300">
                    [{profile.clanTag}]
                  </span>
                )}
                <h2 className="font-display text-2xl font-bold text-white">{profile.username}</h2>
                <span
                  className="px-2 py-0.5 rounded text-[11px] font-bold"
                  style={{ backgroundColor: `${rank.color}22`, color: rank.color, border: `1px solid ${rank.color}55` }}
                >
                  {rank.badgeIcon} {rank.name} ({profile.rankPoints} RP)
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Level {profile.accountLevel} · {titleDef?.name || 'Street Associate'}
                {profile.clanName ? ` · Family: ${profile.clanName}` : ''}
              </p>
              {profile.bio && <p className="text-xs text-slate-400 italic mt-1">“{profile.bio}”</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-xs cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Victories / Win %</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400">
                {profile.wins} ({winPct}%)
              </div>
            </div>
            <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Eliminations</div>
              <div className="font-mono-num text-lg font-bold text-white">{profile.eliminations}</div>
            </div>
            <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Highest Wave</div>
              <div className="font-mono-num text-lg font-bold text-amber-400">{profile.highestWave}</div>
            </div>
            <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Favorite Operative</div>
              <div className="font-semibold text-sm text-sky-300 mt-0.5">
                {CHARACTERS[profile.favoriteCharacter]?.name || 'Rook'}
              </div>
            </div>
          </div>

          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3.5 space-y-2">
            <div className="text-xs font-bold text-slate-400 uppercase">Equipped Cosmetics &amp; Badges</div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {Object.values(profile.cosmetics || {}).map((cid) => {
                const item = COSMETICS_CATALOG.find((c) => c.id === cid);
                if (!item) return null;
                return (
                  <span key={cid} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                    {item.name}
                  </span>
                );
              })}
            </div>
            {profile.achievements.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {profile.achievements.map((a) => (
                  <span key={a} className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-600/50 text-emerald-300 text-[11px]">
                    ★ {a}
                  </span>
                ))}
              </div>
            )}
          </div>

          {currentUserId && currentUserId !== profile.userId && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {onAddFriend && (
                <button
                  type="button"
                  onClick={() => onAddFriend(profile.userId)}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                >
                  Send Friend Request
                </button>
              )}
              {onBlockPlayer && (
                <button
                  type="button"
                  onClick={() => onBlockPlayer(profile.userId)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-red-900 text-slate-200 text-xs rounded cursor-pointer"
                >
                  Block
                </button>
              )}
              {onReportPlayer && (
                <button
                  type="button"
                  onClick={() => onReportPlayer(profile.userId, profile.username)}
                  className="px-3 py-1.5 bg-red-950 hover:bg-red-900 border border-red-700/60 text-red-200 text-xs rounded cursor-pointer"
                >
                  Report
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface FriendsPanelProps {
  user: AuthenticatedUser | null;
  dashboard: OnlineDashboardSnapshot;
  lobby: LobbyState | null;
  refreshSignal: number;
  incomingDms: DirectMessageEntry[];
  onRequireAuth: () => void;
  onJoinRoom: (roomCode: string) => void;
  onSpectateRoom: (roomCode: string) => void;
  onInviteFriend: (userId: string) => void;
  onViewProfile: (userId: string) => void;
  onNotify: (msg: string) => void;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  user,
  dashboard,
  lobby,
  refreshSignal,
  incomingDms,
  onRequireAuth,
  onJoinRoom,
  onSpectateRoom,
  onInviteFriend,
  onViewProfile,
  onNotify,
}) => {
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestEntry[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestEntry[]>([]);
  const [blocked, setBlocked] = useState<Array<{ userId: string; username: string; avatarId: string }>>([]);
  const [recent, setRecent] = useState<Array<{ userId: string; username: string; avatarId: string; rankTier: string }>>([]);

  const [dmTarget, setDmTarget] = useState<{ userId: string; username: string } | null>(null);
  const [dmMessages, setDmMessages] = useState<DirectMessageEntry[]>([]);
  const [dmDraft, setDmDraft] = useState('');

  const loadFriendsData = useCallback(async () => {
    if (!user) return;
    try {
      const data = await socialApi.getFriends();
      setFriends(data.friends ?? []);
      setIncoming(data.incomingRequests ?? []);
      setOutgoing(data.outgoingRequests ?? []);
      setBlocked(data.blocked ?? []);
      setRecent(data.recentlyPlayed ?? []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadFriendsData();
  }, [loadFriendsData, refreshSignal]);

  useEffect(() => {
    if (!dmTarget) return;
    socialApi
      .getDms(dmTarget.userId)
      .then((res) => setDmMessages(res.messages))
      .catch(() => {});
  }, [dmTarget, incomingDms]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await socialApi.searchPlayers(searchQ);
      setSearchResults(res.players);
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleSendFriendRequest = async (uid: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await socialApi.sendFriendRequest(uid);
      onNotify('Friend request sent.');
      loadFriendsData();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleRespond = async (requestId: string, accept: boolean) => {
    try {
      await socialApi.respondFriendRequest(requestId, accept);
      loadFriendsData();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmTarget || !dmDraft.trim()) return;
    try {
      const res = await socialApi.sendDm(dmTarget.userId, dmDraft.trim());
      setDmMessages((prev) => [...prev, res.message]);
      setDmDraft('');
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Online Players Dashboard Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-3">
          <div className="text-[11px] text-slate-400">Players Online</div>
          <div data-testid="online-total" className="font-mono-num text-2xl font-bold text-white">
            {dashboard.totalOnline}
          </div>
        </div>
        <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-3">
          <div className="text-[11px] text-slate-400">In Matches</div>
          <div className="font-mono-num text-2xl font-bold text-amber-400">{dashboard.inMatch}</div>
        </div>
        <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-3">
          <div className="text-[11px] text-slate-400">Searching Match</div>
          <div className="font-mono-num text-2xl font-bold text-sky-400">{dashboard.searching}</div>
        </div>
        <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-3">
          <div className="text-[11px] text-slate-400">Available to Join</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-400">{dashboard.available}</div>
        </div>
      </div>

      {/* Player Search */}
      <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search player usernames..."
              className="w-full pl-9 pr-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
          >
            Search Players
          </button>
        </form>

        {searchResults.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
            {searchResults.map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-2 bg-[#0b0e14] border border-slate-800 rounded p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={CHARACTER_PORTRAITS[(p.avatarId as CharacterId) || 'rook']}
                    alt={p.username}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded object-cover"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {p.clanTag ? `[${p.clanTag}] ` : ''}
                      {p.username}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Lv.{p.accountLevel} · {p.onlineStatus || 'offline'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onViewProfile(p.userId)}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-xs rounded cursor-pointer"
                  >
                    Profile
                  </button>
                  {user && p.userId !== user.userId && (
                    <button
                      type="button"
                      onClick={() => handleSendFriendRequest(p.userId)}
                      className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" /> Add
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!user ? (
        <div className="bg-[#0e131e] border border-amber-500/40 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-bold text-white">Sign In For Friends &amp; DMs</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Add friends, track live online status, send direct messages, and join parties with 1 click.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
          >
            Sign In / Register
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Friends + Requests */}
          <div className="lg:col-span-7 space-y-4">
            {incoming.length > 0 && (
              <div className="bg-[#0e131e] border border-sky-500/50 rounded-lg p-4 space-y-2">
                <h3 className="text-xs font-bold text-sky-400 uppercase">
                  Incoming Friend Requests ({incoming.length})
                </h3>
                {incoming.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between bg-[#0b0e14] border border-slate-800 rounded p-2.5"
                  >
                    <span className="text-sm font-semibold text-white">{req.fromUsername}</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleRespond(req.id, true)}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespond(req.id, false)}
                        className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-300 uppercase">
                  Friends ({friends.length})
                </h3>
                {outgoing.length > 0 && (
                  <span className="text-[11px] text-slate-400">{outgoing.length} pending sent</span>
                )}
              </div>

              {friends.length === 0 ? (
                <p className="text-xs text-slate-500">No friends added yet. Search usernames above to connect.</p>
              ) : (
                friends.map((f) => (
                  <div
                    key={f.userId}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#0b0e14] border border-slate-800 rounded p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          f.onlineStatus === 'online'
                            ? 'bg-emerald-400'
                            : f.onlineStatus === 'in_match'
                              ? 'bg-amber-400'
                              : f.onlineStatus === 'searching'
                                ? 'bg-sky-400'
                                : 'bg-slate-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {f.clanTag ? `[${f.clanTag}] ` : ''}
                          {f.username}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {f.onlineStatus === 'in_match'
                            ? `In Match (${f.currentMode || 'Game'})`
                            : f.onlineStatus === 'searching'
                              ? 'Searching Match...'
                              : f.onlineStatus === 'online'
                                ? f.currentPartyCode
                                  ? `In Party ${f.currentPartyCode}`
                                  : 'Online'
                                : 'Offline'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {f.currentPartyCode && f.onlineStatus === 'online' && (
                        <button
                          type="button"
                          onClick={() => onJoinRoom(f.currentPartyCode!)}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded cursor-pointer"
                        >
                          Join Party
                        </button>
                      )}
                      {f.currentPartyCode && f.onlineStatus === 'in_match' && (
                        <button
                          type="button"
                          onClick={() => onSpectateRoom(f.currentPartyCode!)}
                          className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded cursor-pointer flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> Spectate
                        </button>
                      )}
                      {lobby && f.onlineStatus === 'online' && (
                        <button
                          type="button"
                          onClick={() => onInviteFriend(f.userId)}
                          className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                        >
                          Invite
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDmTarget({ userId: f.userId, username: f.username })}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded cursor-pointer flex items-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3" /> DM
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewProfile(f.userId)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded cursor-pointer"
                      >
                        Profile
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await socialApi.removeFriend(f.userId);
                          loadFriendsData();
                        }}
                        className="px-2 py-1 bg-slate-900 hover:bg-red-950 text-slate-400 hover:text-red-300 text-xs rounded cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Recently Played & Blocked */}
            {recent.length > 0 && (
              <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase">Recently Played With</h3>
                <div className="flex flex-wrap gap-2">
                  {recent.map((r) => (
                    <div key={r.userId} className="flex items-center gap-2 bg-[#0b0e14] border border-slate-800 rounded px-2.5 py-1.5 text-xs">
                      <span className="text-white font-medium">{r.username}</span>
                      <button
                        type="button"
                        onClick={() => handleSendFriendRequest(r.userId)}
                        className="text-amber-400 hover:underline cursor-pointer"
                      >
                        + Friend
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {blocked.length > 0 && (
              <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-400 uppercase">Blocked Players</h3>
                <div className="flex flex-wrap gap-2">
                  {blocked.map((b) => (
                    <div key={b.userId} className="flex items-center gap-2 bg-[#0b0e14] border border-slate-800 rounded px-2.5 py-1.5 text-xs">
                      <span className="text-slate-300">{b.username}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await socialApi.unblockPlayer(b.userId);
                          loadFriendsData();
                        }}
                        className="text-sky-400 hover:underline cursor-pointer"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Direct Message Drawer + Live Online Directory */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-amber-400 uppercase">
                  {dmTarget ? `Private Chat · ${dmTarget.username}` : 'Private Messages'}
                </h3>
                {dmTarget && (
                  <button
                    type="button"
                    onClick={() => setDmTarget(null)}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Close Thread
                  </button>
                )}
              </div>
              {dmTarget ? (
                <>
                  <div className="h-44 overflow-y-auto bg-[#0b0e14] border border-slate-800 rounded p-2.5 space-y-1.5 text-xs">
                    {dmMessages.length === 0 ? (
                      <div className="text-slate-500 italic">Say hello to {dmTarget.username}.</div>
                    ) : (
                      dmMessages.map((m) => (
                        <div key={m.id}>
                          <span className="font-semibold text-amber-400">{m.senderName}: </span>
                          <span className="text-slate-200">{m.body}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendDm} className="flex gap-2">
                    <input
                      type="text"
                      value={dmDraft}
                      onChange={(e) => setDmDraft(e.target.value)}
                      placeholder="Send private message..."
                      className="flex-1 px-3 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                    >
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <p className="text-xs text-slate-500">Click DM next to any friend to open a private conversation.</p>
              )}
            </div>

            <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2.5">
              <h3 className="text-xs font-bold text-slate-300 uppercase">
                Live Online Operatives ({dashboard.players.length})
              </h3>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {dashboard.players.length === 0 ? (
                  <p className="text-xs text-slate-500">No signed-in operatives online right now.</p>
                ) : (
                  dashboard.players.map((p) => (
                    <div
                      key={p.userId}
                      className="flex items-center justify-between gap-2 bg-[#0b0e14] border border-slate-800 rounded px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {p.clanTag ? `[${p.clanTag}] ` : ''}
                          {p.username}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.status === 'in_match' ? `In Match (${p.mode})` : p.status === 'searching' ? 'Searching' : 'Available'}
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        {p.partyPublic && p.roomCode && p.status === 'online' && (
                          <button
                            type="button"
                            onClick={() => onJoinRoom(p.roomCode!)}
                            className="px-2 py-0.5 bg-emerald-600 text-white rounded cursor-pointer"
                          >
                            Join
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewProfile(p.userId)}
                          className="px-2 py-0.5 bg-slate-800 text-slate-200 rounded cursor-pointer"
                        >
                          View
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface ClanPanelProps {
  user: AuthenticatedUser | null;
  onUserUpdated: (user: AuthenticatedUser) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export const ClanPanel: React.FC<ClanPanelProps> = ({
  user,
  onUserUpdated,
  onRequireAuth,
  onNotify,
}) => {
  const [clan, setClan] = useState<ClanInfo | null>(null);
  const [clansList, setClansList] = useState<ClanSummary[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [motto, setMotto] = useState('Honor among thieves.');
  const [emblemId, setEmblemId] = useState('crown');

  const refreshClan = useCallback(async () => {
    try {
      const listRes = await socialApi.listClans(searchQ);
      setClansList(listRes.clans);
      if (user?.clanId) {
        const cRes = await socialApi.getClan(user.clanId);
        setClan(cRes.clan);
      } else {
        setClan(null);
      }
    } catch {
      // ignore
    }
  }, [searchQ, user?.clanId]);

  useEffect(() => {
    refreshClan();
  }, [refreshClan]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const res = await socialApi.createClan({ name, tag, emblemId, motto });
      setClan(res.clan);
      onUserUpdated(res.user);
      onNotify(`Mafia Family [${res.clan.tag}] founded!`);
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  if (user && clan) {
    const emblem = CLAN_EMBLEMS.find((e) => e.id === clan.emblemId) || CLAN_EMBLEMS[0];
    const myMember = clan.members.find((m) => m.userId === user.userId);
    const isLeader = myMember?.role === 'leader';
    const isOfficer = myMember?.role === 'officer';

    return (
      <div className="space-y-4">
        <div className="bg-[#0e131e] border border-amber-500/40 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-lg bg-[#0b0e14] border-2 flex items-center justify-center text-3xl"
              style={{ borderColor: emblem.color, color: emblem.color }}
            >
              {emblem.symbol}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-amber-500/20 border border-amber-500/50 rounded text-xs font-mono-num font-bold text-amber-300">
                  [{clan.tag}]
                </span>
                <h2 className="font-display text-2xl font-bold text-white">{clan.name}</h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Level {clan.level} · {clan.xp} Family XP · {clan.wins} Wins · “{clan.motto}”
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              const res = await socialApi.leaveClan();
              onUserUpdated(res.user);
              setClan(null);
            }}
            className="px-3.5 py-2 bg-red-950 hover:bg-red-900 border border-red-700/60 text-red-200 text-xs font-semibold rounded cursor-pointer"
          >
            Leave Family
          </button>
        </div>

        <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2">
          <div className="flex justify-between text-xs">
            <span className="font-semibold text-slate-300">Weekly Syndicate Contract Progress</span>
            <span className="font-mono-num text-emerald-400">
              {clan.weeklyProgress} / {clan.weeklyTarget}
            </span>
          </div>
          <div className="h-2 bg-[#0b0e14] rounded overflow-hidden">
            <div
              className="h-full bg-emerald-500"
              style={{ width: `${Math.min(100, (clan.weeklyProgress / Math.max(1, clan.weeklyTarget)) * 100)}%` }}
            />
          </div>
        </div>

        <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <h3 className="text-xs font-bold text-slate-300 uppercase">
            Family Roster ({clan.members.length})
          </h3>
          {clan.members.map((m) => (
            <div
              key={m.userId}
              className="flex items-center justify-between gap-2 bg-[#0b0e14] border border-slate-800 rounded p-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    m.onlineStatus === 'online'
                      ? 'bg-emerald-400'
                      : m.onlineStatus === 'in_match'
                        ? 'bg-amber-400'
                        : 'bg-slate-600'
                  }`}
                />
                <span className="font-semibold text-white">{m.username}</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 uppercase text-[10px]">
                  {m.role}
                </span>
              </div>
              {m.userId !== user.userId && m.role !== 'leader' && (isLeader || isOfficer) && (
                <div className="flex gap-1.5">
                  {isLeader && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await socialApi.setClanRole(
                          m.userId,
                          m.role === 'officer' ? 'member' : 'officer'
                        );
                        setClan(res.clan);
                      }}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded cursor-pointer"
                    >
                      {m.role === 'officer' ? 'Demote' : 'Promote Officer'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await socialApi.kickClanMember(m.userId);
                      setClan(res.clan);
                    }}
                    className="px-2 py-1 bg-red-950 hover:bg-red-900 text-red-200 rounded cursor-pointer"
                  >
                    Kick
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3">
        <h3 className="font-display text-xl font-bold text-amber-400 flex items-center gap-2">
          <Shield className="w-5 h-5" /> Found a Mafia Family
        </h3>
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-300 mb-1">Family Name (3–24 chars)</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Black Rose Syndicate"
              className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-slate-300 mb-1">Tag (2–5 chars)</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={5}
                value={tag}
                onChange={(e) => setTag(e.target.value.toUpperCase())}
                placeholder="ROSE"
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded font-mono-num uppercase text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Emblem</label>
              <select
                value={emblemId}
                onChange={(e) => setEmblemId(e.target.value)}
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
              >
                {CLAN_EMBLEMS.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.symbol} {em.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Motto</label>
            <input
              type="text"
              maxLength={90}
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded cursor-pointer"
          >
            {user ? 'Create Family' : 'Sign In to Create Family'}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-sky-400" /> Active Families
          </h3>
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Filter name or tag..."
            className="px-3 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-xs text-white"
          />
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {clansList.length === 0 ? (
            <p className="text-xs text-slate-500">No Mafia Families founded yet. Be the first Don.</p>
          ) : (
            clansList.map((c) => {
              const em = CLAN_EMBLEMS.find((e) => e.id === c.emblemId) || CLAN_EMBLEMS[0];
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 bg-[#0b0e14] border border-slate-800 rounded p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl" style={{ color: em.color }}>
                      {em.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        [{c.tag}] {c.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Lv.{c.level} · {c.memberCount} Members · {c.wins} Wins · {c.motto}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!user) {
                        onRequireAuth();
                        return;
                      }
                      const res = await socialApi.joinClan(c.id);
                      setClan(res.clan);
                      onUserUpdated(res.user);
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer shrink-0"
                  >
                    Join
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface LeaderboardPanelProps {
  onViewProfile: (userId: string) => void;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({ onViewProfile }) => {
  const [metric, setMetric] = useState<string>('rank');
  const [scope, setScope] = useState<'global' | 'friends' | 'clan'>('global');
  const [timeframe, setTimeframe] = useState<'all' | 'seasonal' | 'weekly' | 'daily'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [clans, setClans] = useState<
    Array<{ rank: number; id: string; name: string; tag: string; emblemId: string; level: number; xp: number; wins: number }>
  >([]);

  useEffect(() => {
    socialApi
      .getLeaderboards({ metric, scope, timeframe })
      .then((res) => {
        setEntries(res.entries);
        setClans(res.clans);
      })
      .catch(() => {});
  }, [metric, scope, timeframe]);

  const metrics = [
    ['rank', 'Competitive Rank'],
    ['wins', 'Total Victories'],
    ['wave', 'Highest Wave'],
    ['kills', 'Eliminations'],
    ['boss', 'Fastest Boss'],
    ['heat', 'Highest Heat'],
    ['heists', 'Heists Completed'],
    ['clans', 'Mafia Families'],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0e131e] border border-slate-800 rounded-lg p-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {metrics.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMetric(id)}
              className={`px-2.5 py-1.5 rounded font-semibold cursor-pointer ${
                metric === id ? 'bg-amber-500 text-slate-950' : 'bg-[#0b0e14] text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as 'global' | 'friends' | 'clan')}
            className="px-2.5 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-white"
          >
            <option value="global">Global</option>
            <option value="friends">Friends Only</option>
            <option value="clan">Family Only</option>
          </select>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as 'all' | 'seasonal' | 'weekly' | 'daily')}
            className="px-2.5 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-white"
          >
            <option value="all">All-Time</option>
            <option value="seasonal">Seasonal</option>
            <option value="weekly">Weekly</option>
            <option value="daily">Daily</option>
          </select>
        </div>
      </div>

      {metric === 'clans' ? (
        <div className="bg-[#0e131e] border border-slate-800 rounded-lg overflow-hidden">
          {clans.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No Mafia Families ranked yet.</p>
          ) : (
            clans.map((c) => {
              const em = CLAN_EMBLEMS.find((e) => e.id === c.emblemId) || CLAN_EMBLEMS[0];
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80 last:border-0 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-amber-400 font-bold w-6">#{c.rank}</span>
                    <span style={{ color: em.color }}>{em.symbol}</span>
                    <span className="font-semibold text-white">
                      [{c.tag}] {c.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-xs text-slate-300">
                    Lv.{c.level} · {c.xp} XP · {c.wins} Wins
                  </span>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="bg-[#0e131e] border border-slate-800 rounded-lg overflow-hidden">
          {entries.length === 0 ? (
            <div className="p-6 text-center space-y-1">
              <Trophy className="w-7 h-7 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                No recorded player standings for this filter yet. Finish a match while signed in to post your score.
              </p>
            </div>
          ) : (
            entries.map((row) => (
              <button
                key={row.userId}
                type="button"
                onClick={() => onViewProfile(row.userId)}
                className="w-full text-left flex items-center justify-between px-4 py-3 border-b border-slate-800/80 last:border-0 hover:bg-slate-800/40 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono-num font-bold text-amber-400 w-7">#{row.rank}</span>
                  <img
                    src={CHARACTER_PORTRAITS[(row.avatarId as CharacterId) || 'rook']}
                    alt={row.username}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded object-cover"
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {row.clanTag ? `[${row.clanTag}] ` : ''}
                      {row.username}
                    </div>
                    <div className="text-[11px] text-slate-400">{row.secondaryLabel}</div>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-bold text-emerald-400">
                  {row.score}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
