import React, { useState } from 'react';
import { Award, Check, Lock, Trophy, X } from 'lucide-react';
import {
  GLOSSARY,
  MAX_EQUIPPED_PERKS,
  MILESTONES,
  PERKS,
  PROPERTY_TYPES,
} from '../../game/realty/data';
import {
  calcCreditTerms,
  calcEMI,
  dateLabel,
  formatINR,
  getEffectiveLoanRate,
  getLocality,
} from '../../game/realty/engine';
import { isPerkUnlocked } from '../../game/realty/progression';
import type {
  ActiveEvent,
  EndSummary,
  Listing,
  PerkId,
  RealtyGameState,
  RealtyRushSaveState,
} from '../../game/realty/types';

const Shell: React.FC<{
  title: string;
  subtitle?: string;
  onClose?: () => void;
  maxW?: string;
  children: React.ReactNode;
}> = ({ title, subtitle, onClose, maxW = 'max-w-[520px]', children }) => (
  <div
    className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
    onClick={onClose}
  >
    <div
      className={`bg-white text-[#182026] w-full ${maxW} max-h-[90vh] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[#d6dad4] flex flex-col overflow-hidden`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-4 py-3 border-b border-[#e5e8e2] bg-[#f8f9f7] flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-black leading-tight">{title}</h2>
          {subtitle && <div className="text-[12px] text-[#52606d] mt-0.5">{subtitle}</div>}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg border border-[#d6dad4] bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="p-4 overflow-y-auto space-y-3">{children}</div>
    </div>
  </div>
);

export const BuyListingModal: React.FC<{
  game: RealtyGameState;
  listing: Listing;
  onConfirm: (downPct: number, tenureYears: number) => void;
  onClose: () => void;
}> = ({ game, listing, onConfirm, onClose }) => {
  const loc = getLocality(game, listing.localityId);
  const price = listing.negotiatedPrice ?? listing.askingPrice;
  const terms = calcCreditTerms(game);
  const rate = getEffectiveLoanRate(game);
  const [downPct, setDownPct] = useState<number>(game.noLoansAllowed ? 1 : terms.minDownPct);
  const [tenureYears, setTenureYears] = useState<number>(10);

  const effDown = game.noLoansAllowed ? 1 : downPct;
  const downAmt = Math.round(price * effDown);
  const stamp = Math.round(price * 0.03);
  const loanAmt = Math.max(0, price - downAmt);
  const emi = loanAmt > 0 ? calcEMI(loanAmt, rate, tenureYears * 12) : 0;
  const upfront = downAmt + stamp;
  const canAfford = game.cash >= upfront;

  return (
    <Shell
      title={`Buy ${listing.title}`}
      subtitle={`${PROPERTY_TYPES[listing.type].label} · ${loc.name} · ${listing.area} sq.ft`}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-2 text-[12.5px] tabular-nums">
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Purchase Price</div>
          <div className="text-[16px] font-black">{formatINR(price)}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Est. Fair Value</div>
          <div className="text-[16px] font-black text-[#0f766e]">{formatINR(listing.fairValue)}</div>
        </div>
      </div>

      {game.noLoansAllowed ? (
        <div className="p-2.5 rounded-xl bg-[#fef9eb] border border-[#ecd9a6] text-[12px] text-[#92620f] font-semibold">
          Cash Only scenario: 100% upfront payment required.
        </div>
      ) : (
        <div className="space-y-3 p-3 rounded-xl bg-[#f8f9f7] border border-[#d6dad4]">
          <div>
            <div className="flex justify-between text-[12.5px] font-semibold mb-1 tabular-nums">
              <span>Down Payment</span>
              <span>{Math.round(downPct * 100)}% ({formatINR(downAmt)})</span>
            </div>
            <input
              type="range"
              min={Math.round(terms.minDownPct * 100)}
              max={100}
              step={5}
              value={Math.round(downPct * 100)}
              onChange={(e) => setDownPct(Number(e.target.value) / 100)}
              className="w-full accent-[#0f766e]"
            />
          </div>
          {loanAmt > 0 && (
            <div>
              <div className="flex justify-between text-[12.5px] font-semibold mb-1 tabular-nums">
                <span>Loan Tenure ({(rate * 100).toFixed(2)}% p.a.)</span>
                <span>{tenureYears} yrs</span>
              </div>
              <input
                type="range"
                min={3}
                max={20}
                step={1}
                value={tenureYears}
                onChange={(e) => setTenureYears(Number(e.target.value))}
                className="w-full accent-[#0f766e]"
              />
            </div>
          )}
        </div>
      )}

      <div className="space-y-1 text-[13px] tabular-nums">
        <div className="flex justify-between">
          <span className="text-[#52606d]">Stamp Duty (3%)</span>
          <span>{formatINR(stamp)}</span>
        </div>
        <div className="flex justify-between font-bold">
          <span>Cash Needed Now</span>
          <span className={canAfford ? 'text-[#15803d]' : 'text-[#b91c1c]'}>{formatINR(upfront)}</span>
        </div>
        {loanAmt > 0 && (
          <div className="flex justify-between text-[#52606d]">
            <span>Monthly EMI ({formatINR(loanAmt)} loan)</span>
            <strong className="text-[#182026]">{formatINR(emi)}/mo</strong>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!canAfford}
        onClick={() => onConfirm(effDown, tenureYears)}
        className={`w-full py-3 rounded-xl font-bold text-[14px] ${
          canAfford
            ? 'bg-[#0f766e] hover:bg-[#0d655e] text-white cursor-pointer'
            : 'bg-[#e2e5df] text-[#6b7783] cursor-not-allowed'
        }`}
      >
        {canAfford ? 'Complete Purchase' : 'Not Enough Cash'}
      </button>
    </Shell>
  );
};

export const NegotiateModal: React.FC<{
  listing: Listing;
  onOffer: (amount: number) => void;
  onBuyNow: () => void;
  onClose: () => void;
}> = ({ listing, onOffer, onBuyNow, onClose }) => {
  const startOffer = Math.round((listing.askingPrice * 0.88) / 10000) * 10000;
  const [offer, setOffer] = useState<number>(startOffer);

  return (
    <Shell
      title="Negotiate Price"
      subtitle={listing.title}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-2 text-[12.5px] tabular-nums">
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Asking Price</div>
          <div className="text-[16px] font-black">{formatINR(listing.askingPrice)}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Rounds Left</div>
          <div className="text-[16px] font-black text-[#b45309]">{listing.sellerPatience}</div>
        </div>
      </div>

      {listing.lastCounter && (
        <div className="p-2.5 rounded-xl bg-[#fef9eb] border border-[#ecd9a6] text-[12.5px] text-[#92620f]">
          {listing.negotiatedPrice
            ? `Deal locked at ${formatINR(listing.negotiatedPrice)}!`
            : `Seller's last counter: ${formatINR(listing.lastCounter)}`}
        </div>
      )}

      {listing.negotiatedPrice ? (
        <button
          type="button"
          onClick={onBuyNow}
          className="w-full py-3 rounded-xl bg-[#15803d] text-white font-bold text-[14px] cursor-pointer"
        >
          Proceed to Buy ({formatINR(listing.negotiatedPrice)})
        </button>
      ) : (
        <>
          <div className="space-y-1.5">
            <div className="flex justify-between text-[13px] font-bold tabular-nums">
              <span>Your Offer</span>
              <span className="text-[#0f766e]">{formatINR(offer)}</span>
            </div>
            <input
              type="range"
              min={Math.round((listing.askingPrice * 0.7) / 10000) * 10000}
              max={listing.askingPrice}
              step={25000}
              value={offer}
              onChange={(e) => setOffer(Number(e.target.value))}
              className="w-full accent-[#0f766e]"
            />
          </div>
          <button
            type="button"
            disabled={listing.sellerPatience <= 0}
            onClick={() => onOffer(offer)}
            className="w-full py-3 rounded-xl bg-[#182026] text-white font-bold text-[14px] disabled:opacity-45 cursor-pointer"
          >
            Submit Offer
          </button>
        </>
      )}
    </Shell>
  );
};

export const EventModal: React.FC<{
  event: ActiveEvent;
  onChoose: (idx: number) => void;
}> = ({ event, onChoose }) => (
  <Shell title={event.title} subtitle={event.tag + ' Event'} maxW="max-w-[480px]">
    <p className="text-[13.5px] text-[#334155] leading-relaxed">{event.body}</p>
    <div className="space-y-2 pt-1">
      {event.choices.map((ch, idx) => (
        <button
          key={ch.label}
          type="button"
          onClick={() => onChoose(idx)}
          className="w-full p-3 rounded-xl border border-[#d6dad4] bg-[#f8f9f7] hover:bg-[#e6f4f1] hover:border-[#0f766e] text-left cursor-pointer transition-colors"
        >
          <div className="font-bold text-[13.5px] text-[#182026]">{ch.label}</div>
          <div className="text-[11.5px] text-[#52606d] mt-0.5">
            {ch.hint} · <span className="font-semibold text-[#0f766e]">{ch.effectText}</span>
          </div>
        </button>
      ))}
    </div>
  </Shell>
);

export const MilestonesModal: React.FC<{
  realtySave: RealtyRushSaveState;
  onTogglePerk: (id: PerkId) => void;
  onClose: () => void;
}> = ({ realtySave, onTogglePerk, onClose }) => (
  <Shell
    title="Milestones & Carry-Over Perks"
    subtitle={`${realtySave.unlockedMilestones.length}/${MILESTONES.length} badges unlocked · Synced to cloud`}
    onClose={onClose}
    maxW="max-w-[600px]"
  >
    <div className="space-y-2">
      <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-[#52606d] flex items-center gap-1.5">
        <Award className="w-4 h-4 text-[#b45309]" /> Perks (Equip {realtySave.equippedPerks.length}/{MAX_EQUIPPED_PERKS} for new runs)
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {PERKS.map((p) => {
          const unlocked = isPerkUnlocked(realtySave, p.id);
          const eq = realtySave.equippedPerks.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={!unlocked}
              onClick={() => onTogglePerk(p.id)}
              className={`p-2.5 rounded-xl border text-left ${
                !unlocked
                  ? 'bg-[#f4f5f2] border-[#e2e5df] opacity-60 cursor-not-allowed'
                  : eq
                    ? 'bg-[#fef9eb] border-[#d99b1e] cursor-pointer'
                    : 'bg-[#f8f9f7] border-[#d6dad4] cursor-pointer'
              }`}
            >
              <div className="flex justify-between items-center text-[13px] font-bold">
                <span>{p.label}</span>
                {!unlocked ? <Lock className="w-3.5 h-3.5 text-[#64748b]" /> : eq ? <Check className="w-4 h-4 text-[#b45309]" /> : null}
              </div>
              <div className="text-[11.5px] text-[#52606d] mt-0.5">{p.shortDesc}</div>
            </button>
          );
        })}
      </div>
    </div>

    <div className="space-y-2 pt-2 border-t border-[#e5e8e2]">
      <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-[#52606d] flex items-center gap-1.5">
        <Trophy className="w-4 h-4 text-[#0f766e]" /> All Badges
      </h3>
      <div className="space-y-1.5">
        {MILESTONES.map((m) => {
          const done = realtySave.unlockedMilestones.includes(m.id);
          return (
            <div
              key={m.id}
              className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                done ? 'bg-[#e6f4f1] border-[#0f766e]/40' : 'bg-[#f8f9f7] border-[#e2e5df]'
              }`}
            >
              <div>
                <div className="text-[13px] font-bold">{m.label}</div>
                <div className="text-[11.5px] text-[#52606d]">{m.desc}</div>
              </div>
              <span className={`text-[11px] font-bold shrink-0 ${done ? 'text-[#0f766e]' : 'text-[#64748b]'}`}>
                {done ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  </Shell>
);

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Shell title="How to Play Realty Rush" onClose={onClose} maxW="max-w-[520px]">
    <div className="space-y-2.5 text-[13px] text-[#334155] leading-relaxed">
      <p>
        <strong>1. Buy & Negotiate:</strong> Scout Market deals and bank auctions. Always try
        Negotiate before buying to push prices below asking.
      </p>
      <p>
        <strong>2. Develop Empty Plots:</strong> Buy cheap Highway or Township plots, then open
        Portfolio to construct Houses, Apartment Blocks, Shop Rows, or Commercial Towers.
      </p>
      <p>
        <strong>3. Pick Tenants Wisely:</strong> Vacant buildings receive 3 tenant offers.
        Deposits hit your cash immediately — pick Steady for safety or Premium for peak rent.
      </p>
      <p>
        <strong>4. Survive Cycles:</strong> Build cash buffers before Crashes, prepay high-rate
        loans, and avoid missing 3 consecutive EMIs (or the bank seizes the property).
      </p>
    </div>
    <div className="pt-2 border-t border-[#e5e8e2] grid grid-cols-1 sm:grid-cols-2 gap-2">
      {Object.entries(GLOSSARY).map(([term, def]) => (
        <div key={term} className="p-2 rounded-lg bg-[#f3f4f1] text-[11.5px]">
          <strong className="text-[#182026]">{term}:</strong>{' '}
          <span className="text-[#52606d]">{def}</span>
        </div>
      ))}
    </div>
  </Shell>
);

export const ConfirmModal: React.FC<{
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ title, body, confirmLabel, danger = false, onConfirm, onCancel }) => (
  <Shell title={title} onClose={onCancel} maxW="max-w-[400px]">
    <p className="text-[13.5px] text-[#334155] leading-relaxed">{body}</p>
    <div className="flex gap-2 justify-end pt-1">
      <button
        type="button"
        onClick={onCancel}
        className="px-4 py-2 rounded-xl border border-[#cfd5cd] bg-white text-[13px] font-semibold cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        className={`px-4 py-2 rounded-xl text-white text-[13px] font-bold cursor-pointer ${
          danger ? 'bg-[#b91c1c]' : 'bg-[#0f766e]'
        }`}
      >
        {confirmLabel}
      </button>
    </div>
  </Shell>
);

export const EndRunModal: React.FC<{
  summary: EndSummary;
  onPlayAgain: () => void;
  onBackTitle: () => void;
}> = ({ summary, onPlayAgain, onBackTitle }) => {
  const tone =
    summary.outcome === 'win'
      ? 'text-[#15803d]'
      : summary.outcome === 'bankrupt'
        ? 'text-[#b91c1c]'
        : 'text-[#b45309]';
  return (
    <Shell title={summary.title} subtitle={dateLabel(summary.monthsPlayed)} maxW="max-w-[480px]">
      <p className={`text-[14px] font-semibold ${tone}`}>{summary.reason}</p>
      <div className="grid grid-cols-2 gap-2 text-[12.5px] tabular-nums">
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Final Net Worth</div>
          <div className="text-[16px] font-black">{formatINR(summary.netWorth)}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Total Rent Collected</div>
          <div className="text-[16px] font-black text-[#0f766e]">{formatINR(summary.totalRentEarned)}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Plots Developed</div>
          <div className="text-[16px] font-black">{summary.plotsBuilt}</div>
        </div>
        <div className="p-2.5 rounded-xl bg-[#f3f4f1]">
          <div className="text-[11px] text-[#52606d]">Negotiation Savings</div>
          <div className="text-[16px] font-black text-[#15803d]">{formatINR(summary.negotiationSavings)}</div>
        </div>
      </div>
      {summary.newMilestones.length > 0 && (
        <div className="p-2.5 rounded-xl bg-[#fef9eb] border border-[#ecd9a6] text-[12px] text-[#92620f]">
          <strong>New Badges Unlocked:</strong>{' '}
          {summary.newMilestones
            .map((id) => MILESTONES.find((m) => m.id === id)?.label ?? id)
            .join(', ')}
        </div>
      )}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onBackTitle}
          className="flex-1 py-2.5 rounded-xl border border-[#cfd5cd] bg-white font-bold text-[13.5px] cursor-pointer"
        >
          Scenarios & Perks
        </button>
        <button
          type="button"
          onClick={onPlayAgain}
          className="flex-1 py-2.5 rounded-xl bg-[#0f766e] text-white font-bold text-[13.5px] cursor-pointer"
        >
          Play Again
        </button>
      </div>
    </Shell>
  );
};
