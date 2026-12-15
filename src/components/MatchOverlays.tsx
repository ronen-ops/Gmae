import React from 'react';
import { ShieldAlert, UserPlus } from 'lucide-react';
import {
  CHARACTERS,
  EVOLUTION_RECIPES,
  GAME_MODES_CATALOG,
  PASSIVES,
  RANK_TIERS,
  WEAPONS,
} from '../shared/content';
import { GameState, RankTierId, WeaponId } from '../shared/types';

interface PauseModalProps {
  isMultiplayer: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenHowTo: () => void;
  onQuit: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  isMultiplayer,
  onResume,
  onRestart,
  onOpenSettings,
  onOpenHowTo,
  onQuit,
}) => (
  <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
    <div className="w-full max-w-sm bg-[#111622] border border-slate-700 rounded-lg p-6 space-y-4 shadow-2xl">
      <div className="text-center">
        <p className="text-xs text-amber-400 font-semibold uppercase tracking-wider">
          {isMultiplayer ? 'Online Match Active' : 'Simulation Paused'}
        </p>
        <h2 className="font-display text-3xl font-bold text-white mt-1">PAUSED</h2>
      </div>
      <div className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={onResume}
          className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded cursor-pointer"
        >
          Resume Contract
        </button>
        {!isMultiplayer && (
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded cursor-pointer"
          >
            Restart Solo Run
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded cursor-pointer"
        >
          Settings &amp; Controls
        </button>
        <button
          type="button"
          onClick={onOpenHowTo}
          className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded cursor-pointer"
        >
          How to Play
        </button>
        <button
          type="button"
          onClick={onQuit}
          className="w-full py-2.5 bg-red-950 hover:bg-red-900 border border-red-700/60 text-red-200 font-medium rounded cursor-pointer"
        >
          Return to Hub
        </button>
      </div>
    </div>
  </div>
);

interface BuildOverlayProps {
  state: GameState;
  localPlayerId: string;
  onClose: () => void;
}

export const BuildOverlay: React.FC<BuildOverlayProps> = ({
  state,
  localPlayerId,
  onClose,
}) => {
  const player = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  if (!player) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#101520] border border-slate-700 rounded-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-amber-400">
              CREW &amp; BUILD DOSSIER
            </h2>
            <p className="text-xs text-slate-400">
              {CHARACTERS[player.characterId].name} · Crew Level {state.crewLevel} · Press [Tab] to close
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium rounded cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-slate-400 uppercase">Combat Stats</h3>
            <div className="grid grid-cols-2 gap-y-1.5 text-xs font-mono-num">
              <span className="text-slate-400">Damage</span>
              <span className="text-right text-white">{Math.round(player.stats.damageMult * 100)}%</span>
              <span className="text-slate-400">Fire Rate</span>
              <span className="text-right text-white">{Math.round(player.stats.fireRateMult * 100)}%</span>
              <span className="text-slate-400">Crit Chance</span>
              <span className="text-right text-white">{Math.round(player.stats.critChance * 100)}%</span>
              <span className="text-slate-400">Move Speed</span>
              <span className="text-right text-white">{Math.round(player.stats.moveSpeed)}</span>
              <span className="text-slate-400">Armor</span>
              <span className="text-right text-white">{player.stats.armor}</span>
              <span className="text-slate-400">Cash Bonus</span>
              <span className="text-right text-amber-400">{Math.round(player.stats.cashBonusMult * 100)}%</span>
            </div>
          </div>

          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-slate-400 uppercase">
              Weapons ({player.weapons.length}/4)
            </h3>
            <div className="space-y-1.5 text-xs">
              {player.weapons.map((w, idx) => (
                <div key={`${w.id}_${idx}`} className="flex justify-between">
                  <span className="text-white font-medium">{WEAPONS[w.id].name}</span>
                  <span className="font-mono-num text-amber-400">L{w.level}</span>
                </div>
              ))}
            </div>
            <h3 className="text-xs font-bold text-slate-400 uppercase pt-2">
              Passives ({player.passives.length}/8)
            </h3>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {player.passives.map((p) => (
                <span key={p.id} className="px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded">
                  {PASSIVES[p.id].name} x{p.stacks}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-slate-400 uppercase">Weapon Evolutions</h3>
            <div className="space-y-1.5 text-[11px] text-slate-300">
              {EVOLUTION_RECIPES.map((r) => (
                <div key={r.result}>
                  <span className="text-amber-400 font-semibold">{WEAPONS[r.result].name}</span>:{' '}
                  {WEAPONS[r.weapon].name} L5 + {PASSIVES[r.passive].name}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ResultsModalProps {
  state: GameState;
  localPlayerId: string;
  isMultiplayer: boolean;
  isHost: boolean;
  repEarned: number;
  currentUserId?: string;
  rankDelta?: number;
  promotedTo?: RankTierId | null;
  onAddFriend?: (uid: string, name: string) => void;
  onReportPlayer?: (uid: string, name: string) => void;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  state,
  localPlayerId,
  isMultiplayer,
  isHost,
  repEarned,
  currentUserId,
  rankDelta,
  promotedTo,
  onAddFriend,
  onReportPlayer,
  onPlayAgain,
  onReturnTitle,
}) => {
  if (state.phase !== 'victory' && state.phase !== 'defeat') return null;

  const isVictory = state.phase === 'victory';
  const totalKills = state.players.reduce((sum, p) => sum + p.kills, 0);
  const localPlayer = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  const promotedDef = promotedTo ? RANK_TIERS.find((t) => t.id === promotedTo) : null;
  const topWeapons = localPlayer
    ? Object.entries(localPlayer.weaponDamage || {}).sort((a, b) => b[1] - a[1]).slice(0, 4)
    : [];

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-[#101520] border border-slate-700 rounded-lg p-6 md:p-8 space-y-5 shadow-2xl my-auto">
        <div className="text-center space-y-1">
          <p
            className={`text-xs font-bold uppercase tracking-widest ${
              isVictory ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {GAME_MODES_CATALOG[state.mode]?.name || state.mode} ·{' '}
            {isVictory ? 'Match Complete' : 'Eliminated'}
          </p>
          <h2 className="font-display text-4xl font-bold text-white">
            {isVictory ? 'HEIST VICTORY' : 'BUSTED IN THE STREETS'}
          </h2>
          <p className="text-sm text-slate-400">{state.waveSummaryText}</p>
        </div>

        {promotedDef && (
          <div className="bg-amber-500/20 border border-amber-400 rounded-md px-4 py-2 text-center text-sm font-bold text-amber-300">
            RANK PROMOTION: {promotedDef.badgeIcon} {promotedDef.name}!
          </div>
        )}

        {/* Hero Metric Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3 text-center">
            <div className="text-[11px] text-slate-400">Wave / Round</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">
              {state.wave}
              {state.mode === 'standard' ? '/12' : ''}
            </div>
          </div>
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3 text-center">
            <div className="text-[11px] text-slate-400">Eliminations · Heists</div>
            <div className="font-mono-num text-2xl font-bold text-amber-400 mt-0.5">
              {totalKills} · {state.totalHeistsDone}
            </div>
          </div>
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3 text-center">
            <div className="text-[11px] text-slate-400">Reputation</div>
            <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-0.5">
              +{repEarned} REP
            </div>
          </div>
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3 text-center">
            <div className="text-[11px] text-slate-400">Competitive RP</div>
            <div
              className={`font-mono-num text-2xl font-bold mt-0.5 ${
                (rankDelta ?? 0) >= 0 ? 'text-sky-400' : 'text-red-400'
              }`}
            >
              {rankDelta !== undefined && rankDelta !== 0
                ? `${rankDelta > 0 ? '+' : ''}${rankDelta} RP`
                : 'Casual'}
            </div>
          </div>
        </div>

        {/* Per-Weapon Damage Breakdown */}
        {topWeapons.length > 0 && (
          <div className="bg-[#0b0e14] border border-slate-800 rounded p-3.5 space-y-2">
            <div className="text-xs font-bold text-slate-400 uppercase">Your Weapon Damage Breakdown</div>
            <div className="flex flex-wrap gap-2 text-xs">
              {topWeapons.map(([wid, dmg]) => (
                <span key={wid} className="px-2.5 py-1 bg-[#131926] border border-slate-800 rounded font-mono-num">
                  <span className="text-white font-semibold">{WEAPONS[wid as WeaponId]?.name || wid}:</span>{' '}
                  <span className="text-amber-400">{Math.round(dmg)}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Players Breakdown + Post-Match Social Actions */}
        <div className="bg-[#0b0e14] border border-slate-800 rounded p-4 space-y-2 max-h-56 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-slate-400 pb-1 border-b border-slate-800">
            <span>Operative</span>
            <span className="font-mono-num">K / D · Combos · Damage · Cash</span>
          </div>
          {state.players.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white">
                  {p.name} ({CHARACTERS[p.characterId].name})
                </span>
                {p.userId && p.userId !== currentUserId && !p.isBot && currentUserId && (
                  <div className="flex items-center gap-1.5 text-xs">
                    {onAddFriend && (
                      <button
                        type="button"
                        onClick={() => onAddFriend(p.userId!, p.name)}
                        className="text-amber-400 hover:underline cursor-pointer flex items-center gap-0.5"
                      >
                        <UserPlus className="w-3 h-3" /> Add
                      </button>
                    )}
                    {onReportPlayer && (
                      <button
                        type="button"
                        onClick={() => onReportPlayer(p.userId!, p.name)}
                        className="text-red-400 hover:underline cursor-pointer flex items-center gap-0.5"
                      >
                        <ShieldAlert className="w-3 h-3" /> Report
                      </button>
                    )}
                  </div>
                )}
              </div>
              <span className="font-mono-num text-slate-300">
                {p.kills} / {p.deaths} · {p.combosTriggered} · {Math.round(p.damageDealt)} · ${Math.round(p.cash)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {(!isMultiplayer || isHost) && (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-bold rounded cursor-pointer whitespace-nowrap"
            >
              {isMultiplayer ? 'Rematch With Crew' : 'Play Again'}
            </button>
          )}
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm rounded cursor-pointer whitespace-nowrap"
          >
            Return to Hub
          </button>
        </div>
      </div>
    </div>
  );
};
