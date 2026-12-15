import React, { useState } from 'react';
import {
  Award,
  Calendar,
  Copy,
  Crosshair,
  Crown,
  Eye,
  Gamepad2,
  Gift,
  Palette,
  Play,
  Radio,
  Search,
  Settings,
  Shield,
  Swords,
  Trophy,
  User,
  Users,
  Wifi,
} from 'lucide-react';
import { socialApi } from '../client/api';
import { CHARACTER_PORTRAITS } from '../client/portraits';
import {
  ALL_PASSIVE_IDS,
  BASE_WEAPON_IDS,
  CHARACTERS,
  DEFAULT_CUSTOM_RULES,
  DISTRICTS,
  EVOLUTION_RECIPES,
  GAME_MODES_CATALOG,
  getActiveLiveEvent,
  getRankForPoints,
  LIVE_EVENTS_CATALOG,
  PASSIVES,
  SERVER_REGIONS,
  WEAPONS,
} from '../shared/content';
import { isPvPMode, isTeamPvPMode } from '../shared/modes';
import {
  AuthenticatedUser,
  CharacterId,
  ChatMessageEntry,
  CustomGameRules,
  DirectMessageEntry,
  DistrictId,
  GameMode,
  KeyBindings,
  LiveEventId,
  LobbyState,
  MatchmakingStatus,
  MetaProgress,
  OnlineDashboardSnapshot,
  PartyInviteNotification,
  PublicRoomSummary,
  ServerRegion,
  UserSettings,
} from '../shared/types';
import { ChatAndVoiceDock } from './ChatAndVoiceDock';
import { EventsPanel, MissionsPanel, CosmeticsPanel, ProfileHistoryPanel } from './ProgressionPanels';
import { ClanPanel, FriendsPanel, LeaderboardPanel } from './SocialPanels';

export type HubTab =
  | 'play'
  | 'modes'
  | 'characters'
  | 'weapons'
  | 'friends'
  | 'family'
  | 'leaderboards'
  | 'events'
  | 'missions'
  | 'cosmetics'
  | 'profile'
  | 'settings';

interface MultiplayerHubProps {
  activeTab: HubTab;
  onChangeTab: (tab: HubTab) => void;
  user: AuthenticatedUser | null;
  meta: MetaProgress;
  settings: UserSettings;
  selectedChar: CharacterId;
  selectedDistrict: DistrictId;
  selectedMode: GameMode;
  selectedRegion: ServerRegion;
  selectedEventId: LiveEventId | null;
  customRules: CustomGameRules;
  playerName: string;
  wsConnected: boolean;
  latencyMs: number | null;
  dashboard: OnlineDashboardSnapshot;
  publicRooms: PublicRoomSummary[];
  lobby: LobbyState | null;
  localPlayerId: string;
  matchmaking: MatchmakingStatus | null;
  chatMessages: ChatMessageEntry[];
  mutedSenderIds: string[];
  voiceActive: boolean;
  voiceMuted: boolean;
  pendingInvites: PartyInviteNotification[];
  friendsRefreshSignal: number;
  incomingDms: DirectMessageEntry[];
  errorMsg: string | null;
  onSelectChar: (id: CharacterId) => void;
  onUnlockChar: (id: CharacterId) => void;
  onSelectDistrict: (d: DistrictId) => void;
  onSelectMode: (m: GameMode) => void;
  onSelectRegion: (r: ServerRegion) => void;
  onSelectEventId: (eid: LiveEventId | null) => void;
  onChangeCustomRules: (rules: CustomGameRules) => void;
  onChangeName: (name: string) => void;
  onUpdateSettings: (next: UserSettings) => void;
  onUserUpdated: (user: AuthenticatedUser) => void;
  onLogout: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onStartSolo: (modeOverride?: GameMode, districtOverride?: DistrictId, eventOverride?: LiveEventId | null) => void;
  onCreateParty: (isPublic: boolean, botBackfill: boolean, isRanked: boolean) => void;
  onJoinParty: (roomCode: string) => void;
  onLeaveParty: () => void;
  onUpdateLobby: (patch: {
    characterId?: CharacterId;
    ready?: boolean;
    district?: DistrictId;
    mode?: GameMode;
    isPublic?: boolean;
    region?: ServerRegion;
    botBackfill?: boolean;
    eventId?: LiveEventId | null;
    customRules?: CustomGameRules;
    team?: string;
  }) => void;
  onKickMember: (playerId: string) => void;
  onStartPartyMatch: () => void;
  onStartMatchmaking: (ranked: boolean, fillBots: boolean) => void;
  onCancelMatchmaking: () => void;
  onSpectateRoom: (roomCode: string) => void;
  onInviteFriend: (userId: string) => void;
  onDismissInvite: (id: string) => void;
  onSendChat: (channel: 'global' | 'party' | 'team' | 'clan', body: string) => void;
  onMuteSender: (senderId: string) => void;
  onReportPlayer: (uid: string, name: string) => void;
  onToggleVoice: () => void;
  onToggleVoiceMute: () => void;
  onViewProfile: (userId: string) => void;
  onNotify: (msg: string) => void;
  onClearError: () => void;
}

