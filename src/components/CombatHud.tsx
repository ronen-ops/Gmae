import React, { useState } from 'react';
import { Eye, MessageCircle, Smile } from 'lucide-react';
import {
  COSMETICS_CATALOG,
  GAME_MODES_CATALOG,
  GUN_GAME_ROTATION,
  LEVEL_UP_POOL,
  QUICK_COMMS,
  WEAPONS,
} from '../shared/content';
import { isPvPMode, isTeamPvPMode } from '../shared/modes';
import { ChatMessageEntry, FavorKind, GameState } from '../shared/types';

interface CombatHudProps {
  state: GameState;
  localPlayerId: string;
  manualAim: boolean;
  muted: boolean;
  showTouchControls: boolean;
  isSpectating?: boolean;
  spectateRestricted?: boolean;
  isMultiplayer?: boolean;
  chatMessages?: ChatMessageEntry[];
  onExitSpectate?: () => void;
  onTriggerEmote?: () => void;
  onQuickComm?: (text: string) => void;
  onSendChat?: (channel: 'party' | 'team', body: string) => void;
  onToggleManualAim: () => void;
  onToggleMute: () => void;
  onToggleBuildOverlay: () => void;
  onPause: () => void;
  onVoteHeat: (choice: 'yes' | 'no') => void;
  onLevelChoice: (idx: number) => void;
  onFavorChoice: (favorId: FavorKind) => void;
  onTouchMove: (dx: number, dy: number) => void;
  onTouchAction: (action: 'dodge' | 'ability' | 'interact' | 'throw') => void;
}

