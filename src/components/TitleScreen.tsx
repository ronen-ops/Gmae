import React, { useState } from 'react';
import { CHARACTER_PORTRAITS } from '../client/portraits';
import { CHARACTERS, DISTRICTS, WEAPONS } from '../shared/content';
import { CharacterId, DistrictId, GameMode, MetaProgress } from '../shared/types';

interface TitleScreenProps {
  meta: MetaProgress;
  selectedChar: CharacterId;
  selectedDistrict: DistrictId;
  selectedMode: GameMode;
  playerName: string;
  errorMsg: string | null;
  onSelectChar: (id: CharacterId) => void;
  onSelectDistrict: (id: DistrictId) => void;
  onSelectMode: (mode: GameMode) => void;
  onChangeName: (name: string) => void;
  onStartSolo: () => void;
  onStartTutorial: () => void;
  onHostCrew: () => void;
  onJoinCrew: (roomCode: string) => void;
  onOpenModal: (modal: 'characters' | 'armory' | 'progression' | 'settings' | 'howto') => void;
  onClearError: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  meta,
  selectedChar,
  selectedDistrict,
  selectedMode,
  playerName,
  errorMsg,
  onSelectChar,
  onSelectDistrict,
  onSelectMode,
  onChangeName,
  onStartSolo,
  onStartTutorial,
  onHostCrew,
  onJoinCrew,
  onOpenModal,
  onClearError,
}) => {
  const [crewModal, setCrewModal] = useState<'none' | 'host' | 'join'>('none');
  const [joinCode, setJoinCode] = useState('');

  const charDef = CHARACTERS[selectedChar];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Top utility row */}
      <div className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-center gap-5 text-xs tracking-wide text-slate-300">
          <span className="font-mono-num text-amber-400 font-semibold">
            {meta.reputation} REP
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono-num">
            {meta.runsCompleted} RUNS CLEARED
          </span>
        </div>

        <nav className="flex flex-wrap items-center gap-4 md:gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => onOpenModal('characters')}
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Characters
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('armory')}
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Armory
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('progression')}
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Progression
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('howto')}
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            How to Play
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            className="hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </nav>
      </div>

      {/* Main Left-Anchored Hero Content */}
      <div className="my-auto max-w-xl pointer-events-auto space-y-5">
        {/* Custom Inline SVG Title Lockup */}
        <div>
          <svg
            viewBox="0 0 540 120"
            className="w-full max-w-[460px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
            aria-label="Mafia's Shot"
          >
            <defs>
              <linearGradient id="brassFill" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
            </defs>
            <rect x="2" y="10" width="6" height="92" fill="#f59e0b" />
            <text
              x="22"
              y="76"
              fill="url(#brassFill)"
              fontFamily="Oswald, sans-serif"
              fontSize="74"
              fontWeight="700"
              letterSpacing="2"
            >
              MAFIA&apos;S SHOT
            </text>
            <text
              x="24"
              y="104"
              fill="#cbd5e1"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="15"
              fontWeight="600"
              letterSpacing="2.2"
            >
              BUILD YOUR CREW. PULL THE HEIST. SURVIVE THE HEAT.
            </text>
          </svg>
        </div>

        {/* Operative & District Quick Picker */}
        <div className="bg-[#111622]/95 border border-slate-800 rounded-lg p-4 space-y-4">
          <div className="flex items-center gap-4">
            <img
              src={CHARACTER_PORTRAITS[selectedChar]}
              alt={charDef.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-md object-cover border border-amber-500/40 shrink-0 bg-slate-900"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-amber-400 tracking-wide truncate">
                  {charDef.name}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenModal('characters')}
                  className="text-xs font-medium text-slate-300 hover:text-amber-400 underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Swap Operative
                </button>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {charDef.role} · {WEAPONS[charDef.startingWeapon].name}
              </p>
              <p className="text-xs text-slate-400 mt-1 line-clamp-1">
                {charDef.abilityName}: {charDef.abilityDesc}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                District Contract
              </label>
              <div className="flex items-center gap-1 bg-[#0b0e14] p-1 rounded-md border border-slate-800">
                {(['downtown', 'docks', 'golden'] as DistrictId[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onSelectDistrict(d)}
                    className={`flex-1 px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      selectedDistrict === d
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {d === 'downtown' ? 'Downtown' : d === 'docks' ? 'Docks' : 'Golden'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                Run Format
              </label>
              <div className="flex items-center gap-1 bg-[#0b0e14] p-1 rounded-md border border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectMode('standard')}
                  className={`flex-1 px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    selectedMode === 'standard'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  12 Waves
                </button>
                <button
                  type="button"
                  disabled={!meta.endlessUnlocked}
                  onClick={() => onSelectMode('endless')}
                  title={
                    meta.endlessUnlocked
                      ? 'Endless Escalation'
                      : 'Clear a 12-wave standard run to unlock Endless'
                  }
                  className={`flex-1 px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    !meta.endlessUnlocked
                      ? 'text-slate-600 cursor-not-allowed'
                      : selectedMode === 'endless'
                        ? 'bg-amber-500 text-slate-950 font-semibold cursor-pointer'
                        : 'text-slate-300 hover:text-white cursor-pointer'
                  }`}
                >
                  {meta.endlessUnlocked ? 'Endless' : 'Endless (Locked)'}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            {DISTRICTS[selectedDistrict].name} · Boss: {DISTRICTS[selectedDistrict].bossName}
          </p>
        </div>

        {/* Inline Error (only outside crewModal) */}
        {errorMsg && crewModal === 'none' && (
          <div className="bg-red-950/90 border border-red-500/60 text-red-200 px-3 py-2 rounded text-xs flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button type="button" onClick={onClearError} className="text-red-300 hover:text-white cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Primary CTA Cluster (<= 3 primary actions) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStartSolo}
            className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-bold tracking-wide rounded-md shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start Solo Run
          </button>

          <button
            type="button"
            onClick={() => {
              onClearError();
              setCrewModal('host');
            }}
            className="px-5 py-3 bg-[#151b28] hover:bg-[#1e2738] text-slate-100 border border-slate-700 font-display text-lg font-semibold tracking-wide rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Online Co-op Crew
          </button>

          <button
            type="button"
            onClick={onStartTutorial}
            className="px-4 py-3 bg-transparent hover:bg-slate-800/60 text-slate-300 border border-slate-800 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tutorial
          </button>
        </div>
      </div>

      {/* Bottom Safe-Margin Control Hint */}
      <div className="flex items-center justify-between text-xs text-slate-400 pointer-events-auto">
        <span>
          WASD Move · Space Dodge · Q Ability · E Interact / Revive · R Throw Bag · Tab Build · Esc Pause
        </span>
      </div>

      {/* Host / Join Online Co-op Modal */}
      {crewModal !== 'none' && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-md bg-[#111622] border border-slate-700 rounded-lg p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-amber-400">
                Online Co-op Crew (2–4 Players)
              </h3>
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setCrewModal('none');
                }}
                className="text-slate-400 hover:text-white text-sm cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-1 bg-[#0b0e14] p-1 rounded-md border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setCrewModal('host');
                }}
                className={`flex-1 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                  crewModal === 'host'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Host Private Room
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setCrewModal('join');
                }}
                className={`flex-1 py-2 text-sm font-medium rounded transition-colors cursor-pointer ${
                  crewModal === 'join'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Join by Code
              </button>
            </div>

            <div>
              <label htmlFor="crew-callsign" className="block text-xs font-semibold text-slate-300 mb-1.5">
                Your Callsign
              </label>
              <input
                id="crew-callsign"
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="Enter name"
                className="w-full px-3 py-2.5 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            {crewModal === 'join' && (
              <div>
                <label htmlFor="crew-room-code" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Room Code
                </label>
                <input
                  id="crew-room-code"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. A7K9P"
                  className="w-full px-3 py-2.5 bg-[#0b0e14] border border-slate-700 rounded text-sm font-mono-num tracking-widest uppercase text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="bg-red-950 border border-red-500/70 text-red-200 px-3 py-2 rounded text-xs"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setCrewModal('none');
                }}
                className="px-4 py-2 text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              {crewModal === 'host' ? (
                <button
                  type="button"
                  onClick={onHostCrew}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded cursor-pointer"
                >
                  Create Room
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!joinCode.trim()}
                  onClick={() => onJoinCrew(joinCode.trim().toUpperCase())}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-semibold text-sm rounded cursor-pointer"
                >
                  Join Crew
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