const NAV_TABS: Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'play', label: 'Play', icon: Play },
  { id: 'modes', label: 'Game Modes', icon: Gamepad2 },
  { id: 'characters', label: 'Characters', icon: Users },
  { id: 'weapons', label: 'Weapons', icon: Swords },
  { id: 'friends', label: 'Friends', icon: Search },
  { id: 'family', label: 'Mafia Family', icon: Shield },
  { id: 'leaderboards', label: 'Leaderboards', icon: Trophy },
  { id: 'events', label: 'Events', icon: Calendar },
  { id: 'missions', label: 'Missions', icon: Gift },
  { id: 'cosmetics', label: 'Cosmetics', icon: Palette },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const MultiplayerHub: React.FC<MultiplayerHubProps> = (props) => {
  const {
    activeTab,
    onChangeTab,
    user,
    meta,
    settings,
    selectedChar,
    selectedDistrict,
    selectedMode,
    selectedRegion,
    selectedEventId,
    customRules,
    playerName,
    wsConnected,
    latencyMs,
    dashboard,
    publicRooms,
    lobby,
    localPlayerId,
    matchmaking,
    chatMessages,
    mutedSenderIds,
    voiceActive,
    voiceMuted,
    pendingInvites,
    friendsRefreshSignal,
    incomingDms,
    errorMsg,
  } = props;

  const [joinCode, setJoinCode] = useState('');
  const [spectateCode, setSpectateCode] = useState('');
  const [armorySub, setArmorySub] = useState<'weapons' | 'evolutions' | 'passives'>('weapons');
  const [fillBotsOnQueue, setFillBotsOnQueue] = useState(true);
  const [partyPublicOnCreate, setPartyPublicOnCreate] = useState(true);
  const [rebindingKey, setRebindingKey] = useState<keyof KeyBindings | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const unlockedChars = user ? user.unlockedCharacters : meta.unlockedCharacters;
  const activeRep = user ? user.reputation : meta.reputation;
  const charDef = CHARACTERS[selectedChar];
  const activeLiveEvent = getActiveLiveEvent().active;
  const rankDef = user ? getRankForPoints(user.rankPoints) : null;
  const localLobbyMember = lobby?.members.find((m) => m.playerId === localPlayerId);
  const isLobbyHost = Boolean(localLobbyMember?.isHost);

  const connLabel = !wsConnected
    ? 'Offline'
    : latencyMs === null
      ? 'Connected'
      : latencyMs < 80
        ? `Good (${latencyMs}ms)`
        : latencyMs < 150
          ? `Fair (${latencyMs}ms)`
          : `High (${latencyMs}ms)`;

  const handleKeyRebind = (e: React.KeyboardEvent, key: keyof KeyBindings) => {
    e.preventDefault();
    props.onUpdateSettings({
      ...settings,
      keyBindings: { ...settings.keyBindings, [key]: e.code },
    });
    setRebindingKey(null);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col text-slate-100 overflow-hidden">
      {/* Top Bar: Branding, Account Badge, Live Counts, Ping */}
      <header className="bg-[#0b0e14]/95 border-b border-slate-800/90 px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-7 bg-amber-500 rounded-sm" />
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wider text-amber-400 leading-none">
                MAFIA&apos;S SHOT
              </h1>
              <p className="text-[10px] tracking-widest uppercase text-slate-400">
                Build Your Crew · Pull The Heist · Survive The Heat
              </p>
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-3 pl-4 border-l border-slate-800 text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <Radio className={`w-3.5 h-3.5 ${wsConnected ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span className="font-mono-num">{dashboard.totalOnline}</span> Online
            </span>
            <span className="text-slate-600">·</span>
            <span className="flex items-center gap-1 text-slate-400">
              <Wifi className="w-3.5 h-3.5 text-sky-400" /> {connLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Server Region"
            value={selectedRegion}
            onChange={(e) => {
              const r = e.target.value as ServerRegion;
              props.onSelectRegion(r);
              if (lobby && isLobbyHost) props.onUpdateLobby({ region: r });
            }}
            className="px-2.5 py-1.5 bg-[#121826] border border-slate-700 rounded text-xs text-slate-200"
          >
            {SERVER_REGIONS.map((reg) => (
              <option key={reg.id} value={reg.id}>
                {reg.label} ({reg.location})
              </option>
            ))}
          </select>

          <span className="px-2.5 py-1.5 bg-[#121826] border border-slate-800 rounded text-xs font-mono-num text-amber-400 font-bold">
            {activeRep} REP
          </span>

          {user ? (
            <div className="flex items-center gap-2 bg-[#121826] border border-amber-500/40 rounded px-2.5 py-1">
              <img
                src={CHARACTER_PORTRAITS[(user.avatarId as CharacterId) || 'rook']}
                alt={user.username}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded object-cover"
              />
              <div className="text-xs leading-tight">
                <div className="font-bold text-white">
                  {user.clanTag ? `[${user.clanTag}] ` : ''}
                  {user.username}
                </div>
                <div className="text-[10px]" style={{ color: rankDef?.color }}>
                  Lv.{user.accountLevel} · {rankDef?.name} ({user.rankPoints} RP)
                </div>
              </div>
              <button
                type="button"
                onClick={props.onLogout}
                className="ml-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[11px] rounded cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => props.onOpenAuth('login')}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => props.onOpenAuth('register')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold rounded cursor-pointer"
              >
                Register
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 12-Section Primary Navigation Bar */}
      <nav className="bg-[#0d111a]/95 border-b border-slate-800 px-3 md:px-6 py-1.5 flex items-center gap-1 overflow-x-auto shrink-0">
        {NAV_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {/* Incoming Party Invites Notification Banner */}
      {pendingInvites.length > 0 && (
        <div className="bg-amber-950/90 border-b border-amber-500/60 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div>
            <span className="font-bold text-amber-300">PARTY INVITE:</span>{' '}
            <span className="text-white font-semibold">{pendingInvites[0].fromUsername}</span> invited you to{' '}
            <span className="text-amber-300">{GAME_MODES_CATALOG[pendingInvites[0].mode]?.name}</span> (Code{' '}
            <span className="font-mono-num">{pendingInvites[0].roomCode}</span>)
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                props.onJoinParty(pendingInvites[0].roomCode);
                props.onDismissInvite(pendingInvites[0].id);
              }}
              className="px-3 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded cursor-pointer"
            >
              Join Party
            </button>
            <button
              type="button"
              onClick={() => props.onDismissInvite(pendingInvites[0].id)}
              className="px-2.5 py-1 bg-slate-800 text-slate-200 rounded cursor-pointer"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="bg-red-950/95 border-b border-red-500/70 px-4 py-2 flex items-center justify-between text-xs text-red-200 shrink-0"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={props.onClearError} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Scrollable Hub Content */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* ==================== 1. PLAY TAB ==================== */}
          {activeTab === 'play' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left 8 cols: Operative Showcase + Party / Mode / Matchmaking */}
              <div className="lg:col-span-8 space-y-4">
                {lobby ? (
                  /* ACTIVE PARTY ROOM PANEL */
                  <div className="bg-[#0e131e]/95 border border-amber-500/50 rounded-lg p-5 space-y-4 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-amber-400">
                          {lobby.isPublic ? 'Public Party' : 'Private Party'} · {lobby.region.toUpperCase()}
                        </span>
                        <h2 className="font-display text-2xl font-bold text-white">
                          {GAME_MODES_CATALOG[lobby.mode].name} — {DISTRICTS[lobby.district].name}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="px-3 py-1.5 bg-[#0b0e14] border border-slate-700 rounded flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">Code:</span>
                          <span data-testid="room-code-display" className="font-mono-num text-base font-bold text-amber-400">
                            {lobby.roomCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(lobby.roomCode).catch(() => {});
                              setCopiedCode(true);
                              setTimeout(() => setCopiedCode(false), 1500);
                            }}
                            className="text-slate-300 hover:text-white cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {copiedCode && <span className="text-[10px] text-emerald-400">Copied</span>}
                        </div>
                        <button
                          type="button"
                          onClick={props.onLeaveParty}
                          className="px-3 py-2 bg-red-950 hover:bg-red-900 border border-red-700/60 text-red-200 text-xs font-semibold rounded cursor-pointer"
                        >
                          Leave Party
                        </button>
                      </div>
                    </div>

                    {/* Host Party Controls */}
                    {isLobbyHost && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs bg-[#0b0e14] p-3 rounded border border-slate-800">
                        <select
                          value={lobby.mode}
                          onChange={(e) => props.onUpdateLobby({ mode: e.target.value as GameMode })}
                          className="px-2 py-1.5 bg-[#121826] border border-slate-700 rounded text-white"
                        >
                          {(Object.keys(GAME_MODES_CATALOG) as GameMode[]).map((m) => (
                            <option key={m} value={m}>
                              {GAME_MODES_CATALOG[m].name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={lobby.district}
                          onChange={(e) => props.onUpdateLobby({ district: e.target.value as DistrictId })}
                          className="px-2 py-1.5 bg-[#121826] border border-slate-700 rounded text-white"
                        >
                          {(Object.keys(DISTRICTS) as DistrictId[]).map((d) => (
                            <option key={d} value={d}>
                              {DISTRICTS[d].name}
                            </option>
                          ))}
                        </select>
                        <label className="flex items-center gap-2 text-slate-200 cursor-pointer px-2">
                          <input
                            type="checkbox"
                            checked={lobby.isPublic}
                            onChange={(e) => props.onUpdateLobby({ isPublic: e.target.checked })}
                          />
                          Public Room
                        </label>
                        <label className="flex items-center gap-2 text-slate-200 cursor-pointer px-2">
                          <input
                            type="checkbox"
                            checked={lobby.botBackfill}
                            onChange={(e) => props.onUpdateLobby({ botBackfill: e.target.checked })}
                          />
                          Bot Backfill
                        </label>
                      </div>
                    )}

                    {/* Party Roster */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {lobby.members.map((m) => (
                        <div
                          key={m.playerId}
                          className="flex items-center justify-between gap-2 bg-[#0b0e14] border border-slate-800 rounded p-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={CHARACTER_PORTRAITS[m.characterId]}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded object-cover border border-slate-700"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-white truncate flex items-center gap-1">
                                {m.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                {m.clanTag ? `[${m.clanTag}] ` : ''}
                                {m.name} {m.playerId === localPlayerId ? '(You)' : ''}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {CHARACTERS[m.characterId].name}
                                {isTeamPvPMode(lobby.mode) && ` · Team: ${m.team || 'syndicate'}`}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-bold ${m.ready ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {m.ready ? 'READY' : 'WAIT'}
                            </span>
                            {isLobbyHost && !m.isHost && (
                              <button
                                type="button"
                                onClick={() => props.onKickMember(m.playerId)}
                                className="px-2 py-0.5 bg-red-950 text-red-200 text-[10px] rounded cursor-pointer"
                              >
                                Kick
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Party Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => props.onUpdateLobby({ ready: !localLobbyMember?.ready })}
                          className={`px-4 py-2 rounded text-xs font-bold cursor-pointer ${
                            localLobbyMember?.ready
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          }`}
                        >
                          {localLobbyMember?.ready ? 'Ready ✓' : 'Mark Ready'}
                        </button>
                        {isTeamPvPMode(lobby.mode) && (
                          <button
                            type="button"
                            onClick={() =>
                              props.onUpdateLobby({
                                team: localLobbyMember?.team === 'cartel' ? 'syndicate' : 'cartel',
                              })
                            }
                            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs rounded cursor-pointer"
                          >
                            Switch Team ({localLobbyMember?.team === 'cartel' ? 'Cartel' : 'Syndicate'})
                          </button>
                        )}
                      </div>

                      {isLobbyHost ? (
                        <button
                          type="button"
                          data-start="true"
                          onClick={props.onStartPartyMatch}
                          className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-bold rounded cursor-pointer"
                        >
                          Launch Match
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Waiting for party leader to launch...</span>
                      )}
                    </div>
                  </div>
                ) : (
                  /* OPERATIVE SHOWCASE + DEPLOYMENT CONSOLE */
                  <div className="bg-[#0e131e]/95 border border-slate-800 rounded-lg p-5 space-y-4 shadow-xl">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <img
                          src={CHARACTER_PORTRAITS[selectedChar]}
                          alt={charDef.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 rounded-lg object-cover border-2 border-amber-500/60"
                        />
                        <div>
                          <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                            Active Operative
                          </div>
                          <h2 className="font-display text-3xl font-bold text-white leading-tight">
                            {charDef.name}
                          </h2>
                          <p className="text-xs text-slate-300">
                            {charDef.role} · {WEAPONS[charDef.startingWeapon].name}
                          </p>
                          <p className="text-xs text-sky-300 mt-0.5">
                            {charDef.abilityName}: {charDef.abilityDesc}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onChangeTab('characters')}
                        className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded cursor-pointer"
                      >
                        Swap Operative
                      </button>
                    </div>

                    {/* Quick Config Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-800/80 text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold">Game Mode</label>
                        <select
                          value={selectedMode}
                          onChange={(e) => props.onSelectMode(e.target.value as GameMode)}
                          className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
                        >
                          {(Object.keys(GAME_MODES_CATALOG) as GameMode[]).map((m) => (
                            <option key={m} value={m}>
                              {GAME_MODES_CATALOG[m].name} ({GAME_MODES_CATALOG[m].playerRange})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold">City District</label>
                        <select
                          value={selectedDistrict}
                          onChange={(e) => props.onSelectDistrict(e.target.value as DistrictId)}
                          className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white"
                        >
                          {(Object.keys(DISTRICTS) as DistrictId[]).map((d) => (
                            <option key={d} value={d}>
                              {DISTRICTS[d].name} ({DISTRICTS[d].bossName})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold">Callsign</label>
                        <input
                          type="text"
                          maxLength={18}
                          value={user ? user.username : playerName}
                          disabled={Boolean(user)}
                          onChange={(e) => props.onChangeName(e.target.value)}
                          className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-white disabled:opacity-75"
                        />
                      </div>
                    </div>

                    {selectedEventId && (
                      <div className="flex items-center justify-between bg-amber-950/50 border border-amber-500/50 rounded px-3 py-2 text-xs">
                        <span>
                          Live Event Modifier Active:{' '}
                          <strong className="text-amber-300">{LIVE_EVENTS_CATALOG[selectedEventId].name}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => props.onSelectEventId(null)}
                          className="text-slate-300 hover:text-white underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}

                    {/* Custom Game Rules Sandbox Editor */}
                    {selectedMode === 'custom' && (
                      <div className="bg-[#0b0e14] border border-slate-700 rounded-md p-3.5 space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-400 uppercase">Custom Match Rules</span>
                          <button
                            type="button"
                            onClick={() => props.onChangeCustomRules({ ...DEFAULT_CUSTOM_RULES })}
                            className="text-slate-400 hover:text-white underline cursor-pointer"
                          >
                            Reset Defaults
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <label>
                            Difficulty ({customRules.difficultyMult.toFixed(1)}x)
                            <input
                              type="range"
                              min={0.5}
                              max={2.5}
                              step={0.25}
                              value={customRules.difficultyMult}
                              onChange={(e) =>
                                props.onChangeCustomRules({ ...customRules, difficultyMult: Number(e.target.value) })
                              }
                              className="w-full accent-amber-500"
                            />
                          </label>
                          <label>
                            Move Speed ({customRules.moveSpeedMult.toFixed(1)}x)
                            <input
                              type="range"
                              min={0.7}
                              max={2.0}
                              step={0.1}
                              value={customRules.moveSpeedMult}
                              onChange={(e) =>
                                props.onChangeCustomRules({ ...customRules, moveSpeedMult: Number(e.target.value) })
                              }
                              className="w-full accent-amber-500"
                            />
                          </label>
                          <label>
                            Damage ({customRules.damageMult.toFixed(1)}x)
                            <input
                              type="range"
                              min={0.5}
                              max={3.0}
                              step={0.25}
                              value={customRules.damageMult}
                              onChange={(e) =>
                                props.onChangeCustomRules({ ...customRules, damageMult: Number(e.target.value) })
                              }
                              className="w-full accent-amber-500"
                            />
                          </label>
                          <label>
                            Starting Cash (${customRules.startingCash})
                            <input
                              type="number"
                              min={0}
                              max={1000}
                              step={25}
                              value={customRules.startingCash}
                              onChange={(e) =>
                                props.onChangeCustomRules({ ...customRules, startingCash: Number(e.target.value) })
                              }
                              className="w-full mt-1 px-2 py-1 bg-[#121826] border border-slate-700 rounded text-white"
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={customRules.friendlyFire}
                              onChange={(e) =>
                                props.onChangeCustomRules({ ...customRules, friendlyFire: e.target.checked })
                              }
                            />
                            Friendly Fire
                          </label>
                          <select
                            value={customRules.startingWeapon}
                            onChange={(e) =>
                              props.onChangeCustomRules({
                                ...customRules,
                                startingWeapon: e.target.value as CustomGameRules['startingWeapon'],
                              })
                            }
                            className="px-2 py-1 bg-[#121826] border border-slate-700 rounded text-white"
                          >
                            <option value="character_default">Character Default Gun</option>
                            {BASE_WEAPON_IDS.map((wid) => (
                              <option key={wid} value={wid}>
                                Start With: {WEAPONS[wid].name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Matchmaking Status Banner */}
                    {matchmaking?.searching && (
                      <div className="bg-sky-950/70 border border-sky-500/60 rounded p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-bold text-sky-300">
                            SEARCHING {matchmaking.ranked ? 'RANKED' : 'QUICK PLAY'} · {GAME_MODES_CATALOG[matchmaking.mode].name}
                          </div>
                          <div className="text-slate-300">
                            Region: {matchmaking.region} · Players Queued: {matchmaking.queuedCount} · Est. Wait: ~{matchmaking.estimatedWaitSec}s
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={props.onCancelMatchmaking}
                          className="px-3 py-1.5 bg-red-900 hover:bg-red-800 text-white font-semibold rounded cursor-pointer"
                        >
                          Cancel Search
                        </button>
                      </div>
                    )}

                    {/* Primary Deployment CTAs */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        data-start="true"
                        onClick={() => props.onStartSolo()}
                        className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-bold rounded cursor-pointer"
                      >
                        Start Solo / Bot Match
                      </button>

                      <button
                        type="button"
                        onClick={() => props.onStartMatchmaking(false, fillBotsOnQueue)}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-display text-lg font-bold rounded cursor-pointer"
                      >
                        Quick Play
                      </button>

                      {GAME_MODES_CATALOG[selectedMode].supportsRanked && (
                        <button
                          type="button"
                          onClick={() => props.onStartMatchmaking(true, fillBotsOnQueue)}
                          className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-display text-lg font-bold rounded cursor-pointer flex items-center gap-1.5"
                        >
                          <Award className="w-4 h-4" /> Ranked Queue
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => props.onCreateParty(partyPublicOnCreate, fillBotsOnQueue, false)}
                        className="px-4 py-2.5 bg-[#161e2e] hover:bg-[#1f2940] border border-slate-700 text-white text-xs font-semibold rounded cursor-pointer"
                      >
                        Create Party Room
                      </button>

                      <button
                        type="button"
                        onClick={() => props.onStartSolo('tutorial', 'downtown', null)}
                        className="px-3.5 py-2.5 bg-transparent hover:bg-slate-800/70 border border-slate-800 text-slate-300 text-xs font-medium rounded cursor-pointer"
                      >
                        Tutorial
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fillBotsOnQueue}
                          onChange={(e) => setFillBotsOnQueue(e.target.checked)}
                        />
                        Allow [BOT] Backfill in Quick Play / Custom Parties
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={partyPublicOnCreate}
                          onChange={(e) => setPartyPublicOnCreate(e.target.checked)}
                        />
                        List Created Party Publicly
                      </label>
                    </div>
                  </div>
                )}

                {/* Join Code + Public Rooms Browser + Live Spectating */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-[#0e131e]/95 border border-slate-800 rounded-lg p-4 space-y-3">
                    <h3 className="text-xs font-bold text-slate-300 uppercase">
                      Join by Room Code or Spectate
                    </h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="Room Code (e.g. A7K9P)"
                        className="flex-1 px-3 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-xs font-mono-num uppercase text-white"
                      />
                      <button
                        type="button"
                        disabled={!joinCode.trim()}
                        onClick={() => props.onJoinParty(joinCode.trim())}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                      >
                        Join
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={spectateCode}
                        onChange={(e) => setSpectateCode(e.target.value.toUpperCase())}
                        placeholder="Active Room Code to Spectate"
                        className="flex-1 px-3 py-1.5 bg-[#0b0e14] border border-slate-700 rounded text-xs font-mono-num uppercase text-white"
                      />
                      <button
                        type="button"
                        disabled={!spectateCode.trim()}
                        onClick={() => props.onSpectateRoom(spectateCode.trim())}
                        className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-xs rounded cursor-pointer flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> Spectate
                      </button>
                    </div>
                  </div>

                  <div className="bg-[#0e131e]/95 border border-slate-800 rounded-lg p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-300 uppercase">
                        Public Party Browser ({publicRooms.length})
                      </h3>
                    </div>
                    {publicRooms.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No open public parties right now. Create one or hit Quick Play!
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-28 overflow-y-auto">
                        {publicRooms.map((rm) => (
                          <div
                            key={rm.roomCode}
                            className="flex items-center justify-between gap-2 bg-[#0b0e14] border border-slate-800 rounded px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-semibold text-white">{rm.hostName}</span>{' '}
                              <span className="text-slate-400">
                                · {GAME_MODES_CATALOG[rm.mode].name} ({rm.playerCount}/{rm.maxPlayers})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => props.onJoinParty(rm.roomCode)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded cursor-pointer shrink-0"
                            >
                              Join
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right 4 cols: Live Event Card, Missions Summary & Global/Party Chat */}
              <div className="lg:col-span-4 space-y-4">
                <div
                  className="bg-[#0e131e]/95 border rounded-lg p-4 space-y-2"
                  style={{ borderColor: `${activeLiveEvent.accentColor}66` }}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase" style={{ color: activeLiveEvent.accentColor }}>
                    <span>Live Event Now</span>
                    <button type="button" onClick={() => onChangeTab('events')} className="underline cursor-pointer">
                      Calendar
                    </button>
                  </div>
                  <div className="font-display text-xl font-bold text-white">{activeLiveEvent.name}</div>
                  <p className="text-xs text-slate-400">{activeLiveEvent.rulesDesc}</p>
                  <button
                    type="button"
                    onClick={() => {
                      props.onSelectMode(activeLiveEvent.recommendedMode);
                      props.onSelectDistrict(activeLiveEvent.district);
                      props.onSelectEventId(activeLiveEvent.id);
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
                  >
                    Equip Event Ruleset
                  </button>
                </div>

                <ChatAndVoiceDock
                  messages={chatMessages}
                  lobby={lobby}
                  localPlayerId={localPlayerId}
                  hasClan={Boolean(user?.clanId)}
                  mutedSenderIds={mutedSenderIds}
                  voiceActive={voiceActive}
                  voiceMuted={voiceMuted}
                  onSendChat={props.onSendChat}
                  onMuteSender={props.onMuteSender}
                  onReportSender={props.onReportPlayer}
                  onToggleVoice={props.onToggleVoice}
                  onToggleVoiceMute={props.onToggleVoiceMute}
                />
              </div>
            </div>
          )}

          {/* ==================== 2. GAME MODES TAB ==================== */}
          {activeTab === 'modes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(Object.keys(GAME_MODES_CATALOG) as GameMode[]).map((mid) => {
                const gm = GAME_MODES_CATALOG[mid];
                const selected = selectedMode === mid;
                return (
                  <div
                    key={mid}
                    className={`bg-[#0e131e] border rounded-lg p-4 flex flex-col justify-between space-y-3 ${
                      selected ? 'border-amber-500' : 'border-slate-800'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold uppercase"
                          style={{ backgroundColor: `${gm.accentColor}22`, color: gm.accentColor }}
                        >
                          {gm.isPvP ? (gm.isTeamMode ? 'Team PvP' : 'Free-For-All PvP') : 'Co-op / Solo'}
                        </span>
                        <span className="text-xs font-mono-num text-slate-400">{gm.playerRange}</span>
                      </div>
                      <h3 className="font-display text-2xl font-bold text-white">{gm.name}</h3>
                      <p className="text-xs text-slate-300">{gm.rulesSummary}</p>
                      <p className="text-[11px] text-emerald-400">{gm.rewardsNote}</p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          props.onSelectMode(mid);
                          onChangeTab('play');
                        }}
                        className={`flex-1 py-2 rounded text-xs font-bold cursor-pointer ${
                          selected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        }`}
                      >
                        {selected ? 'Selected' : 'Select Mode'}
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onStartSolo(mid, selectedDistrict, null)}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded cursor-pointer"
                      >
                        Launch
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== 3. CHARACTERS TAB ==================== */}
          {activeTab === 'characters' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(Object.keys(CHARACTERS) as CharacterId[]).map((cid) => {
                const c = CHARACTERS[cid];
                const unlocked = unlockedChars.includes(cid);
                const selected = selectedChar === cid;
                const charXp = user?.characterXp[cid] || 0;
                return (
                  <div
                    key={cid}
                    className={`bg-[#0e131e] border rounded-lg p-4 space-y-3 ${
                      selected ? 'border-amber-500' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex gap-3.5">
                      <img
                        src={CHARACTER_PORTRAITS[cid]}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-md object-cover border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-xl font-bold text-white">{c.name}</h3>
                          <span className="font-mono-num text-[11px] text-slate-400">
                            {c.baseHp} HP · {c.baseSpeed} SPD
                          </span>
                        </div>
                        <div className="text-xs text-amber-400 font-semibold">
                          {c.role} · {WEAPONS[c.startingWeapon].name}
                        </div>
                        <div className="text-[11px] text-sky-400 mt-0.5">
                          Mastery Lv.{1 + Math.floor(charXp / 150)} ({charXp} XP)
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300">{c.description}</p>
                    <p className="text-xs text-sky-300">
                      {c.abilityName}: {c.abilityDesc}
                    </p>
                    <div>
                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            props.onSelectChar(cid);
                            if (lobby) props.onUpdateLobby({ characterId: cid });
                          }}
                          className={`w-full py-2 rounded text-xs font-bold cursor-pointer ${
                            selected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          {selected ? 'Active Operative ✓' : 'Select Operative'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={activeRep < c.unlockCostRep}
                          onClick={async () => {
                            if (user) {
                              try {
                                const res = await socialApi.unlockCharacter(cid);
                                props.onUserUpdated(res.user);
                                props.onNotify(`Recruited ${c.name}!`);
                              } catch (err) {
                                props.onNotify((err as Error).message);
                              }
                            } else {
                              props.onUnlockChar(cid);
                            }
                          }}
                          className="w-full py-2 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-xs rounded cursor-pointer"
                        >
                          Recruit ({c.unlockCostRep} REP)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== 4. WEAPONS TAB ==================== */}
          {activeTab === 'weapons' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 bg-[#0e131e] border border-slate-800 rounded-lg p-2 w-fit text-xs">
                <button
                  type="button"
                  onClick={() => setArmorySub('weapons')}
                  className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                    armorySub === 'weapons' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Base Arsenal ({BASE_WEAPON_IDS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setArmorySub('evolutions')}
                  className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                    armorySub === 'evolutions' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Evolutions ({EVOLUTION_RECIPES.length})
                </button>
                <button
                  type="button"
                  onClick={() => setArmorySub('passives')}
                  className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                    armorySub === 'passives' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Passive Gear ({ALL_PASSIVE_IDS.length})
                </button>
              </div>

              {armorySub === 'weapons' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {BASE_WEAPON_IDS.map((wid) => {
                    const w = WEAPONS[wid];
                    const xp = user?.weaponXp[wid] || 0;
                    return (
                      <div key={wid} className="bg-[#0e131e] border border-slate-800 rounded-lg p-4 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="font-display text-lg font-bold text-white">{w.name}</span>
                          <span className="font-mono-num text-xs text-amber-400">${w.shopCost}</span>
                        </div>
                        <div className="text-[11px] text-sky-400">
                          Category: {w.category.toUpperCase()} · Mastery: {xp} XP
                        </div>
                        <p className="text-xs text-slate-400">{w.description}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {armorySub === 'evolutions' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {EVOLUTION_RECIPES.map((r) => {
                    const w = WEAPONS[r.result];
                    return (
                      <div key={r.result} className="bg-[#0e131e] border border-amber-500/40 rounded-lg p-4 space-y-1">
                        <div className="font-display text-xl font-bold text-amber-400">{w.name}</div>
                        <div className="text-xs text-sky-300">
                          {WEAPONS[r.weapon].name} Lv.5 + {PASSIVES[r.passive].name}
                        </div>
                        <p className="text-xs text-slate-300">{w.description}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {armorySub === 'passives' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {ALL_PASSIVE_IDS.map((pid) => {
                    const p = PASSIVES[pid];
                    return (
                      <div key={pid} className="bg-[#0e131e] border border-slate-800 rounded-lg p-3 space-y-1">
                        <div className="flex justify-between text-xs font-bold text-white">
                          <span>{p.name}</span>
                          <span className="font-mono-num text-amber-400">${p.shopCost}</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{p.description}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== 5. FRIENDS TAB ==================== */}
          {activeTab === 'friends' && (
            <FriendsPanel
              user={user}
              dashboard={dashboard}
              lobby={lobby}
              refreshSignal={friendsRefreshSignal}
              incomingDms={incomingDms}
              onRequireAuth={() => props.onOpenAuth('login')}
              onJoinRoom={props.onJoinParty}
              onSpectateRoom={props.onSpectateRoom}
              onInviteFriend={props.onInviteFriend}
              onViewProfile={props.onViewProfile}
              onNotify={props.onNotify}
            />
          )}

          {/* ==================== 6. MAFIA FAMILY (CLANS) TAB ==================== */}
          {activeTab === 'family' && (
            <ClanPanel
              user={user}
              onUserUpdated={props.onUserUpdated}
              onRequireAuth={() => props.onOpenAuth('login')}
              onNotify={props.onNotify}
            />
          )}

          {/* ==================== 7. LEADERBOARDS TAB ==================== */}
          {activeTab === 'leaderboards' && (
            <LeaderboardPanel onViewProfile={props.onViewProfile} />
          )}

          {/* ==================== 8. EVENTS TAB ==================== */}
          {activeTab === 'events' && (
            <EventsPanel
              onPlayEvent={(m, d, eid) => {
                props.onSelectMode(m);
                props.onSelectDistrict(d);
                props.onSelectEventId(eid);
                onChangeTab('play');
              }}
            />
          )}

          {/* ==================== 9. MISSIONS TAB ==================== */}
          {activeTab === 'missions' && (
            <MissionsPanel
              user={user}
              onUserUpdated={props.onUserUpdated}
              onRequireAuth={() => props.onOpenAuth('login')}
              onNotify={props.onNotify}
            />
          )}

          {/* ==================== 10. COSMETICS TAB ==================== */}
          {activeTab === 'cosmetics' && (
            <CosmeticsPanel
              user={user}
              onUserUpdated={props.onUserUpdated}
              onRequireAuth={() => props.onOpenAuth('login')}
              onNotify={props.onNotify}
            />
          )}

          {/* ==================== 11. PROFILE TAB ==================== */}
          {activeTab === 'profile' && (
            <ProfileHistoryPanel
              user={user}
              onUserUpdated={props.onUserUpdated}
              onRequireAuth={() => props.onOpenAuth('login')}
              onNotify={props.onNotify}
            />
          )}

          {/* ==================== 12. SETTINGS TAB ==================== */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-3 text-xs">
                <h3 className="font-display text-xl font-bold text-amber-400">
                  Audio, Aim, Chat &amp; Controls
                </h3>
                <label className="block text-slate-300">
                  Master Volume ({Math.round(settings.masterVolume * 100)}%)
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.masterVolume}
                    onChange={(e) =>
                      props.onUpdateSettings({ ...settings, masterVolume: Number(e.target.value) })
                    }
                    className="w-full mt-1 accent-amber-500"
                  />
                </label>
                <label className="block text-slate-300">
                  Screen Shake ({Math.round(settings.screenShake * 100)}%)
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={settings.screenShake}
                    onChange={(e) =>
                      props.onUpdateSettings({ ...settings, screenShake: Number(e.target.value) })
                    }
                    className="w-full mt-1 accent-amber-500"
                  />
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.manualAimDefault}
                    onChange={(e) =>
                      props.onUpdateSettings({ ...settings, manualAimDefault: e.target.checked })
                    }
                  />
                  Enable Manual Mouse Aim by default
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showDamageNumbers}
                    onChange={(e) =>
                      props.onUpdateSettings({ ...settings, showDamageNumbers: e.target.checked })
                    }
                  />
                  Show Floating Damage Numbers
                </label>
                <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.profanityFilter}
                    onChange={(e) =>
                      props.onUpdateSettings({ ...settings, profanityFilter: e.target.checked })
                    }
                  />
                  Enable Chat Profanity Filter
                </label>
                <div>
                  <span className="block text-slate-400 mb-1">Touch Controls</span>
                  <div className="flex gap-1.5">
                    {(['auto', 'always', 'off'] as const).map((tm) => (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => props.onUpdateSettings({ ...settings, touchControlsMode: tm })}
                        className={`px-3 py-1 rounded capitalize cursor-pointer ${
                          settings.touchControlsMode === tm
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {tm}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-[#0e131e] border border-slate-800 rounded-lg p-5 space-y-2.5 text-xs">
                <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                  <Crosshair className="w-4 h-4 text-sky-400" /> Key Bindings
                </h3>
                <p className="text-slate-400">Click any control button then press a new key.</p>
                <div className="space-y-1.5">
                  {(Object.keys(settings.keyBindings) as Array<keyof KeyBindings>).map((k) => (
                    <div key={k} className="flex items-center justify-between">
                      <span className="capitalize text-slate-300">{k}</span>
                      <button
                        type="button"
                        onClick={() => setRebindingKey(k)}
                        onKeyDown={(e) => rebindingKey === k && handleKeyRebind(e, k)}
                        className={`px-2.5 py-1 rounded font-mono-num border cursor-pointer ${
                          rebindingKey === k
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-[#0b0e14] text-slate-200 border-slate-700'
                        }`}
                      >
                        {rebindingKey === k ? 'Press key...' : settings.keyBindings[k]}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
