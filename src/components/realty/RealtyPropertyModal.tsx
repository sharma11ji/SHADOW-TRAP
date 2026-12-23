import React, { useState } from 'react';
import {
  Building2,
  Hammer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { BUILD_PLANS, PROPERTY_TYPES, UPGRADES } from '../../game/realty/data';
import {
  calcCreditTerms,
  calcPropertyMaint,
  calcPropertyRentPotential,
  formatINR,
  getBuildCost,
  getBuildMonths,
  getLoanForProp,
  getLocality,
  getRepairCost,
  getUpgradeCost,
  getUpgradeMonths,
  getUpgradeTier,
} from '../../game/realty/engine';
import type { BuildPlanId, Property, RealtyGameState, UpgradeId } from '../../game/realty/types';

interface RealtyPropertyModalProps {
  game: RealtyGameState;
  prop: Property;
  onAcceptTenant: (propId: string, offerId: string) => void;
  onRefreshOffers: (propId: string) => void;
  onEvictTenant: (propId: string) => void;
  onStartBuild: (propId: string, planId: BuildPlanId) => void;
  onStartRenovation: (propId: string, action: 'repair' | UpgradeId) => void;
  onTakeTopUp: (propId: string, amount: number) => void;
  onRequestSell: (prop: Property) => void;
  onClose: () => void;
}

export const RealtyPropertyModal: React.FC<RealtyPropertyModalProps> = ({
  game,
  prop,
  onAcceptTenant,
  onRefreshOffers,
  onEvictTenant,
  onStartBuild,
  onStartRenovation,
  onTakeTopUp,
  onRequestSell,
  onClose,
}) => {
  const loc = getLocality(game, prop.localityId);
  const loan = getLoanForProp(game, prop.id);
  const maint = calcPropertyMaint(prop);
  const rentPot = calcPropertyRentPotential(game, prop);
  const repairCost = getRepairCost(game, prop);
  const terms = calcCreditTerms(game);
  const maxDebt = Math.round(prop.value * terms.maxLtv);
  const availTopUp = Math.max(0, maxDebt - (loan?.remaining ?? 0));
  const [topUpAmt, setTopUpAmt] = useState<number>(Math.round(availTopUp * 0.5));

  const compatUpgrades = UPGRADES.filter((u) => u.compatibleTypes.includes(prop.type));
  const brokerFee =
    prop.offersRefreshedMonth === game.month
      ? Math.max(8000, Math.round(rentPot * 0.25))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white text-[#182026] w-full max-w-[680px] max-h-[90vh] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-[#d6dad4]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-[#e5e8e2] bg-[#f8f9f7]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#e6f4f1] text-[#0f766e]">
                {PROPERTY_TYPES[prop.type].label}
              </span>
              <span className="text-[12px] text-[#52606d]">
                {loc.name} · {prop.area} sq.ft
              </span>
            </div>
            <h2 className="text-[18px] font-black leading-snug mt-0.5 truncate">{prop.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property details"
            className="p-1.5 rounded-lg border border-[#d6dad4] bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4">
          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
              <div className="text-[11px] text-[#52606d]">Market Value</div>
              <div className="text-[15px] font-black tabular-nums">{formatINR(prop.value)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
              <div className="text-[11px] text-[#52606d]">Condition</div>
              <div
                className={`text-[15px] font-black tabular-nums ${
                  prop.condition < 45 ? 'text-[#b91c1c]' : prop.condition < 72 ? 'text-[#b45309]' : 'text-[#15803d]'
                }`}
              >
                {Math.round(prop.condition)}%
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
              <div className="text-[11px] text-[#52606d]">Monthly Upkeep</div>
              <div className="text-[15px] font-black tabular-nums text-[#52606d]">
                {formatINR(maint, true)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
              <div className="text-[11px] text-[#52606d]">Rent Potential</div>
              <div className="text-[15px] font-black tabular-nums text-[#0f766e]">
                {formatINR(rentPot, true)}/mo
              </div>
            </div>
          </div>

          {/* Active job banner */}
          {prop.renovation && (
            <div className="p-3 rounded-xl bg-[#eff6ff] border border-[#bfdbfe] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Hammer className="w-4 h-4 text-[#1d4ed8] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#1e3a8a] truncate">
                    {prop.renovation.label}
                  </div>
                  <div className="text-[11.5px] text-[#1d4ed8]">
                    {prop.renovation.monthsLeft} of {prop.renovation.totalMonths} months left
                  </div>
                </div>
              </div>
              <div className="w-24 h-2 rounded-full bg-[#dbeafe] overflow-hidden shrink-0">
                <div
                  className="h-full bg-[#1d4ed8]"
                  style={{
                    width: `${Math.round(
                      ((prop.renovation.totalMonths - prop.renovation.monthsLeft) /
                        Math.max(1, prop.renovation.totalMonths)) *
                        100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* TENANT / 3-OFFER PICKER */}
          {prop.type !== 'plot' && !prop.renovation && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-bold flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#0f766e]" />
                  {prop.tenant ? 'Active Tenant' : 'Choose Tenant Offer (3 Applicants)'}
                </h3>
                {!prop.tenant && (
                  <button
                    type="button"
                    onClick={() => onRefreshOffers(prop.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#cfd5cd] bg-white hover:bg-[#f3f4f1] text-[12px] font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {brokerFee > 0 ? `Refresh (${formatINR(brokerFee, true)})` : 'Free Refresh'}
                  </button>
                )}
              </div>

              {prop.tenant ? (
                <div className="p-3 rounded-xl bg-[#f8f9f7] border border-[#d6dad4] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[14.5px]">{prop.tenant.name}</span>
                      <span className="text-[11px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#e6f4f1] text-[#0f766e]">
                        {prop.tenant.profile}
                      </span>
                      {prop.tenant.lateFlag && (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#fee2e2] text-[#b91c1c]">
                          Rent Late
                        </span>
                      )}
                    </div>
                    <div className="text-[12.5px] text-[#52606d] mt-1 tabular-nums">
                      Rent <strong className="text-[#182026]">{formatINR(prop.tenant.monthlyRent)}/mo</strong> ·
                      Deposit held <strong className="text-[#15803d]">{formatINR(prop.tenant.depositHeld)}</strong> ·{' '}
                      {prop.tenant.leaseMonthsLeft} mo left · Reliability {Math.round(prop.tenant.reliability * 100)}%
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEvictTenant(prop.id)}
                    className="px-3 py-1.5 rounded-lg border border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c] text-[12px] font-bold cursor-pointer shrink-0"
                  >
                    End Lease
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {prop.tenantOffers.map((offer) => {
                    const badgeColor =
                      offer.profile === 'premium'
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : offer.profile === 'steady'
                          ? 'bg-[#dcfce7] text-[#166534]'
                          : 'bg-[#e2e8f0] text-[#334155]';
                    return (
                      <div
                        key={offer.id}
                        className="p-3 rounded-xl border border-[#d6dad4] bg-[#f8f9f7] flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className={`text-[10.5px] font-bold uppercase px-1.5 py-0.5 rounded ${badgeColor}`}>
                              {offer.profile}
                            </span>
                            <span className="text-[11px] font-semibold text-[#52606d] tabular-nums">
                              {offer.leaseMonths} mo
                            </span>
                          </div>
                          <div className="font-bold text-[13.5px] mt-1.5 truncate">{offer.name}</div>
                          <div className="text-[11px] text-[#52606d]">{offer.trait}</div>
                          <div className="mt-2 space-y-0.5 text-[12px] tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-[#52606d]">Rent</span>
                              <strong className="text-[#0f766e]">{formatINR(offer.monthlyRent, true)}/mo</strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#52606d]">Deposit ({offer.depositMonths}m)</span>
                              <strong className="text-[#15803d]">+{formatINR(offer.depositAmount, true)}</strong>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[#52606d]">Reliability</span>
                              <strong>{Math.round(offer.reliability * 100)}%</strong>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAcceptTenant(prop.id, offer.id)}
                          className="w-full py-2 rounded-lg bg-[#0f766e] hover:bg-[#0d655e] text-white text-[12px] font-bold cursor-pointer"
                        >
                          Sign Offer
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* PLOT DEVELOPMENT */}
          {prop.type === 'plot' && (
            <section className="space-y-2.5">
              <h3 className="text-[14px] font-bold flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[#0f766e]" /> Develop This Plot
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BUILD_PLANS.map((plan) => {
                  const cost = getBuildCost(game, prop, plan.id);
                  const months = getBuildMonths(game, plan.id);
                  const estValue = Math.round((prop.value + cost) * plan.valueMult);
                  const canAfford = game.cash >= cost && !prop.renovation;
                  return (
                    <div
                      key={plan.id}
                      className="p-3 rounded-xl border border-[#d6dad4] bg-[#f8f9f7] flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[13.5px]">{plan.label}</span>
                          <span className="text-[11px] font-bold text-[#0f766e] tabular-nums">
                            {months} mo
                          </span>
                        </div>
                        <p className="text-[11.5px] text-[#52606d] mt-0.5 leading-snug">{plan.desc}</p>
                        <div className="mt-2 text-[12px] space-y-0.5 tabular-nums">
                          <div className="flex justify-between">
                            <span className="text-[#52606d]">Build Cost</span>
                            <strong>{formatINR(cost)}</strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[#52606d]">Est. Value</span>
                            <strong className="text-[#15803d]">{formatINR(estValue)}</strong>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onStartBuild(prop.id, plan.id)}
                        className={`w-full py-2 rounded-lg text-[12.5px] font-bold ${
                          canAfford
                            ? 'bg-[#0f766e] hover:bg-[#0d655e] text-white cursor-pointer'
                            : 'bg-[#e2e5df] text-[#6b7783] cursor-not-allowed'
                        }`}
                      >
                        {prop.renovation ? 'Busy' : game.cash < cost ? 'Need Cash' : 'Start Construction'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* REPAIR & TIERED UPGRADES */}
          {prop.type !== 'plot' && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-bold flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-[#b45309]" /> Repair & Tiered Upgrades
                </h3>
                {prop.condition < 98 && (
                  <button
                    type="button"
                    disabled={Boolean(prop.renovation) || game.cash < repairCost}
                    onClick={() => onStartRenovation(prop.id, 'repair')}
                    className="px-3 py-1 rounded-lg bg-[#182026] text-white text-[12px] font-bold disabled:opacity-45 cursor-pointer"
                  >
                    Repair to 100% ({formatINR(repairCost, true)})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {compatUpgrades.map((u) => {
                  const tier = getUpgradeTier(prop, u.id);
                  const maxed = tier >= u.maxTier;
                  const cost = maxed ? 0 : getUpgradeCost(game, prop, u.id);
                  const months = getUpgradeMonths(game, u.id);
                  const canDo = !maxed && !prop.renovation && game.cash >= cost;
                  return (
                    <div
                      key={u.id}
                      className="p-2.5 rounded-xl border border-[#d6dad4] bg-[#f8f9f7] flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-bold truncate">{u.label}</span>
                          <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-white border border-[#d6dad4] tabular-nums">
                            T{tier}/{u.maxTier}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#52606d] leading-snug mt-0.5">
                          +{Math.round(u.valueBonus * 100)}% val · +{Math.round(u.rentBonus * 100)}% rent · {months} mo
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canDo}
                        onClick={() => onStartRenovation(prop.id, u.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold shrink-0 tabular-nums ${
                          maxed
                            ? 'bg-[#dcfce7] text-[#166534] cursor-default'
                            : canDo
                              ? 'bg-[#0f766e] text-white cursor-pointer'
                              : 'bg-[#e2e5df] text-[#6b7783] cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'Maxed' : formatINR(cost, true)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Loan / Equity Top-up & Sell */}
          <section className="pt-2 border-t border-[#e5e8e2] space-y-2.5">
            {!game.noLoansAllowed && availTopUp >= 100000 && (
              <div className="p-3 rounded-xl bg-[#f8f9f7] border border-[#d6dad4] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-[12.5px]">
                  <span className="font-bold inline-flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-[#0f766e]" /> Equity Top-Up Loan
                  </span>
                  <div className="text-[11.5px] text-[#52606d] tabular-nums">
                    Available up to {formatINR(availTopUp)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={100000}
                    max={availTopUp}
                    step={50000}
                    value={Math.min(Math.max(100000, topUpAmt), availTopUp)}
                    onChange={(e) => setTopUpAmt(Number(e.target.value))}
                    className="w-28 accent-[#0f766e]"
                  />
                  <button
                    type="button"
                    onClick={() => onTakeTopUp(prop.id, Math.min(Math.max(100000, topUpAmt), availTopUp))}
                    className="px-3 py-1.5 rounded-lg bg-[#182026] text-white text-[12px] font-bold cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    Borrow {formatINR(Math.min(Math.max(100000, topUpAmt), availTopUp), true)}
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[12px] text-[#52606d] tabular-nums">
                {loan
                  ? `Loan remaining: ${formatINR(loan.remaining)} (${formatINR(loan.emi)}/mo)`
                  : 'Zero loan debt on this property'}
              </div>
              <button
                type="button"
                onClick={() => onRequestSell(prop)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#fca5a5] bg-[#fef2f2] text-[#b91c1c] text-[12.5px] font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Sell Property
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
