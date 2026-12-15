import React, { useState } from 'react';
import { CHARACTER_PORTRAITS } from '../client/portraits';
import { CHARACTERS, DISTRICTS, WEAPONS } from '../shared/content';
import { CharacterId, DistrictId, LobbyState, MetaProgress } from '../shared/types';

interface LobbyScreenProps {
  lobby: LobbyState;
  localPlayerId: string;
  meta: MetaProgress;
  errorMsg: string | null;
  onSelectCharacter: (charId: CharacterId) => void;
  onSelectDistrict: (district: DistrictId) => void;
  onToggleReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  lobby,
  localPlayerId,
  meta,
  errorMsg,
  onSelectCharacter,
  onSelectDistrict,
  onToggleReady,
  onStartMatch,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const localMember = lobby.members.find((m) => m.playerId === localPlayerId);
  const isHost = Boolean(localMember?.isHost);
  const allReady = lobby.members.every((m) => !m.connected || m.ready);

  const handleCopy = () => {
    navigator.clipboard?.writeText(lobby.roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#0b0e14] text-slate-100 flex flex-col p-6 md:p-10 overflow-y-auto">
      <div className="max-w-5xl w-full mx-auto space-y-6 my-auto">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <p className="text-xs font-semibold text-amber-400 tracking-wider uppercase">
              Private Co-op Staging
            </p>
            <h1 className="font-display text-3xl font-bold tracking-wide mt-1">
              CREW SAFEHOUSE LOBBY
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="bg-[#131926] border border-slate-700 rounded-md px-4 py-2 flex items-center gap-3">
              <div>
                <div className="text-[11px] text-slate-400">Room Code</div>
                <div
                  data-testid="room-code-display"
                  className="font-mono-num text-xl font-bold text-amber-400 tracking-widest"
                >
                  {lobby.roomCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium rounded cursor-pointer whitespace-nowrap"
              >
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            <button
              type="button"
              onClick={onLeave}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sm font-medium rounded cursor-pointer whitespace-nowrap"
            >
              Leave Room
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-950 border border-red-500/70 text-red-200 px-4 py-2.5 rounded text-sm">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Crew Roster Slots */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-200">
                Crew Roster ({lobby.members.length}/{lobby.maxPlayers})
              </h2>
              <span className="text-xs text-slate-400">
                {DISTRICTS[lobby.district].name}
              </span>
            </div>

            <div className="space-y-2.5">
              {lobby.members.map((m) => {
                const c = CHARACTERS[m.characterId];
                return (
                  <div
                    key={m.playerId}
                    className="flex items-center justify-between gap-3 p-3 bg-[#131926] border border-slate-800 rounded-md"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={CHARACTER_PORTRAITS[m.characterId]}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded object-cover border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">
                          {m.name} {m.playerId === localPlayerId ? '(You)' : ''}
                        </div>
                        <div className="text-xs text-slate-400">
                          {c.name} · {m.isHost ? 'Host' : 'Crew'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        !m.connected
                          ? 'text-red-400'
                          : m.ready
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {!m.connected ? 'Reconnecting' : m.ready ? 'Ready' : 'Preparing'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* District Choice (Host) */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-slate-400 mb-2">
                Target District {isHost ? '(Host Selects)' : '(Host Controlled)'}
              </label>
              <div className="flex items-center gap-1.5 bg-[#131926] p-1 rounded border border-slate-800">
                {(['downtown', 'docks', 'golden'] as DistrictId[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={!isHost}
                    onClick={() => onSelectDistrict(d)}
                    className={`flex-1 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      lobby.district === d
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : isHost
                          ? 'text-slate-300 hover:text-white cursor-pointer'
                          : 'text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {DISTRICTS[d].name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Character Selector */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-200">
              Select Your Operative
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(Object.keys(CHARACTERS) as CharacterId[]).map((cid) => {
                const c = CHARACTERS[cid];
                const unlocked = meta.unlockedCharacters.includes(cid);
                const selected = localMember?.characterId === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSelectCharacter(cid)}
                    className={`text-left p-3 rounded-md border transition-colors flex items-start gap-3 ${
                      selected
                        ? 'bg-[#1a2234] border-amber-500'
                        : unlocked
                          ? 'bg-[#131926] border-slate-800 hover:border-slate-600 cursor-pointer'
                          : 'bg-[#0f131d] border-slate-900 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <img
                      src={CHARACTER_PORTRAITS[cid]}
                      alt={c.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded object-cover shrink-0 border border-slate-700"
                    />
                    <div className="min-w-0">
                      <div className="font-display text-base font-bold text-white">
                        {c.name}
                      </div>
                      <div className="text-xs text-amber-400">
                        {unlocked ? WEAPONS[c.startingWeapon].name : c.unlockHint}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                        {c.abilityName}: {c.abilityDesc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => onToggleReady(!localMember?.ready)}
            className={`px-5 py-2.5 rounded font-semibold text-sm cursor-pointer whitespace-nowrap ${
              localMember?.ready
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
            }`}
          >
            {localMember?.ready ? 'Ready (Click to Cancel)' : 'Mark Ready'}
          </button>

          {isHost ? (
            <button
              type="button"
              data-start="true"
              disabled={!allReady}
              onClick={onStartMatch}
              className="px-7 py-3 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display text-lg font-bold tracking-wide rounded cursor-pointer whitespace-nowrap"
            >
              {allReady ? 'Start Heist Contract' : 'Waiting for Crew Ready...'}
            </button>
          ) : (
            <span className="text-sm text-slate-400">
              Waiting for Host to launch contract...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
