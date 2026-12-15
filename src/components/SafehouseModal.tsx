import React from 'react';
import { EVOLUTION_RECIPES, FAVOR_CATALOG, PASSIVES, WEAPONS } from '../shared/content';
import { FavorKind, GameState, PassiveId, ShopAction, WeaponId } from '../shared/types';

interface SafehouseModalProps {
  state: GameState;
  localPlayerId: string;
  errorMsg: string | null;
  onShopAction: (action: ShopAction) => void;
  onFavorChoice: (favorId: FavorKind) => void;
}

export const SafehouseModal: React.FC<SafehouseModalProps> = ({
  state,
  localPlayerId,
  errorMsg,
  onShopAction,
  onFavorChoice,
}) => {
  const player = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
  if (!player || state.phase !== 'safehouse') return null;

  const rerollCost = 15 + player.shopRerolls * 8;
  const bribeCost = 35 + state.wave * 4;

  return (
    <div className="fixed inset-0 z-30 bg-[#080b11] text-slate-100 flex flex-col p-5 md:p-8 overflow-y-auto">
      <div className="max-w-6xl w-full mx-auto space-y-5 my-auto">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              {state.waveSummaryText || `Wave ${state.wave} Cleared`}
            </p>
            <h1 className="font-display text-3xl font-bold text-white mt-0.5">
              SAFEHOUSE ARMORY · PREPARE FOR WAVE {state.wave + 1}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Your Cash</div>
              <div className="font-mono-num text-2xl font-bold text-amber-400">
                ${Math.round(player.cash)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Heat / Auto-Start</div>
              <div className="font-mono-num text-lg font-bold text-slate-200">
                {Math.round(state.heat)} Heat · {Math.ceil(state.safehouseTimer)}s
              </div>
            </div>
            <button
              type="button"
              onClick={() => onShopAction({ type: 'ready' })}
              className={`px-6 py-3 rounded font-display text-lg font-bold tracking-wide cursor-pointer whitespace-nowrap ${
                player.readyInSafehouse
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {player.readyInSafehouse ? 'Ready! (Waiting)' : `Launch Wave ${state.wave + 1}`}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-950 border border-red-500/70 text-red-200 px-4 py-2 rounded text-sm">
            {errorMsg}
          </div>
        )}

        {/* Mob Favor Selection after Waves 4 & 8 */}
        {player.pendingFavorChoices.length > 0 && (
          <div className="bg-[#111827] border border-sky-500/70 rounded-md p-4 space-y-2.5">
            <div className="text-sm font-bold text-sky-400">
              Syndicate Contact Favor Offer — Pick 1 Contract for Wave {state.wave + 1}:
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {player.pendingFavorChoices.map((fav) => (
                <button
                  key={fav.id}
                  type="button"
                  onClick={() => onFavorChoice(fav.id)}
                  className="p-3 bg-[#0b0e14] hover:bg-sky-950/60 border border-slate-700 hover:border-sky-400 rounded text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">{fav.title}</span>
                    <span className="font-mono-num text-xs font-bold text-amber-400">
                      +${FAVOR_CATALOG[fav.id].cashReward}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{fav.description}</p>
                  <p className="text-xs text-emerald-400 mt-1">{fav.buffLabel}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Shop Offers */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-slate-100">
                Black Market Deals
              </h2>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={state.heat <= 0 || player.cash < bribeCost}
                  onClick={() => onShopAction({ type: 'bribe_heat' })}
                  className="px-3.5 py-2 bg-[#161e2e] hover:bg-[#1f2a40] disabled:opacity-45 border border-sky-500/50 text-sky-300 text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                >
                  Bribe Precinct -20 Heat (${bribeCost})
                </button>
                <button
                  type="button"
                  disabled={player.cash < rerollCost}
                  onClick={() => onShopAction({ type: 'reroll' })}
                  className="px-3.5 py-2 bg-[#161e2e] hover:bg-[#1f2a40] disabled:opacity-45 border border-slate-700 text-slate-200 text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                >
                  Reroll (${rerollCost})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {player.shopOffers.map((offer) => {
                const isWeapon = offer.kind === 'weapon';
                const def = isWeapon
                  ? WEAPONS[offer.itemId as WeaponId]
                  : PASSIVES[offer.itemId as PassiveId];
                const evoHint = isWeapon
                  ? EVOLUTION_RECIPES.find((r) => r.weapon === offer.itemId)
                  : EVOLUTION_RECIPES.find((r) => r.passive === offer.itemId);

                return (
                  <div
                    key={offer.offerId}
                    className={`p-4 rounded-md border flex flex-col justify-between gap-3 ${
                      offer.sold
                        ? 'bg-[#0c1018] border-slate-900 opacity-45'
                        : offer.locked
                          ? 'bg-[#141b29] border-amber-500/80'
                          : 'bg-[#121722] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-amber-400 uppercase">
                            {isWeapon ? 'Weapon' : 'Passive Gear'}
                          </span>
                          <h3 className="font-display text-lg font-bold text-white">
                            {def.name}
                          </h3>
                        </div>
                        <span className="font-mono-num text-base font-bold text-amber-400">
                          ${offer.cost}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                        {def.description}
                      </p>
                      {evoHint && (
                        <p className="text-[11px] text-sky-400 mt-1.5">
                          Synergy: {WEAPONS[evoHint.weapon].name} L5 + {PASSIVES[evoHint.passive].name} → {WEAPONS[evoHint.result].name}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        disabled={offer.sold}
                        onClick={() => onShopAction({ type: 'lock', offerId: offer.offerId })}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 rounded cursor-pointer whitespace-nowrap"
                      >
                        {offer.locked ? 'Unlock' : 'Lock'}
                      </button>
                      <button
                        type="button"
                        disabled={offer.sold || player.cash < offer.cost}
                        onClick={() => onShopAction({ type: 'buy', offerId: offer.offerId })}
                        className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded cursor-pointer whitespace-nowrap"
                      >
                        {offer.sold ? 'Purchased' : 'Buy'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Current Loadout */}
          <div className="lg:col-span-4 space-y-4 bg-[#101520] border border-slate-800 rounded-md p-4">
            <div>
              <h3 className="font-display text-base font-bold text-slate-200 mb-2">
                Equipped Weapons ({player.weapons.length}/4)
              </h3>
              <div className="space-y-2">
                {player.weapons.map((w, idx) => (
                  <div
                    key={`${w.id}_${idx}`}
                    className="flex items-center justify-between gap-2 p-2.5 bg-[#0b0e14] border border-slate-800 rounded"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {WEAPONS[w.id].name}{' '}
                        <span className="font-mono-num text-xs text-amber-400">
                          L{w.level}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {WEAPONS[w.id].isEvolution ? 'EVOLVED' : WEAPONS[w.id].category}
                      </div>
                    </div>
                    {player.weapons.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onShopAction({ type: 'sell_weapon', slotIndex: idx })}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-red-950 border border-slate-700 hover:border-red-500 text-[11px] text-slate-300 rounded cursor-pointer"
                      >
                        Sell
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-display text-base font-bold text-slate-200 mb-2">
                Passive Items ({player.passives.length}/8)
              </h3>
              {player.passives.length === 0 ? (
                <p className="text-xs text-slate-500">No passive gear equipped yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {player.passives.map((p) => (
                    <span
                      key={p.id}
                      className="px-2 py-1 bg-[#0b0e14] border border-slate-800 rounded text-xs text-slate-200"
                    >
                      {PASSIVES[p.id].name}{' '}
                      {p.stacks > 1 ? <span className="text-amber-400">x{p.stacks}</span> : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
