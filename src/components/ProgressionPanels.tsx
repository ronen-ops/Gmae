import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Gift, History, Palette, ShieldAlert, Sparkles, UserPlus } from 'lucide-react';
import { socialApi } from '../client/api';
import { CHARACTER_PORTRAITS } from '../client/portraits';
import {
  CHARACTERS,
  COSMETICS_CATALOG,
  GAME_MODES_CATALOG,
  getActiveLiveEvent,
  getRankForPoints,
  SEASON_TRACK,
  WEAPONS,
} from '../shared/content';
import {
  AuthenticatedUser,
  CharacterId,
  CosmeticLoadout,
  DistrictId,
  GameMode,
  LiveEventId,
  MatchHistoryRecord,
  ProfileVisibility,
  WeaponId,
} from '../shared/types';

function formatCountdown(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface EventsPanelProps {
  onPlayEvent: (mode: GameMode, district: DistrictId, eventId: LiveEventId) => void;
}

export const EventsPanel: React.FC<EventsPanelProps> = ({ onPlayEvent }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { active, remainingSeconds, upcoming } = getActiveLiveEvent(nowMs);

  return (
    <div className="space-y-5">
      <div
        className="bg-[#0e131e] border rounded-lg p-6 space-y-4"
        style={{ borderColor: `${active.accentColor}88` }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: active.accentColor }}>
              <Sparkles className="w-4 h-4" /> LIVE ROTATING EVENT · ACTIVE NOW
            </div>
            <h2 className="font-display text-3xl font-bold text-white">{active.name}</h2>
            <p className="text-sm text-slate-300">{active.tagline}</p>
          </div>
          <div className="bg-[#0b0e14] border border-slate-700 rounded-lg px-4 py-2.5 text-right">
            <div className="text-[10px] text-slate-400 uppercase flex items-center justify-end gap-1">
              <Clock className="w-3 h-3" /> Rotates In
            </div>
            <div className="font-mono-num text-2xl font-bold text-amber-400">
              {formatCountdown(remainingSeconds)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
            <div className="text-slate-400">Special Rules</div>
            <div className="text-slate-200 mt-1">{active.rulesDesc}</div>
          </div>
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
            <div className="text-slate-400">Featured Contract</div>
            <div className="text-white font-semibold mt-1">
              {GAME_MODES_CATALOG[active.recommendedMode].name} · {active.district.toUpperCase()}
            </div>
          </div>
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
            <div className="text-slate-400">Event Reward</div>
            <div className="text-emerald-400 font-semibold mt-1">{active.rewardLabel}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onPlayEvent(active.recommendedMode, active.district, active.id)}
          className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-bold rounded cursor-pointer"
        >
          Deploy Into {active.name}
        </button>
      </div>

      <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3">
        <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Calendar className="w-4 h-4 text-amber-400" /> Upcoming Event Calendar (2-Hour UTC Blocks)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {upcoming.map(({ event, startsInSeconds }) => (
            <div key={event.id} className="bg-[#0b0e14] border border-slate-800 rounded p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold" style={{ color: event.accentColor }}>
                  {event.name}
                </span>
                <span className="font-mono-num text-slate-400">in {formatCountdown(startsInSeconds)}</span>
              </div>
              <p className="text-[11px] text-slate-400">{event.rulesDesc}</p>
              <div className="text-[11px] text-emerald-400">{event.rewardLabel}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface MissionsPanelProps {
  user: AuthenticatedUser | null;
  onUserUpdated: (user: AuthenticatedUser) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export const MissionsPanel: React.FC<MissionsPanelProps> = ({
  user,
  onUserUpdated,
  onRequireAuth,
  onNotify,
}) => {
  if (!user) {
    return (
      <div className="bg-[#0e131e] border border-amber-500/40 rounded-lg p-6 text-center space-y-3">
        <Gift className="w-10 h-10 text-amber-400 mx-auto" />
        <h3 className="font-display text-2xl font-bold text-white">Daily Missions &amp; Free Season Track</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Sign in or create an account to track Daily, Weekly &amp; Seasonal missions, build a 7-day login streak, and unlock all 10 Free Season Track cosmetic rewards.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
        >
          Sign In to Track Missions
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Daily Login Streak */}
      <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-amber-400 uppercase">Daily Login Streak</div>
          <div className="text-sm text-white font-semibold mt-0.5">
            Day {user.loginStreak || 1} of 7 · Bonus +{30 + Math.min(7, (user.loginStreak || 0) + 1) * 10} Rep &amp; +50 Season XP
          </div>
        </div>
        <button
          type="button"
          disabled={user.dailyLoginClaimedToday}
          onClick={async () => {
            try {
              const res = await socialApi.claimDailyLogin();
              onUserUpdated(res.user);
              onNotify(`Claimed +${res.repBonus} Reputation!`);
            } catch (err) {
              onNotify((err as Error).message);
            }
          }}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded cursor-pointer"
        >
          {user.dailyLoginClaimedToday ? 'Claimed Today ✓' : 'Claim Daily Reward'}
        </button>
      </div>

      {/* Missions List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {user.missions.map((m) => {
          const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
          const ready = m.progress >= m.target && !m.claimed;
          return (
            <div key={m.id} className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-800 text-amber-300">
                  {m.scope}
                </span>
                <span className="font-mono-num text-xs text-emerald-400">
                  +{m.rewardRep} Rep · +{m.rewardSeasonXp} SXP
                </span>
              </div>
              <div className="text-sm font-bold text-white">{m.title}</div>
              <p className="text-xs text-slate-400">{m.description}</p>
              <div className="flex items-center justify-between text-xs font-mono-num">
                <span className="text-slate-300">
                  {m.progress} / {m.target}
                </span>
                {m.claimed ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Claimed
                  </span>
                ) : ready ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await socialApi.claimMission(m.id);
                      onUserUpdated(res.user);
                      onNotify(`Claimed mission "${m.title}"!`);
                    }}
                    className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded cursor-pointer"
                  >
                    Claim
                  </button>
                ) : (
                  <span className="text-slate-500">{pct}%</span>
                )}
              </div>
              <div className="h-1.5 bg-[#0b0e14] rounded overflow-hidden">
                <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Free 10-Tier Season Reward Track */}
      <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-xl font-bold text-amber-400">
            SEASON 1 SYNDICATE TRACK (FREE)
          </h3>
          <span className="font-mono-num text-sm text-white font-bold">
            {user.seasonXp} Season XP
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {SEASON_TRACK.map((t) => {
            const unlocked = user.seasonXp >= t.requiredXp;
            const claimed = user.seasonClaimed.includes(t.tier);
            return (
              <div
                key={t.tier}
                className={`p-3 rounded border text-xs space-y-2 ${
                  claimed
                    ? 'bg-emerald-950/30 border-emerald-600/50'
                    : unlocked
                      ? 'bg-[#151e30] border-amber-500'
                      : 'bg-[#0b0e14] border-slate-800 opacity-75'
                }`}
              >
                <div className="flex justify-between font-mono-num font-bold">
                  <span className="text-amber-400">TIER {t.tier}</span>
                  <span className="text-slate-400">{t.requiredXp} XP</span>
                </div>
                <div className="text-white font-medium min-h-[2.2rem]">{t.rewardName}</div>
                {claimed ? (
                  <div className="text-emerald-400 font-semibold">Claimed ✓</div>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await socialApi.claimSeasonTier(t.tier);
                      onUserUpdated(res.user);
                      onNotify(`Claimed Season Tier ${t.tier}!`);
                    }}
                    className="w-full py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded cursor-pointer"
                  >
                    Claim Reward
                  </button>
                ) : (
                  <div className="text-slate-500">Locked</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface CosmeticsPanelProps {
  user: AuthenticatedUser | null;
  onUserUpdated: (user: AuthenticatedUser) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export const CosmeticsPanel: React.FC<CosmeticsPanelProps> = ({
  user,
  onUserUpdated,
  onRequireAuth,
  onNotify,
}) => {
  const [slot, setSlot] = useState<keyof CosmeticLoadout>('outfitId');
  const slots: Array<{ id: keyof CosmeticLoadout; label: string }> = [
    { id: 'outfitId', label: 'Outfits' },
    { id: 'weaponSkinId', label: 'Weapon Skins' },
    { id: 'bannerId', label: 'Banners' },
    { id: 'titleId', label: 'Titles' },
    { id: 'elimEffectId', label: 'Elim Effects' },
    { id: 'victoryAnimId', label: 'Victory Anims' },
    { id: 'emoteId', label: 'Emotes' },
  ];

  const items = COSMETICS_CATALOG.filter((c) => c.slot === slot);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0e131e] border border-slate-800 rounded-lg p-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {slots.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlot(s.id)}
              className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                slot === s.id ? 'bg-amber-500 text-slate-950' : 'bg-[#0b0e14] text-slate-300 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-300">
          Cosmetics Only · Zero Stat Advantage ·{' '}
          <span className="font-mono-num text-amber-400 font-bold">{user?.reputation ?? 0} REP</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => {
          const unlocked = user
            ? user.unlockedCosmetics.includes(item.id) || item.costRep === 0
            : item.costRep === 0;
          const equipped = user?.cosmetics[item.slot] === item.id;
          return (
            <div
              key={item.id}
              className={`p-4 rounded-lg border space-y-2.5 ${
                equipped
                  ? 'bg-[#162033] border-amber-500'
                  : 'bg-[#0e131e] border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-display text-lg font-bold text-white">
                    {item.badgeText ? `${item.badgeText} ` : ''}
                    {item.name}
                  </span>
                </div>
                {item.seasonTier && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                    Season T{item.seasonTier}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">{item.description}</p>
              <div>
                {!user ? (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs rounded cursor-pointer"
                  >
                    Sign In to Equip
                  </button>
                ) : equipped ? (
                  <span className="inline-block px-3 py-1 bg-emerald-600 text-white text-xs font-semibold rounded">
                    Equipped ✓
                  </span>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await socialApi.equipCosmetic(item.id);
                      onUserUpdated(res.user);
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                  >
                    Equip
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={user.reputation < item.costRep}
                    onClick={async () => {
                      try {
                        const res = await socialApi.unlockCosmetic(item.id);
                        onUserUpdated(res.user);
                        onNotify(`Unlocked ${item.name}!`);
                      } catch (err) {
                        onNotify((err as Error).message);
                      }
                    }}
                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-xs rounded cursor-pointer"
                  >
                    Unlock ({item.costRep} REP)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface ProfileHistoryPanelProps {
  user: AuthenticatedUser | null;
  onUserUpdated: (user: AuthenticatedUser) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

export const ProfileHistoryPanel: React.FC<ProfileHistoryPanelProps> = ({
  user,
  onUserUpdated,
  onRequireAuth,
  onNotify,
}) => {
  const [username, setUsername] = useState(user?.username || '');
  const [avatarId, setAvatarId] = useState<CharacterId>((user?.avatarId as CharacterId) || 'rook');
  const [bio, setBio] = useState(user?.bio || '');
  const [visibility, setVisibility] = useState<ProfileVisibility>(user?.visibility || 'public');
  const [appearOffline, setAppearOffline] = useState(Boolean(user?.appearOffline));
  const [allowDms, setAllowDms] = useState<'all' | 'friends' | 'none'>(user?.allowDms || 'all');
  const [allowInvites, setAllowInvites] = useState<'all' | 'friends' | 'none'>(user?.allowInvites || 'all');
  const [history, setHistory] = useState<MatchHistoryRecord[]>([]);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username);
    setAvatarId((user.avatarId as CharacterId) || 'rook');
    setBio(user.bio);
    setVisibility(user.visibility);
    setAppearOffline(user.appearOffline);
    setAllowDms(user.allowDms);
    setAllowInvites(user.allowInvites);
    socialApi
      .getMatchHistory()
      .then((res) => setHistory(res.matches))
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="bg-[#0e131e] border border-amber-500/40 rounded-lg p-6 text-center space-y-3">
        <Palette className="w-10 h-10 text-amber-400 mx-auto" />
        <h3 className="font-display text-2xl font-bold text-white">Create Your Operative Profile</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Sign in to customize your callsign, portrait, privacy controls, view full match history with per-weapon damage breakdowns, and sync progression across devices.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  const rank = getRankForPoints(user.rankPoints);
  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await socialApi.updateProfile({
        username,
        avatarId,
        bio,
        visibility,
        appearOffline,
        allowDms,
        allowInvites,
      });
      onUserUpdated(res.user);
      onNotify('Profile & privacy settings saved.');
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Profile Editor */}
        <form
          onSubmit={saveProfile}
          className="lg:col-span-6 bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3 text-xs"
        >
          <h3 className="font-display text-xl font-bold text-amber-400">Customize Profile &amp; Privacy</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                minLength={3}
                maxLength={18}
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Profile Picture</label>
              <select
                value={avatarId}
                onChange={(e) => setAvatarId(e.target.value as CharacterId)}
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
              >
                {(Object.keys(CHARACTERS) as CharacterId[]).map((cid) => (
                  <option key={cid} value={cid}>
                    {CHARACTERS[cid].name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Bio</label>
            <input
              type="text"
              maxLength={140}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Your calling card..."
              className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-slate-400 mb-1">Profile Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as ProfileVisibility)}
                className="w-full px-2 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-white"
              >
                <option value="public">Public</option>
                <option value="friends">Friends Only</option>
                <option value="private">Private</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Allow DMs</label>
              <select
                value={allowDms}
                onChange={(e) => setAllowDms(e.target.value as 'all' | 'friends' | 'none')}
                className="w-full px-2 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-white"
              >
                <option value="all">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="none">Disabled</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Allow Invites</label>
              <select
                value={allowInvites}
                onChange={(e) => setAllowInvites(e.target.value as 'all' | 'friends' | 'none')}
                className="w-full px-2 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-white"
              >
                <option value="all">Everyone</option>
                <option value="friends">Friends Only</option>
                <option value="none">Disabled</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={appearOffline}
              onChange={(e) => setAppearOffline(e.target.checked)}
            />
            <span>Appear Offline to other players</span>
          </label>

          <button
            type="submit"
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded cursor-pointer"
          >
            Save Profile Settings
          </button>
        </form>

        {/* Mastery & Rank Summary */}
        <div className="lg:col-span-6 bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src={CHARACTER_PORTRAITS[avatarId]}
                alt={user.username}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded object-cover border border-amber-500/50"
              />
              <div>
                <div className="font-display text-xl font-bold text-white">{user.username}</div>
                <div className="text-xs text-slate-400">
                  Account Lv.{user.accountLevel} ({user.accountXp} XP) · {rank.name} ({user.rankPoints} RP)
                </div>
              </div>
            </div>
            <span className="font-mono-num text-sm font-bold text-amber-400">{user.reputation} REP</span>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-400 uppercase mb-1.5">Operative Mastery XP</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {(Object.keys(CHARACTERS) as CharacterId[]).map((cid) => (
                <div key={cid} className="bg-[#0b0e14] border border-slate-800 rounded p-2 flex justify-between">
                  <span className="text-slate-200">{CHARACTERS[cid].name}</span>
                  <span className="font-mono-num text-sky-400">{user.characterXp[cid] || 0}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-400 uppercase mb-1.5">Top Weapon Mastery</div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {Object.entries(user.weaponXp).length === 0 ? (
                <span className="text-slate-500">Play matches to build weapon mastery XP.</span>
              ) : (
                Object.entries(user.weaponXp)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 6)
                  .map(([wid, xp]) => (
                    <span key={wid} className="px-2 py-1 bg-[#0b0e14] border border-slate-800 rounded text-slate-200">
                      {WEAPONS[wid as WeaponId]?.name || wid}: <span className="text-amber-400 font-mono-num">{xp} XP</span>
                    </span>
                  ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Match History */}
      <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3">
        <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <History className="w-5 h-5 text-amber-400" /> Match History &amp; Performance Breakdown
        </h3>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500">No recorded matches yet.</p>
        ) : (
          <div className="space-y-3">
            {history.map((m) => (
              <div key={m.id} className="bg-[#0b0e14] border border-slate-800 rounded-md p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-white">
                    {GAME_MODES_CATALOG[m.mode]?.name || m.mode} · {m.district.toUpperCase()} · {m.region}
                  </div>
                  <div className="font-mono-num text-slate-400">
                    {m.durationSec}s · Wave {m.wavesCleared} · Winner: <span className="text-emerald-400">{m.winnerTeam}</span>
                  </div>
                </div>
                <div className="space-y-1">
                  {m.players.map((p, idx) => (
                    <div
                      key={`${m.id}_${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#111622] px-2.5 py-1.5 rounded"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{p.displayName}</span>
                        <span className="text-slate-400">({CHARACTERS[p.characterId]?.name || p.characterId})</span>
                        {p.rankDelta !== 0 && (
                          <span className={p.rankDelta > 0 ? 'text-emerald-400 font-mono-num' : 'text-red-400 font-mono-num'}>
                            {p.rankDelta > 0 ? `+${p.rankDelta}` : p.rankDelta} RP
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono-num text-slate-300">
                        <span>{p.kills}K / {p.deaths}D</span>
                        <span>{p.damageDealt} DMG</span>
                        {p.userId && p.userId !== user.userId && !p.isBot && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await socialApi.sendFriendRequest(p.userId!);
                                onNotify(`Friend request sent to ${p.displayName}.`);
                              }}
                              className="text-amber-400 hover:underline cursor-pointer flex items-center gap-0.5"
                            >
                              <UserPlus className="w-3 h-3" /> Add
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await socialApi.reportPlayer({
                                  reportedUserId: p.userId!,
                                  reason: 'Post-match report',
                                  matchId: m.id,
                                });
                                onNotify(`Report submitted for ${p.displayName}.`);
                              }}
                              className="text-red-400 hover:underline cursor-pointer flex items-center gap-0.5"
                            >
                              <ShieldAlert className="w-3 h-3" /> Report
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