export const CombatHud: React.FC<CombatHudProps> = ({
  state,
  localPlayerId,
  manualAim,
  muted,
  showTouchControls,
  isSpectating,
  spectateRestricted,
  isMultiplayer,
  chatMessages = [],
  onExitSpectate,
  onTriggerEmote,
  onQuickComm,
  onSendChat,
  onToggleManualAim,
  onToggleMute,
  onToggleBuildOverlay,
  onPause,
  onVoteHeat,
  onLevelChoice,
  onFavorChoice,
  onTouchMove,
  onTouchAction,
}) => {
  const [commsOpen, setCommsOpen] = useState(false);
  const [quickChatDraft, setQuickChatDraft] = useState('');

  if (state.phase === 'safehouse' || state.phase === 'victory' || state.phase === 'defeat') {
    return null;
  }

  const player = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  if (!player) return null;

  const hpPct = Math.max(0, Math.min(100, (player.hp / Math.max(1, player.maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (state.sharedXp / Math.max(1, state.sharedXpToNext)) * 100));
  const boss = state.enemies.find((e) => e.isBoss && e.state !== 'ko');
  const activeBusinesses = state.businesses.filter((b) => b.captureState === 'active');

  const isPvP = isPvPMode(state.mode);
  const isTeamPvP = isTeamPvPMode(state.mode);
  const alivePlayers = state.players.filter((p) => !p.eliminated && !p.extracted).length;
  const emoteItem = player.cosmetics?.emoteId
    ? COSMETICS_CATALOG.find((c) => c.id === player.cosmetics?.emoteId)
    : undefined;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none p-3 md:p-4 flex flex-col justify-between">
      {/* Spectator Banner */}
      {isSpectating && (
        <div className="pointer-events-auto mx-auto mb-1 bg-sky-950/95 border border-sky-400 rounded-md px-4 py-1.5 flex items-center gap-4 text-xs shadow-xl">
          <span className="flex items-center gap-1.5 font-bold text-sky-300">
            <Eye className="w-4 h-4" /> SPECTATING LIVE MATCH
          </span>
          {spectateRestricted && (
            <span className="text-amber-300">Competitive fog-of-war active</span>
          )}
          <button
            type="button"
            onClick={onExitSpectate}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded cursor-pointer"
          >
            Leave Spectator
          </button>
        </div>
      )}

      {/* TOP PERIMETER ROW */}
      <div className="flex items-start justify-between gap-4">
        {/* TOP-LEFT CLUSTER */}
        <div className="pointer-events-auto bg-[#0b0e14]/90 border border-slate-800 rounded-md p-2.5 w-[270px] space-y-2 shadow-lg">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-[11px] font-semibold text-slate-400">HP</span>
              <span className="font-mono-num text-lg font-bold text-white">
                {Math.round(player.hp)}/{player.maxHp}
              </span>
              {player.shield > 0 && (
                <span className="font-mono-num text-xs text-sky-400">
                  +{Math.round(player.shield)}
                </span>
              )}
            </div>
            <span className="font-mono-num text-base font-bold text-amber-400">
              ${Math.round(player.cash)}
            </span>
          </div>

          <div className="h-2 bg-slate-900 rounded-sm overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                player.downed ? 'bg-red-600' : hpPct < 30 ? 'bg-red-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <div
              className={`flex-1 px-2 py-1 rounded border font-mono-num whitespace-nowrap ${
                player.dodgeCooldown <= 0
                  ? 'bg-slate-800/90 border-amber-500/60 text-amber-300'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              [Spc] Dodge {player.dodgeCooldown > 0 ? `${player.dodgeCooldown.toFixed(1)}s` : 'RDY'}
            </div>
            <div
              className={`flex-1 px-2 py-1 rounded border font-mono-num whitespace-nowrap ${
                player.abilityCooldown <= 0
                  ? 'bg-slate-800/90 border-sky-500/60 text-sky-300'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              [Q] Skill {player.abilityCooldown > 0 ? `${player.abilityCooldown.toFixed(1)}s` : 'RDY'}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] text-slate-300">
            {player.weapons.map((w, idx) => (
              <span
                key={`${w.id}_${idx}`}
                className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded font-medium truncate max-w-[120px]"
              >
                {WEAPONS[w.id]?.name} <span className="text-amber-400">L{w.level}</span>
              </span>
            ))}
          </div>

          {(() => {
            const visibleMates =
              state.mode === 'battle_royale' || state.mode === 'gun_game'
                ? []
                : state.players
                    .filter((p) => p.id !== player.id && (!isTeamPvP || p.team === player.team))
                    .slice(0, 4);
            if (visibleMates.length === 0) return null;
            return (
              <div className="pt-1 border-t border-slate-800/80 space-y-1">
                {visibleMates.map((mate) => (
                  <div key={mate.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 truncate max-w-[130px]">
                      {isTeamPvP ? (
                        <span className={mate.team === 'syndicate' ? 'text-sky-400 mr-1' : 'text-rose-400 mr-1'}>
                          [{mate.team === 'syndicate' ? 'SYN' : 'CRT'}]
                        </span>
                      ) : null}
                      {mate.name}
                    </span>
                    <span
                      className={`font-mono-num ${
                        mate.eliminated
                          ? 'text-slate-500'
                          : mate.downed
                            ? 'text-red-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {mate.eliminated
                        ? 'OUT'
                        : mate.extracted
                          ? 'EXTRACTED'
                          : mate.downed
                            ? 'DOWNED'
                            : `${Math.round(mate.hp)} HP`}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* TOP-CENTER CLUSTER: Mode Objective / Wave / Heat / XP */}
        <div className="flex flex-col items-center gap-2 max-w-lg w-full">
          {isTeamPvP ? (
            <div className="pointer-events-auto bg-[#0b0e14]/90 border border-slate-800 rounded-md px-4 py-2 flex items-center gap-5 shadow-lg">
              <div className="text-center">
                <div className="text-[10px] font-bold text-sky-400 uppercase">SYNDICATE</div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {Math.floor(state.teamScores.syndicate || 0)}
                </div>
              </div>
              <div className="text-center px-3 border-x border-slate-800">
                <div className="text-[10px] font-semibold text-amber-400 uppercase">
                  {GAME_MODES_CATALOG[state.mode].name}
                  {state.maxRounds > 1 ? ` · R${state.roundNumber}/${state.maxRounds}` : ''}
                </div>
                <div className="font-mono-num text-lg font-bold text-white">
                  {Math.ceil(state.roundTimer || state.waveTimer)}s
                </div>
              </div>
              <div className="text-center">
                <div className="text-[10px] font-bold text-rose-400 uppercase">CARTEL</div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {Math.floor(state.teamScores.cartel || 0)}
                </div>
              </div>
            </div>
          ) : state.mode === 'battle_royale' || state.mode === 'gun_game' || state.mode === 'extraction' ? (
            <div className="pointer-events-auto bg-[#0b0e14]/90 border border-slate-800 rounded-md px-4 py-2 flex items-center gap-5 shadow-lg">
              <div className="text-center">
                <div className="text-[10px] font-semibold text-amber-400 uppercase">
                  {GAME_MODES_CATALOG[state.mode].name}
                </div>
                <div className="font-mono-num text-lg font-bold text-white">
                  {state.mode === 'battle_royale'
                    ? `${alivePlayers}/${state.players.length} ALIVE`
                    : state.mode === 'gun_game'
                      ? `TIER ${player.gunGameTier + 1}/${GUN_GAME_ROTATION.length}`
                      : `EXTRACT ${Math.ceil(state.extractionTimer || 0)}s`}
                </div>
              </div>
              <div className="h-7 w-px bg-slate-800" />
              <div className="text-xs">
                {state.mode === 'battle_royale' && state.dangerZone && (
                  <span className="font-mono-num text-red-400 font-semibold">
                    Zone Radius: {Math.round(state.dangerZone.radius)}m
                  </span>
                )}
                {state.mode === 'gun_game' && (
                  <span className="text-sky-300 font-semibold">
                    Current: {WEAPONS[GUN_GAME_ROTATION[player.gunGameTier] || 'twin_pistols'].name}
                  </span>
                )}
                {state.mode === 'extraction' && (
                  <span className="text-emerald-400 font-semibold">
                    Reach Green Extract Zone [E]
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto bg-[#0b0e14]/90 border border-slate-800 rounded-md px-4 py-2 flex items-center gap-5 shadow-lg">
              <div className="text-center">
                <div className="text-[10px] font-semibold text-slate-400 uppercase">
                  {state.phase === 'getaway'
                    ? 'GETAWAY'
                    : state.mode === 'boss_rush'
                      ? `BOSS ${state.wave}`
                      : `WAVE ${state.wave}${state.mode === 'endless' ? '' : '/12'}`}
                </div>
                <div className="font-mono-num text-xl font-bold text-white">
                  {state.phase === 'getaway'
                    ? `${Math.ceil(state.getawayTimer)}s`
                    : state.wave === 12 || state.mode === 'boss_rush'
                      ? 'BOSS'
                      : `${Math.ceil(state.waveTimer)}s`}
                </div>
              </div>

              <div className="h-7 w-px bg-slate-800" />

              <div className="w-28">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className={state.heat >= 75 ? 'text-red-400' : 'text-amber-400'}>
                    HEAT {Math.round(state.heat)}
                  </span>
                  <span className="text-slate-400">T{state.heatTier}</span>
                </div>
                <div className="h-1.5 bg-slate-900 rounded-sm overflow-hidden mt-1">
                  <div
                    className={`h-full transition-all ${
                      state.heat >= 100
                        ? 'bg-red-500'
                        : state.heat >= 50
                          ? 'bg-orange-500'
                          : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.min(100, state.heat)}%` }}
                  />
                </div>
              </div>

              <div className="h-7 w-px bg-slate-800" />

              <div className="w-24">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-sky-400">LVL {state.crewLevel}</span>
                  <span className="text-slate-400 font-mono-num">
                    {state.crewRushTimer > 0 ? `RUSH ${Math.ceil(state.crewRushTimer)}s` : `${Math.round(state.crewRush)}%`}
                  </span>
                </div>
                <div className="h-1.5 bg-slate-900 rounded-sm overflow-hidden mt-1">
                  <div className="h-full bg-sky-400" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </div>
          )}

          {player.respawnTimer > 0 && !player.eliminated && (
            <div className="bg-red-950/90 border border-red-500 rounded px-3 py-1 text-xs font-bold text-red-200">
              Respawning in {Math.ceil(player.respawnTimer)}s...
            </div>
          )}

          {boss && (
            <div className="w-full bg-[#0b0e14]/90 border border-red-700/70 rounded px-3 py-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-red-300 mb-1">
                <span>{boss.name}</span>
                <span className="font-mono-num">
                  {Math.round(boss.hp)} / {boss.maxHp}
                </span>
              </div>
              <div className="h-2 bg-slate-900 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-red-600"
                  style={{ width: `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {state.activeHeist && state.activeHeist.resolved === 'active' && (
            <div className="bg-[#0b0e14]/90 border border-amber-500/60 rounded px-3 py-1 text-xs text-amber-300 font-medium">
              {state.activeHeist.bagSpawned
                ? state.activeHeist.bagCarrierId
                  ? 'Deliver the Loot Bag to the Yellow Drop Van! ([R] Throw)'
                  : state.activeHeist.bagStolen
                    ? 'ALERT: Intercept the Loot Thief!'
                    : 'Grab the Loot Bag [E]!'
                : `Heist: ${state.activeHeist.title} — Hold near Safe`}
            </div>
          )}

          {activeBusinesses.length > 0 && (
            <div className="text-[11px] text-emerald-300 bg-[#0b0e14]/85 px-2.5 py-0.5 rounded border border-emerald-700/50">
              Active Territory: {activeBusinesses.map((b) => b.name).join(' · ')}
            </div>
          )}

          {state.banners.slice(-2).map((b) => (
            <div
              key={b.id}
              className={`px-3 py-1 rounded text-xs font-semibold border ${
                b.tone === 'crimson'
                  ? 'bg-red-950/95 border-red-500 text-red-200'
                  : b.tone === 'emerald'
                    ? 'bg-emerald-950/95 border-emerald-500 text-emerald-200'
                    : b.tone === 'cyan'
                      ? 'bg-sky-950/95 border-sky-500 text-sky-200'
                      : 'bg-amber-950/95 border-amber-500 text-amber-200'
              }`}
            >
              {b.text}
            </div>
          ))}
        </div>

        {/* TOP-RIGHT CLUSTER */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {!isSpectating && (
            <>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerEmote?.();
                }}
                title="Trigger Equipped Emote"
                className="px-2 py-1.5 rounded text-xs font-medium bg-[#0b0e14]/90 text-amber-300 border border-slate-700 hover:border-amber-500 cursor-pointer flex items-center gap-1"
              >
                <Smile className="w-3.5 h-3.5" />
                {emoteItem?.badgeText || '🎩'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setCommsOpen((c) => !c);
                }}
                className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#0b0e14]/90 text-slate-200 border border-slate-700 hover:border-slate-500 cursor-pointer flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5 text-sky-400" /> Comms
              </button>
            </>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleManualAim();
            }}
            className={`px-2.5 py-1.5 rounded text-xs font-medium border cursor-pointer whitespace-nowrap ${
              manualAim
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                : 'bg-[#0b0e14]/90 text-slate-200 border-slate-700 hover:border-slate-500'
            }`}
          >
            {manualAim ? 'Manual Aim' : 'Auto Aim'}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBuildOverlay();
            }}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#0b0e14]/90 text-slate-200 border border-slate-700 hover:border-slate-500 cursor-pointer whitespace-nowrap"
          >
            Build [Tab]
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#0b0e14]/90 text-slate-200 border border-slate-700 hover:border-slate-500 cursor-pointer whitespace-nowrap"
          >
            {muted ? 'Unmute' : 'Mute'}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#0b0e14]/90 text-slate-200 border border-slate-700 hover:border-slate-500 cursor-pointer whitespace-nowrap"
          >
            Pause [Esc]
          </button>
        </div>
      </div>

      {/* Quick Comms & In-Match Chat Popover */}
      {commsOpen && (
        <div className="pointer-events-auto self-end bg-[#0b0e14]/95 border border-slate-700 rounded-md p-3 w-72 space-y-2 shadow-2xl">
          <div className="text-[11px] font-bold text-amber-400 uppercase">Quick Comms</div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_COMMS.map((qc) => (
              <button
                key={qc}
                type="button"
                onClick={() => {
                  onQuickComm?.(qc);
                  setCommsOpen(false);
                }}
                className="px-2 py-1 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 rounded text-[11px] font-semibold text-left cursor-pointer"
              >
                {qc}
              </button>
            ))}
          </div>
          {isMultiplayer && onSendChat && (
            <div className="pt-2 border-t border-slate-800 space-y-1.5">
              <div className="max-h-20 overflow-y-auto space-y-1 text-[11px]">
                {chatMessages
                  .filter((m) => m.channel === 'party' || m.channel === 'team')
                  .slice(-6)
                  .map((m) => (
                    <div key={m.id}>
                      <span className="text-sky-400 font-semibold">{m.senderName}: </span>
                      <span className="text-slate-200">{m.body}</span>
                    </div>
                  ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickChatDraft.trim()) return;
                  onSendChat(isPvP ? 'team' : 'party', quickChatDraft.trim());
                  setQuickChatDraft('');
                }}
                className="flex gap-1"
              >
                <input
                  type="text"
                  value={quickChatDraft}
                  onChange={(e) => setQuickChatDraft(e.target.value)}
                  placeholder={isPvP ? 'Team chat...' : 'Party chat...'}
                  className="flex-1 px-2 py-1 bg-[#111622] border border-slate-700 rounded text-[11px] text-white"
                />
                <button type="submit" className="px-2 py-1 bg-amber-500 text-slate-950 font-bold text-[11px] rounded cursor-pointer">
                  Send
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* BOTTOM PERIMETER */}
      <div className="flex items-end justify-between gap-4">
        {showTouchControls ? (
          <div className="pointer-events-auto grid grid-cols-3 gap-1 w-32 h-32 bg-[#0b0e14]/75 border border-slate-700 rounded-lg p-1.5">
            <div />
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, -1)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(0, -1)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="bg-slate-800 rounded text-xs font-bold"
            >
              ▲
            </button>
            <div />
            <button
              type="button"
              onTouchStart={() => onTouchMove(-1, 0)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(-1, 0)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="bg-slate-800 rounded text-xs font-bold"
            >
              ◀
            </button>
            <div />
            <button
              type="button"
              onTouchStart={() => onTouchMove(1, 0)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(1, 0)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="bg-slate-800 rounded text-xs font-bold"
            >
              ▶
            </button>
            <div />
            <button
              type="button"
              onTouchStart={() => onTouchMove(0, 1)}
              onTouchEnd={() => onTouchMove(0, 0)}
              onMouseDown={() => onTouchMove(0, 1)}
              onMouseUp={() => onTouchMove(0, 0)}
              className="bg-slate-800 rounded text-xs font-bold"
            >
              ▼
            </button>
            <div />
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-col items-center gap-2 mx-auto">
          {!isSpectating && player.pendingLevelUps > 0 && (
            <div className="pointer-events-auto bg-[#0b0e14]/95 border border-amber-500 rounded-md p-3 shadow-2xl">
              <div className="text-xs font-bold text-amber-400 mb-2">
                CREW LEVEL UP! Pick an Instant Upgrade ({player.pendingLevelUps} remaining):
              </div>
              <div className="flex flex-wrap gap-2">
                {LEVEL_UP_POOL.slice(0, 3).map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onLevelChoice(idx)}
                    className="px-3 py-2 bg-[#161c2b] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 rounded text-left transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold">{ch.title}</div>
                    <div className="text-[11px] opacity-80">{ch.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isSpectating && player.pendingFavorChoices.length > 0 && (
            <div className="pointer-events-auto bg-[#0b0e14]/95 border border-sky-500 rounded-md p-3 shadow-2xl">
              <div className="text-xs font-bold text-sky-400 mb-2">
                MOB FAVOR OFFER (Accept 1 for Next Wave):
              </div>
              <div className="flex flex-wrap gap-2">
                {player.pendingFavorChoices.map((fav) => (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() => onFavorChoice(fav.id)}
                    className="px-3 py-2 bg-[#161c2b] hover:bg-sky-500 hover:text-slate-950 border border-slate-700 rounded text-left transition-colors cursor-pointer max-w-xs"
                  >
                    <div className="text-xs font-bold">
                      {fav.title} (+${fav.cashReward})
                    </div>
                    <div className="text-[11px] opacity-85">{fav.description}</div>
                    <div className="text-[10px] text-emerald-300 mt-0.5">{fav.buffLabel}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isSpectating && state.heatVote && state.heatVote.active && !state.heatVote.votes[player.id] && (
            <div className="pointer-events-auto bg-[#0b0e14]/95 border border-amber-500 rounded-md px-4 py-2.5 flex items-center gap-4 shadow-xl">
              <div className="text-xs">
                <span className="font-bold text-amber-400">{state.heatVote.title}</span>
                <span className="text-slate-400 ml-2 font-mono-num">
                  ({Math.ceil(state.heatVote.timer)}s)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onVoteHeat('yes')}
                  className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded cursor-pointer"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => onVoteHeat('no')}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          )}
        </div>

        {showTouchControls && !isSpectating ? (
          <div className="pointer-events-auto grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onTouchAction('dodge')}
              className="px-3 py-3 bg-amber-500/90 text-slate-950 font-bold text-xs rounded-md"
            >
              Dodge
            </button>
            <button
              type="button"
              onClick={() => onTouchAction('ability')}
              className="px-3 py-3 bg-sky-500/90 text-slate-950 font-bold text-xs rounded-md"
            >
              Skill
            </button>
            <button
              type="button"
              onClick={() => onTouchAction('interact')}
              className="px-3 py-3 bg-emerald-500/90 text-slate-950 font-bold text-xs rounded-md"
            >
              Grab
            </button>
            <button
              type="button"
              onClick={() => onTouchAction('throw')}
              className="px-3 py-3 bg-slate-700 text-white font-bold text-xs rounded-md"
            >
              Throw
            </button>
          </div>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
};
