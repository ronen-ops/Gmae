import React, { useState } from 'react';
import { CHARACTER_PORTRAITS } from '../client/portraits';
import {
  ALL_PASSIVE_IDS,
  BASE_WEAPON_IDS,
  CHARACTERS,
  EVOLUTION_RECIPES,
  PASSIVES,
  WEAPONS,
} from '../shared/content';
import {
  CharacterId,
  KeyBindings,
  MetaProgress,
  UserSettings,
} from '../shared/types';

interface MetaModalProps {
  modal: 'characters' | 'armory' | 'progression' | 'settings' | 'howto';
  meta: MetaProgress;
  settings: UserSettings;
  selectedChar: CharacterId;
  onSelectChar: (id: CharacterId) => void;
  onUnlockChar: (id: CharacterId) => void;
  onUpdateSettings: (next: UserSettings) => void;
  onClose: () => void;
}

export const MetaModals: React.FC<MetaModalProps> = ({
  modal,
  meta,
  settings,
  selectedChar,
  onSelectChar,
  onUnlockChar,
  onUpdateSettings,
  onClose,
}) => {
  const [armoryTab, setArmoryTab] = useState<'weapons' | 'evolutions' | 'passives'>('weapons');
  const [rebindingKey, setRebindingKey] = useState<keyof KeyBindings | null>(null);

  const handleKeyRebind = (e: React.KeyboardEvent, key: keyof KeyBindings) => {
    e.preventDefault();
    onUpdateSettings({
      ...settings,
      keyBindings: {
        ...settings.keyBindings,
        [key]: e.code,
      },
    });
    setRebindingKey(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#101520] border border-slate-700 rounded-lg p-6 max-h-[88vh] overflow-y-auto space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="font-display text-2xl font-bold text-amber-400 uppercase tracking-wide">
            {modal === 'characters'
              ? 'Operatives Roster'
              : modal === 'armory'
                ? 'Syndicate Armory'
                : modal === 'progression'
                  ? 'Career & Unlocks'
                  : modal === 'settings'
                    ? 'Audio & Controls'
                    : 'Field Manual — How to Play'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* CHARACTERS MODAL */}
        {modal === 'characters' && (
          <div className="space-y-4">
            <div className="text-sm text-slate-300">
              Available Reputation: <span className="font-mono-num font-bold text-amber-400">{meta.reputation} REP</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.keys(CHARACTERS) as CharacterId[]).map((cid) => {
                const c = CHARACTERS[cid];
                const unlocked = meta.unlockedCharacters.includes(cid);
                const selected = selectedChar === cid;
                return (
                  <div
                    key={cid}
                    className={`p-4 rounded-md border flex gap-4 ${
                      selected
                        ? 'bg-[#172033] border-amber-500'
                        : 'bg-[#0b0e14] border-slate-800'
                    }`}
                  >
                    <img
                      src={CHARACTER_PORTRAITS[cid]}
                      alt={c.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded object-cover border border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-bold text-white">{c.name}</h3>
                        <span className="text-xs text-slate-400 font-mono-num">
                          {c.baseHp} HP · {c.baseSpeed} SPD
                        </span>
                      </div>
                      <div className="text-xs text-amber-400 font-medium">
                        {c.role} · {WEAPONS[c.startingWeapon].name}
                      </div>
                      <p className="text-xs text-slate-300">{c.description}</p>
                      <p className="text-xs text-sky-300">
                        {c.abilityName}: {c.abilityDesc}
                      </p>
                      <div className="pt-1">
                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectChar(cid);
                              onClose();
                            }}
                            className={`px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                              selected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            }`}
                          >
                            {selected ? 'Selected' : 'Select Operative'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={meta.reputation < c.unlockCostRep}
                            onClick={() => onUnlockChar(cid)}
                            className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded text-xs font-semibold cursor-pointer"
                          >
                            Unlock ({c.unlockCostRep} REP)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ARMORY CODEX MODAL */}
        {modal === 'armory' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 bg-[#0b0e14] p-1 rounded border border-slate-800 w-fit">
              <button
                type="button"
                onClick={() => setArmoryTab('weapons')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  armoryTab === 'weapons' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Weapons ({BASE_WEAPON_IDS.length})
              </button>
              <button
                type="button"
                onClick={() => setArmoryTab('evolutions')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  armoryTab === 'evolutions' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Evolutions ({EVOLUTION_RECIPES.length})
              </button>
              <button
                type="button"
                onClick={() => setArmoryTab('passives')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  armoryTab === 'passives' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Passive Gear ({ALL_PASSIVE_IDS.length})
              </button>
            </div>

            {armoryTab === 'weapons' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {BASE_WEAPON_IDS.map((wid) => {
                  const w = WEAPONS[wid];
                  return (
                    <div key={wid} className="p-3 bg-[#0b0e14] border border-slate-800 rounded">
                      <div className="flex justify-between">
                        <span className="font-display text-base font-bold text-white">{w.name}</span>
                        <span className="font-mono-num text-xs text-amber-400">${w.shopCost}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{w.description}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {armoryTab === 'evolutions' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {EVOLUTION_RECIPES.map((r) => {
                  const w = WEAPONS[r.result];
                  return (
                    <div key={r.result} className="p-3 bg-[#0b0e14] border border-amber-500/40 rounded">
                      <div className="font-display text-lg font-bold text-amber-400">{w.name}</div>
                      <div className="text-xs text-sky-300 mt-0.5">
                        {WEAPONS[r.weapon].name} (Level 5) + {PASSIVES[r.passive].name}
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{w.description}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {armoryTab === 'passives' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {ALL_PASSIVE_IDS.map((pid) => {
                  const p = PASSIVES[pid];
                  return (
                    <div key={pid} className="p-2.5 bg-[#0b0e14] border border-slate-800 rounded">
                      <div className="flex justify-between text-xs font-semibold text-white">
                        <span>{p.name}</span>
                        <span className="font-mono-num text-amber-400">${p.shopCost}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{p.description}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PROGRESSION MODAL */}
        {modal === 'progression' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Reputation</div>
                <div className="font-mono-num text-2xl font-bold text-amber-400">{meta.reputation}</div>
              </div>
              <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Runs Cleared</div>
                <div className="font-mono-num text-2xl font-bold text-emerald-400">
                  {meta.runsCompleted} / {meta.runsAttempted}
                </div>
              </div>
              <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Best Wave</div>
                <div className="font-mono-num text-2xl font-bold text-white">{meta.bestWave}</div>
              </div>
              <div className="bg-[#0b0e14] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Total Kills</div>
                <div className="font-mono-num text-2xl font-bold text-white">{meta.totalKills}</div>
              </div>
            </div>

            <div className="bg-[#0b0e14] border border-slate-800 rounded p-4 space-y-2">
              <h3 className="font-display text-lg font-bold text-white">Achievements &amp; Modes</h3>
              <p className="text-xs text-slate-300">
                Endless Mode: {meta.endlessUnlocked ? 'Unlocked' : 'Locked (Beat Wave 12 Getaway in Standard mode)'}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {['First Score', 'Crew Synergy', 'Syndicate Armorer', 'Clean Getaway'].map((ach) => {
                  const earned = meta.achievements.includes(ach);
                  return (
                    <span
                      key={ach}
                      className={`px-2.5 py-1 rounded text-xs border ${
                        earned
                          ? 'bg-emerald-950 border-emerald-500/60 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-500'
                      }`}
                    >
                      {ach} {earned ? '✓' : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS MODAL */}
        {modal === 'settings' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#0b0e14] border border-slate-800 rounded p-4 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Audio &amp; Visuals</h3>
                <label className="block text-xs text-slate-300">
                  Master Volume ({Math.round(settings.masterVolume * 100)}%)
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.masterVolume}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, masterVolume: Number(e.target.value) })
                    }
                    className="w-full mt-1 accent-amber-500"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Screen Shake ({Math.round(settings.screenShake * 100)}%)
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={settings.screenShake}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, screenShake: Number(e.target.value) })
                    }
                    className="w-full mt-1 accent-amber-500"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.manualAimDefault}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, manualAimDefault: e.target.checked })
                    }
                  />
                  Enable Manual Mouse Aim by default
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showDamageNumbers}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, showDamageNumbers: e.target.checked })
                    }
                  />
                  Show Floating Damage Numbers
                </label>
                <div className="pt-1">
                  <span className="block text-xs text-slate-400 mb-1">Touch Controls</span>
                  <div className="flex gap-1.5">
                    {(['auto', 'always', 'off'] as const).map((tm) => (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, touchControlsMode: tm })}
                        className={`px-3 py-1 text-xs rounded capitalize cursor-pointer ${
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

              <div className="bg-[#0b0e14] border border-slate-800 rounded p-4 space-y-2">
                <h3 className="font-display text-lg font-bold text-white">Key Bindings</h3>
                <p className="text-[11px] text-slate-400">
                  Click a binding then press a new key to remap.
                </p>
                <div className="space-y-1.5">
                  {(Object.keys(settings.keyBindings) as Array<keyof KeyBindings>).map((k) => (
                    <div key={k} className="flex items-center justify-between text-xs">
                      <span className="capitalize text-slate-300">{k}</span>
                      <button
                        type="button"
                        onClick={() => setRebindingKey(k)}
                        onKeyDown={(e) => rebindingKey === k && handleKeyRebind(e, k)}
                        className={`px-2.5 py-1 rounded font-mono-num border cursor-pointer ${
                          rebindingKey === k
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-900 text-slate-200 border-slate-700'
                        }`}
                      >
                        {rebindingKey === k ? 'Press key...' : settings.keyBindings[k]}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* HOW TO PLAY MODAL */}
        {modal === 'howto' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300 leading-relaxed">
            <div className="bg-[#0b0e14] border border-slate-800 rounded p-4 space-y-2">
              <h3 className="font-display text-base font-bold text-amber-400">
                1. Heat &amp; Heists
              </h3>
              <p>
                Optional Heists spawn mid-wave: crack the safe, carry the Loot Bag (-10% speed),
                or throw it with [R] toward the yellow Drop Van. Completing heists pays every
                crewmate equally and raises Shared Heat.
              </p>
              <p>
                Heat Tiers (25 / 50 / 75) increase cash drops (+10% / +20% / +35%) and enemy
                escalation. Reaching 100 Heat triggers a Lockdown Captain—defeat them to drop Heat
                back to 50. Bribe Heat down between waves in the Safehouse.
              </p>
            </div>
            <div className="bg-[#0b0e14] border border-slate-800 rounded p-4 space-y-2">
              <h3 className="font-display text-base font-bold text-sky-400">
                2. Businesses &amp; Crew Combos
              </h3>
              <p>
                Stand inside neighborhood businesses (Diner, Garage, Pawnshop, Speakeasy) for 6
                seconds to claim 60-second crew buffs. Contested zones pause capture until enemies
                are cleared.
              </p>
              <p>
                Combine crew statuses for bonus bursts and Crew Rush: Marked + Heavy Hit, Pinned +
                Melee, Oiled + Fire, and Shocked + Ricochet.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
