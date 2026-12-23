import {
  BUILD_PLAN_BY_ID,
  DIFFICULTIES,
  MARKET_PHASES,
  MAX_EQUIPPED_PERKS,
  MONTHS,
  PROPERTY_TYPES,
  SCENARIO_BY_ID,
  START_YEAR,
  TENANT_NAMES,
  UPGRADE_BY_ID,
  createLocalityDefs,
} from './data';
import type {
  ActiveEvent,
  AlertItem,
  BuildPlanId,
  CreditTerms,
  DifficultyId,
  Listing,
  Loan,
  Locality,
  MarketPhaseId,
  PerkId,
  Property,
  PropertyTypeId,
  RealtyGameState,
  ScenarioId,
  Tenant,
  TenantOffer,
  UpgradeId,
} from './types';

export type RngFn = () => number;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function rand(lo: number, hi: number, rng: RngFn = Math.random): number {
  return lo + rng() * (hi - lo);
}

export function randInt(lo: number, hi: number, rng: RngFn = Math.random): number {
  return Math.floor(rand(lo, hi + 1, rng));
}

export function pick<T>(arr: readonly T[], rng: RngFn = Math.random): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function formatINR(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '₹0';
  const neg = value < 0;
  const n = Math.abs(Math.round(value));
  const sign = neg ? '−' : '';
  if (n >= 10000000) {
    const cr = n / 10000000;
    return `${sign}₹${cr.toFixed(cr >= 100 ? 0 : cr >= 10 ? 1 : 2)} Cr`;
  }
  if (n >= 100000) {
    const l = n / 100000;
    return `${sign}₹${l.toFixed(l >= 10 ? 1 : compact ? 1 : 2)} L`;
  }
  if (compact && n >= 1000) {
    return `${sign}₹${(n / 1000).toFixed(0)}k`;
  }
  return `${sign}₹${n.toLocaleString('en-IN')}`;
}

export function dateLabel(monthIndex: number): string {
  const m = Math.max(0, Math.floor(monthIndex));
  return `${MONTHS[m % 12]} ${START_YEAR + Math.floor(m / 12)}`;
}

export function calcEMI(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12;
  if (r <= 0) return Math.round(principal / months);
  const f = Math.pow(1 + r, months);
  return Math.round((principal * r * f) / (f - 1));
}

export function hasPerk(s: RealtyGameState, id: PerkId): boolean {
  return s.equippedPerks.includes(id);
}

function nextId(s: RealtyGameState, prefix: string): string {
  s.seq += 1;
  return `${prefix}_${s.seq}`;
}

export function getLocality(s: RealtyGameState, id: string): Locality {
  return s.localities.find((l) => l.id === id) ?? s.localities[0];
}

export function getProperty(s: RealtyGameState, id: string): Property | undefined {
  return s.properties.find((p) => p.id === id);
}

export function getLoanForProp(s: RealtyGameState, propId: string): Loan | undefined {
  return s.loans.find((l) => l.propId === propId);
}

export function addAlert(
  s: RealtyGameState,
  text: string,
  kind: AlertItem['kind'] = 'info',
): void {
  s.alerts.unshift({ id: nextId(s, 'a'), month: s.month, text, kind });
  if (s.alerts.length > 24) s.alerts.length = 24;
}

export function getUpgradeTier(p: Property, id: UpgradeId): number {
  return p.upgrades[id] ?? 0;
}

export function getUpgradeCost(s: RealtyGameState, p: Property, upgradeId: UpgradeId): number {
  const def = UPGRADE_BY_ID[upgradeId];
  const curTier = getUpgradeTier(p, upgradeId);
  const tierMult = 1 + curTier * 0.45;
  const base = Math.max(def.minCost, p.value * def.costPct) * tierMult;
  const discount = hasPerk(s, 'builder_discount') ? 0.88 : 1;
  return Math.round(base * discount);
}

export function getUpgradeMonths(s: RealtyGameState, upgradeId: UpgradeId): number {
  const def = UPGRADE_BY_ID[upgradeId];
  return Math.max(1, def.months - (hasPerk(s, 'quick_contractor') ? 1 : 0));
}

export function getRepairCost(s: RealtyGameState, p: Property): number {
  const missing = Math.max(0, 100 - p.condition);
  const base = Math.max(25000, p.value * 0.0021 * missing);
  const discount = hasPerk(s, 'builder_discount') ? 0.88 : 1;
  return Math.round(base * discount);
}

export function getBuildCost(s: RealtyGameState, p: Property, planId: BuildPlanId): number {
  const plan = BUILD_PLAN_BY_ID[planId];
  const base = Math.max(plan.minCost, p.value * plan.costMult);
  const discount = hasPerk(s, 'builder_discount') ? 0.88 : 1;
  return Math.round(base * discount);
}

export function getBuildMonths(s: RealtyGameState, planId: BuildPlanId): number {
  const plan = BUILD_PLAN_BY_ID[planId];
  return Math.max(2, plan.months - (hasPerk(s, 'quick_contractor') ? 1 : 0));
}

export function calcPropertyRentPotential(s: RealtyGameState, p: Property): number {
  const td = PROPERTY_TYPES[p.type];
  const loc = getLocality(s, p.localityId);
  const phase = MARKET_PHASES[s.market.phase];
  const condFactor = 0.56 + (clamp(p.condition, 0, 100) / 100) * 0.54;
  let upgBonus = 0;
  for (const [uid, tier] of Object.entries(p.upgrades)) {
    const def = UPGRADE_BY_ID[uid as UpgradeId];
    if (def && tier) upgBonus += def.rentBonus * tier;
  }
  const perkMult = hasPerk(s, 'tenant_magnet') ? 1.1 : 1;
  const base = p.value * td.yieldMonthly * phase.rentMult * (0.78 + loc.demand * 0.34);
  return Math.round(base * condFactor * (1 + upgBonus) * perkMult);
}

export function calcPropertyMaint(p: Property): number {
  const td = PROPERTY_TYPES[p.type];
  const wearPenalty = p.condition < 50 ? 1.25 : 1;
  const solarLv = getUpgradeTier(p, 'solar');
  const solarCut = solarLv > 0 ? Math.max(0.75, 1 - solarLv * 0.1) : 1;
  return Math.round(p.value * td.maintRate * wearPenalty * solarCut);
}

export function calcTotalDebt(s: RealtyGameState): number {
  return s.loans.reduce((sum, l) => sum + Math.max(0, l.remaining), 0);
}

export function calcAssetsValue(s: RealtyGameState): number {
  return s.properties.reduce((sum, p) => sum + Math.max(0, p.value), 0);
}

export function calcNetWorth(s: RealtyGameState): number {
  return Math.round(s.cash + calcAssetsValue(s) - calcTotalDebt(s));
}

export function calcMonthlyRentTotal(s: RealtyGameState): number {
  return s.properties.reduce((sum, p) => sum + (p.tenant ? p.tenant.monthlyRent : 0), 0);
}

export function calcCreditTerms(s: RealtyGameState): CreditTerms {
  const sc = s.creditScore;
  const perkBonus = hasPerk(s, 'bankers_favorite') ? -0.005 : 0;
  if (sc >= 800) return { rateBonus: -0.011 + perkBonus, minDownPct: 0.2, maxLtv: 0.8, rating: 'Excellent' };
  if (sc >= 720) return { rateBonus: -0.004 + perkBonus, minDownPct: 0.25, maxLtv: 0.75, rating: 'Strong' };
  if (sc >= 640) return { rateBonus: 0.005 + perkBonus, minDownPct: 0.3, maxLtv: 0.7, rating: 'Fair' };
  if (sc >= 560) return { rateBonus: 0.017 + perkBonus, minDownPct: 0.4, maxLtv: 0.6, rating: 'Weak' };
  return { rateBonus: 0.03 + perkBonus, minDownPct: 0.5, maxLtv: 0.5, rating: 'Risky' };
}

export function getEffectiveLoanRate(s: RealtyGameState): number {
  const terms = calcCreditTerms(s);
  return clamp(s.market.baseInterestRate + terms.rateBonus, 0.068, 0.165);
}

function buildPropTitle(
  type: PropertyTypeId,
  locName: string,
  area: number,
  rng: RngFn = Math.random,
): string {
  const bhk = area < 700 ? '1BHK' : area < 1050 ? '2BHK' : '3BHK';
  if (type === 'flat') return `${bhk} Flat · ${locName}`;
  if (type === 'shop') return `${pick(['Corner', 'High-Street', 'Arcade', 'Main Road'], rng)} Shop · ${locName}`;
  if (type === 'house') return `${pick(['Villa', 'Duplex', 'Row House', 'Bungalow'], rng)} · ${locName}`;
  if (type === 'plot') return `${area} sq.ft Plot · ${locName}`;
  return `${pick(['Office', 'Plaza', 'Business Hub', 'Retail'], rng)} Bldg · ${locName}`;
}

export function generateTenantOffers(
  s: RealtyGameState,
  p: Property,
  rng: RngFn = Math.random,
): TenantOffer[] {
  const potential = Math.max(2500, calcPropertyRentPotential(s, p));
  const condFactor = clamp(p.condition / 100, 0.25, 1);
  const secLv = getUpgradeTier(p, 'security');
  const magBonus = hasPerk(s, 'tenant_magnet') ? 0.06 : 0;
  const usedNames = new Set<string>();
  const pickUniqueName = () => {
    for (let i = 0; i < 6; i++) {
      const n = pick(TENANT_NAMES, rng);
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return n;
      }
    }
    return pick(TENANT_NAMES, rng);
  };

  const steadyRent = Math.round(potential * rand(0.95, 1.03, rng));
  const premiumRent = Math.round(potential * rand(1.1, 1.2, rng));
  const budgetRent = Math.round(potential * rand(0.84, 0.94, rng));

  const steadyDepMonths = 2 + (secLv >= 1 ? 1 : 0);
  const premiumDepMonths = 3 + (secLv >= 2 ? 1 : 0);
  const budgetDepMonths = 1;

  return [
    {
      id: nextId(s, 'to'),
      name: pickUniqueName(),
      profile: 'steady',
      monthlyRent: steadyRent,
      depositMonths: steadyDepMonths,
      depositAmount: steadyRent * steadyDepMonths,
      reliability: clamp(0.82 + condFactor * 0.12 + magBonus + rand(-0.03, 0.03, rng), 0.72, 0.98),
      leaseMonths: 24,
      trait: 'Salaried / stable · Long lease',
    },
    {
      id: nextId(s, 'to'),
      name: pickUniqueName(),
      profile: 'premium',
      monthlyRent: premiumRent,
      depositMonths: premiumDepMonths,
      depositAmount: premiumRent * premiumDepMonths,
      reliability: clamp(0.68 + condFactor * 0.18 + magBonus + rand(-0.05, 0.06, rng), 0.58, 0.94),
      leaseMonths: pick([12, 18], rng),
      trait: 'High rent + bigger deposit',
    },
    {
      id: nextId(s, 'to'),
      name: pickUniqueName(),
      profile: 'budget',
      monthlyRent: budgetRent,
      depositMonths: budgetDepMonths,
      depositAmount: budgetRent * budgetDepMonths,
      reliability: clamp(0.48 + condFactor * 0.24 + magBonus + rand(-0.08, 0.08, rng), 0.4, 0.85),
      leaseMonths: 12,
      trait: 'Quick move-in · Lower deposit',
    },
  ];
}

export function refreshTenantOffers(
  s: RealtyGameState,
  propId: string,
  rng: RngFn = Math.random,
): { ok: boolean; msg: string } {
  const p = getProperty(s, propId);
  if (!p) return { ok: false, msg: 'Property not found.' };
  if (p.tenant) return { ok: false, msg: 'Property already has an active tenant.' };
  if (p.renovation?.kind === 'build') return { ok: false, msg: 'Wait for construction to finish first.' };

  const alreadyFreeThisMonth = p.offersRefreshedMonth === s.month;
  const brokerFee = alreadyFreeThisMonth ? Math.max(8000, Math.round(calcPropertyRentPotential(s, p) * 0.25)) : 0;
  if (brokerFee > 0 && s.cash < brokerFee) {
    return { ok: false, msg: `Need ${formatINR(brokerFee)} broker fee to find fresh applicants.` };
  }
  s.cash -= brokerFee;
  p.tenantOffers = generateTenantOffers(s, p, rng);
  p.offersRefreshedMonth = s.month;
  return {
    ok: true,
    msg: brokerFee > 0 ? `3 new offers loaded (broker fee ${formatINR(brokerFee)}).` : '3 new tenant offers arrived!',
  };
}

export function acceptTenantOffer(
  s: RealtyGameState,
  propId: string,
  offerId: string,
): { ok: boolean; msg: string } {
  const p = getProperty(s, propId);
  if (!p) return { ok: false, msg: 'Property not found.' };
  if (p.tenant) return { ok: false, msg: 'Already occupied.' };
  if (p.renovation?.kind === 'build') return { ok: false, msg: 'Construction is still underway.' };
  const offer = p.tenantOffers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, msg: 'Tenant offer expired.' };

  const tenant: Tenant = {
    name: offer.name,
    profile: offer.profile,
    reliability: offer.reliability,
    monthlyRent: offer.monthlyRent,
    depositHeld: offer.depositAmount,
    leaseMonthsLeft: offer.leaseMonths,
    leaseTotalMonths: offer.leaseMonths,
    missedMonths: 0,
    lateFlag: false,
  };
  p.tenant = tenant;
  p.listedForRent = true;
  p.tenantOffers = [];
  s.cash += offer.depositAmount;
  s.lastCashDelta += offer.depositAmount;
  addAlert(
    s,
    `Signed ${offer.name} on ${p.title}: ${formatINR(offer.monthlyRent)}/mo (+${formatINR(offer.depositAmount)} deposit).`,
    'good',
  );
  return { ok: true, msg: `Welcome ${offer.name}! Deposit ${formatINR(offer.depositAmount)} credited.` };
}

export function evictTenant(
  s: RealtyGameState,
  propId: string,
  rng: RngFn = Math.random,
): { ok: boolean; msg: string } {
  const p = getProperty(s, propId);
  if (!p || !p.tenant) return { ok: false, msg: 'No tenant to remove.' };
  const t = p.tenant;
  // Keep 60% deposit if late/missed, otherwise refund 100%
  const kept = t.missedMonths > 0 || t.lateFlag ? Math.round(t.depositHeld * 0.6) : 0;
  const refund = Math.max(0, t.depositHeld - kept);
  s.cash -= refund;
  s.lastCashDelta -= refund;
  p.tenant = null;
  p.tenantOffers = generateTenantOffers(s, p, rng);
  p.offersRefreshedMonth = s.month;
  if (kept > 0) {
    addAlert(s, `Ended ${t.name}'s lease on ${p.title}. Kept ${formatINR(kept)} from deposit.`, 'warn');
    return { ok: true, msg: `Lease ended. Refunded ${formatINR(refund)}, kept ${formatINR(kept)}.` };
  }
  addAlert(s, `Ended ${t.name}'s lease on ${p.title}. Refunded ${formatINR(refund)} deposit.`, 'info');
  return { ok: true, msg: `Lease ended cleanly. Refunded ${formatINR(refund)}.` };
}

export function generateListing(
  s: RealtyGameState,
  forcedTag?: Listing['tag'],
  forcedLocId?: string,
  rng: RngFn = Math.random,
): Listing {
  const loc = forcedLocId ? getLocality(s, forcedLocId) : pick(s.localities, rng);
  const typeRoll = rng();
  const typeId: PropertyTypeId =
    typeRoll < 0.34 ? 'flat' : typeRoll < 0.56 ? 'shop' : typeRoll < 0.74 ? 'house' : typeRoll < 0.89 ? 'plot' : 'commercial';
  const td = PROPERTY_TYPES[typeId];
  const area = Math.round(rand(td.minArea, td.maxArea, rng) / 10) * 10;
  const fairValue = Math.round(area * td.basePriceSqFt * loc.priceIndex * s.market.index * rand(0.92, 1.09, rng));

  const tag: Listing['tag'] =
    forcedTag ??
    (rng() < 0.24 ? 'deal' : rng() < 0.4 ? 'auction' : rng() < 0.54 ? 'risky' : 'normal');
  const priceMult =
    tag === 'auction'
      ? rand(0.75, 0.89, rng)
      : tag === 'deal'
        ? rand(0.84, 0.94, rng)
        : tag === 'risky'
          ? rand(0.79, 0.95, rng)
          : rand(0.97, 1.15, rng);

  const condition =
    tag === 'auction'
      ? randInt(40, 70, rng)
      : tag === 'risky'
        ? randInt(32, 62, rng)
        : randInt(58, 92, rng);

  const hiddenDefect = tag === 'risky' ? rng() < 0.68 : tag === 'auction' ? rng() < 0.3 : rng() < 0.08;
  const askingPrice = Math.max(450000, Math.round((fairValue * priceMult) / 10000) * 10000);
  const phaseFloor = MARKET_PHASES[s.market.phase].floorBias;
  const sellerFloor = Math.round(askingPrice * clamp(phaseFloor - rand(0.01, 0.08, rng), 0.78, 0.96));

  return {
    id: nextId(s, 'ls'),
    title: buildPropTitle(typeId, loc.name, area, rng),
    type: typeId,
    localityId: loc.id,
    area,
    fairValue,
    askingPrice,
    condition,
    tag,
    hiddenDefect,
    monthsOnMarket: 0,
    sellerPatience: tag === 'auction' ? 2 : 3,
    sellerFloor,
    lastCounter: null,
    negotiatedPrice: null,
    roundsUsed: 0,
  };
}

export function refreshListings(
  s: RealtyGameState,
  targetCount = 8,
  rng: RngFn = Math.random,
): void {
  while (s.listings.length < targetCount) {
    s.listings.push(generateListing(s, undefined, undefined, rng));
  }
}

export function negotiateListing(
  s: RealtyGameState,
  listingId: string,
  offerPrice: number,
  rng: RngFn = Math.random,
): { ok: boolean; status: 'accepted' | 'counter' | 'rejected' | 'error'; msg: string; price?: number } {
  const ls = s.listings.find((l) => l.id === listingId);
  if (!ls) return { ok: false, status: 'error', msg: 'Listing no longer available.' };
  const offer = Math.round(offerPrice);
  if (!Number.isFinite(offer) || offer <= 0) return { ok: false, status: 'error', msg: 'Enter a valid offer.' };
  if (ls.sellerPatience <= 0) return { ok: false, status: 'rejected', msg: 'Seller refused further offers.' };

  const perkBonus = hasPerk(s, 'silver_tongue') ? 0.95 : 1;
  const effFloor = Math.round(ls.sellerFloor * perkBonus);
  ls.roundsUsed += 1;

  if (offer >= ls.askingPrice || offer >= effFloor) {
    const agreed = Math.min(offer, ls.askingPrice);
    const saved = Math.max(0, ls.askingPrice - agreed);
    ls.negotiatedPrice = agreed;
    ls.lastCounter = agreed;
    s.stats.dealsNegotiated += 1;
    s.stats.negotiationSavings += saved;
    addAlert(s, `Seller accepted ${formatINR(agreed)} for ${ls.title} (saved ${formatINR(saved)}).`, 'good');
    return {
      ok: true,
      status: 'accepted',
      price: agreed,
      msg: `Accepted at ${formatINR(agreed)}! You saved ${formatINR(saved)}.`,
    };
  }

  ls.sellerPatience -= 1;
  if (ls.sellerPatience <= 0 || offer < effFloor * 0.78) {
    ls.sellerPatience = 0;
    return { ok: false, status: 'rejected', msg: `Offer too low. Seller walked away from negotiation.` };
  }

  const counter = Math.round(((effFloor + ls.askingPrice * (hasPerk(s, 'silver_tongue') ? 0.42 : 0.55)) / 1.55) / 10000) * 10000;
  ls.lastCounter = Math.max(effFloor, Math.min(ls.askingPrice, counter));
  return {
    ok: true,
    status: 'counter',
    price: ls.lastCounter,
    msg: `Seller countered at ${formatINR(ls.lastCounter)}. (${ls.sellerPatience} rounds left)`,
  };
}

export function buyListing(
  s: RealtyGameState,
  listingId: string,
  downPct: number,
  tenureYears: number,
  rng: RngFn = Math.random,
): { ok: boolean; msg: string; propId?: string } {
  const idx = s.listings.findIndex((l) => l.id === listingId);
  if (idx < 0) return { ok: false, msg: 'Listing no longer available.' };
  const ls = s.listings[idx];
  const price = ls.negotiatedPrice ?? ls.askingPrice;
  const terms = calcCreditTerms(s);
  const effectiveDownPct = s.noLoansAllowed ? 1 : clamp(downPct, terms.minDownPct, 1);
  const downPay = Math.round(price * effectiveDownPct);
  const loanAmt = Math.max(0, price - downPay);
  const stampDuty = Math.round(price * 0.03);
  const totalUpfront = downPay + stampDuty;

  if (s.cash < totalUpfront) {
    return { ok: false, msg: `Need ${formatINR(totalUpfront)} upfront (incl. 3% stamp duty).` };
  }

  s.cash -= totalUpfront;
  const prop: Property = {
    id: nextId(s, 'p'),
    title: ls.title,
    type: ls.type,
    localityId: ls.localityId,
    area: ls.area,
    purchasePrice: price,
    value: Math.round(ls.fairValue * rand(0.97, 1.03, rng)),
    condition: ls.condition,
    upgrades: {},
    listedForRent: ls.type !== 'plot',
    tenant: null,
    tenantOffers: [],
    offersRefreshedMonth: -1,
    renovation: null,
    monthsOwned: 0,
    totalRentEarned: 0,
    totalMaintPaid: 0,
    hiddenDefect: ls.hiddenDefect,
    defectExposed: false,
  };

  if (prop.type !== 'plot') {
    prop.tenantOffers = generateTenantOffers(s, prop, rng);
    prop.offersRefreshedMonth = s.month;
  }

  s.properties.push(prop);
  s.listings.splice(idx, 1);

  if (loanAmt > 0 && !s.noLoansAllowed) {
    const rate = getEffectiveLoanRate(s);
    const months = clamp(Math.round(tenureYears * 12), 24, 240);
    s.loans.push({
      id: nextId(s, 'ln'),
      propId: prop.id,
      propTitle: prop.title,
      principal: loanAmt,
      remaining: loanAmt,
      annualRate: rate,
      emi: calcEMI(loanAmt, rate, months),
      tenureMonths: months,
      monthsLeft: months,
      missedCount: 0,
    });
    s.creditScore = clamp(s.creditScore + 3, 300, 900);
  }

  addAlert(
    s,
    `Bought ${prop.title} for ${formatINR(price)}${loanAmt > 0 ? ` (Loan ${formatINR(loanAmt)})` : ' (All Cash)'}.`,
    'good',
  );
  return { ok: true, msg: `Purchased ${prop.title}! Pick a tenant offer inside Portfolio.`, propId: prop.id };
}

export function sellProperty(
  s: RealtyGameState,
  propId: string,
): { ok: boolean; msg: string } {
  const idx = s.properties.findIndex((p) => p.id === propId);
  if (idx < 0) return { ok: false, msg: 'Property not found.' };
  const p = s.properties[idx];
  const loan = getLoanForProp(s, p.id);
  const sellingCost = Math.round(p.value * 0.025);
  const depositRefund = p.tenant ? p.tenant.depositHeld : 0;
  const payoff = loan ? loan.remaining : 0;
  const netProceeds = Math.round(p.value - sellingCost - payoff - depositRefund);

  s.cash += netProceeds;
  s.lastCashDelta += netProceeds;
  if (loan) s.loans = s.loans.filter((l) => l.id !== loan.id);
  s.properties.splice(idx, 1);
  s.stats.propertiesSold += 1;

  addAlert(s, `Sold ${p.title}. Net cash received: ${formatINR(netProceeds)}.`, netProceeds >= 0 ? 'good' : 'warn');
  return { ok: true, msg: `Sold ${p.title} for net ${formatINR(netProceeds)}.` };
}

export function startPlotConstruction(
  s: RealtyGameState,
  propId: string,
  planId: BuildPlanId,
): { ok: boolean; msg: string } {
  const p = getProperty(s, propId);
  if (!p) return { ok: false, msg: 'Property not found.' };
  if (p.type !== 'plot') return { ok: false, msg: 'Only empty plots can be developed.' };
  if (p.renovation) return { ok: false, msg: 'Work is already underway on this plot.' };

  const plan = BUILD_PLAN_BY_ID[planId];
  const cost = getBuildCost(s, p, planId);
  const months = getBuildMonths(s, planId);
  if (s.cash < cost) return { ok: false, msg: `Need ${formatINR(cost)} to start construction.` };

  s.cash -= cost;
  s.lastCashDelta -= cost;
  p.renovation = {
    kind: 'build',
    buildPlanId: planId,
    label: `Building ${plan.label}`,
    monthsLeft: months,
    totalMonths: months,
    cost,
  };
  p.listedForRent = false;
  p.tenant = null;
  p.tenantOffers = [];
  addAlert(s, `Started building ${plan.label} on ${p.title} (${months} mo, ${formatINR(cost)}).`, 'info');
  return { ok: true, msg: `Construction started: ${plan.label} (${months} mo).` };
}

export function startRenovation(
  s: RealtyGameState,
  propId: string,
  action: 'repair' | UpgradeId,
): { ok: boolean; msg: string } {
  const p = getProperty(s, propId);
  if (!p) return { ok: false, msg: 'Property not found.' };
  if (p.renovation) return { ok: false, msg: 'A renovation or build job is already running.' };

  if (action === 'repair') {
    if (p.condition >= 98) return { ok: false, msg: 'Property is already in top condition.' };
    const cost = getRepairCost(s, p);
    if (s.cash < cost) return { ok: false, msg: `Need ${formatINR(cost)} for full repair.` };
    s.cash -= cost;
    s.lastCashDelta -= cost;
    p.renovation = {
      kind: 'repair',
      label: 'Full Repair & Refurbish',
      monthsLeft: 1,
      totalMonths: 1,
      cost,
    };
    addAlert(s, `Scheduled full repair on ${p.title} (${formatINR(cost)}).`, 'info');
    return { ok: true, msg: `Repair underway (1 month).` };
  }

  const def = UPGRADE_BY_ID[action];
  if (!def.compatibleTypes.includes(p.type)) {
    return { ok: false, msg: `${def.label} is not available for ${PROPERTY_TYPES[p.type].label}.` };
  }
  const curTier = getUpgradeTier(p, action);
  if (curTier >= def.maxTier) return { ok: false, msg: `${def.label} is already maxed out (Tier ${def.maxTier}).` };

  const cost = getUpgradeCost(s, p, action);
  const months = getUpgradeMonths(s, action);
  if (s.cash < cost) return { ok: false, msg: `Need ${formatINR(cost)} for ${def.label} T${curTier + 1}.` };

  s.cash -= cost;
  s.lastCashDelta -= cost;
  p.renovation = {
    kind: 'upgrade',
    upgradeId: action,
    label: `${def.label} (T${curTier + 1})`,
    monthsLeft: months,
    totalMonths: months,
    cost,
  };
  addAlert(s, `Started ${def.label} Tier ${curTier + 1} on ${p.title} (${months} mo).`, 'info');
  return { ok: true, msg: `${def.label} Tier ${curTier + 1} started (${months} mo).` };
}

export function prepayLoan(
  s: RealtyGameState,
  loanId: string,
  amount: number,
): { ok: boolean; msg: string } {
  const ln = s.loans.find((l) => l.id === loanId);
  if (!ln) return { ok: false, msg: 'Loan not found.' };
  const pay = Math.min(Math.round(amount), ln.remaining);
  if (pay <= 0) return { ok: false, msg: 'Enter a valid prepayment amount.' };
  if (s.cash < pay) return { ok: false, msg: 'Not enough cash for this prepayment.' };

  s.cash -= pay;
  s.lastCashDelta -= pay;
  ln.remaining -= pay;
  if (ln.remaining <= 1000) {
    s.loans = s.loans.filter((l) => l.id !== ln.id);
    s.creditScore = clamp(s.creditScore + 18, 300, 900);
    addAlert(s, `Closed loan on ${ln.propTitle}! Credit +18.`, 'good');
    return { ok: true, msg: `Loan fully paid off! Credit score +18.` };
  }
  ln.emi = calcEMI(ln.remaining, ln.annualRate, Math.max(12, ln.monthsLeft));
  s.creditScore = clamp(s.creditScore + 5, 300, 900);
  return { ok: true, msg: `Prepaid ${formatINR(pay)}. New EMI: ${formatINR(ln.emi)}/mo.` };
}

export function takeTopUpLoan(
  s: RealtyGameState,
  propId: string,
  amount: number,
): { ok: boolean; msg: string } {
  if (s.noLoansAllowed) return { ok: false, msg: 'Loans are disabled in Cash Only scenario.' };
  const p = getProperty(s, propId);
  if (!p) return { ok: false, msg: 'Property not found.' };
  const existing = getLoanForProp(s, propId);
  const terms = calcCreditTerms(s);
  const maxDebt = Math.round(p.value * terms.maxLtv);
  const available = Math.max(0, maxDebt - (existing?.remaining ?? 0));
  const req = Math.round(amount);
  if (req <= 0 || req > available) {
    return { ok: false, msg: `Max available equity top-up is ${formatINR(available)}.` };
  }

  const rate = getEffectiveLoanRate(s);
  if (existing) {
    existing.remaining += req;
    existing.principal += req;
    existing.monthsLeft = Math.max(existing.monthsLeft, 84);
    existing.emi = calcEMI(existing.remaining, rate, existing.monthsLeft);
    existing.annualRate = rate;
  } else {
    const months = 120;
    s.loans.push({
      id: nextId(s, 'ln'),
      propId: p.id,
      propTitle: p.title,
      principal: req,
      remaining: req,
      annualRate: rate,
      emi: calcEMI(req, rate, months),
      tenureMonths: months,
      monthsLeft: months,
      missedCount: 0,
    });
  }
  s.cash += req;
  s.lastCashDelta += req;
  addAlert(s, `Drew ${formatINR(req)} equity loan against ${p.title}.`, 'info');
  return { ok: true, msg: `Credited ${formatINR(req)} equity loan.` };
}

export function createNewGame(opts: {
  difficulty?: DifficultyId;
  scenarioId?: ScenarioId;
  equippedPerks?: PerkId[];
  rng?: RngFn;
} = {}): RealtyGameState {
  const rng = opts.rng ?? Math.random;
  const diffId: DifficultyId = opts.difficulty && DIFFICULTIES[opts.difficulty] ? opts.difficulty : 'normal';
  const cfg = DIFFICULTIES[diffId];
  const scenarioId: ScenarioId = opts.scenarioId && SCENARIO_BY_ID[opts.scenarioId] ? opts.scenarioId : 'classic';
  const sc = SCENARIO_BY_ID[scenarioId];
  const perks = Array.from(new Set(opts.equippedPerks ?? [])).slice(0, MAX_EQUIPPED_PERKS);

  const startPhase: MarketPhaseId = sc.startInCrash ? 'crash' : 'normal';
  const startCash =
    cfg.cash +
    (sc.startingCashDelta ?? 0) +
    (perks.includes('seed_investor') ? 400000 : 0);

  const localities = createLocalityDefs();
  const s: RealtyGameState = {
    version: 2,
    difficulty: diffId,
    scenarioId,
    equippedPerks: perks,
    month: 0,
    maxMonths: sc.maxMonths,
    targetNetWorth: sc.id === 'classic' ? cfg.target : sc.targetNetWorth,
    minMonthlyRent: sc.minMonthlyRent ?? 0,
    noLoansAllowed: Boolean(sc.noLoansAllowed),
    cash: startCash,
    creditScore: 710 + (perks.includes('bankers_favorite') ? 25 : 0),
    speed: 0,
    seq: 10,
    market: {
      phase: startPhase,
      monthsInPhase: 0,
      phaseDuration: sc.startInCrash ? 7 : 16,
      index: 1.0,
      baseInterestRate: MARKET_PHASES[startPhase].rate,
      taxMultiplier: 1.0,
      history: [1.0],
    },
    localities,
    properties: [],
    loans: [],
    listings: [],
    rivals: [
      {
        id: 'vikram',
        name: 'Vikram Builders',
        style: 'Aggressive flips',
        cash: 3200000,
        propertiesValue: 3800000,
        propCount: 1,
        color: '#b45309',
        riskBias: 0.72,
        lastAction: 'Scouting undervalued auctions.',
      },
      {
        id: 'meera',
        name: 'Meera Estates',
        style: 'High-yield rentals',
        cash: 2800000,
        propertiesValue: 4100000,
        propCount: 2,
        color: '#0f766e',
        riskBias: 0.45,
        lastAction: 'Holding steady flat leases.',
      },
      {
        id: 'apex',
        name: 'Apex Capital',
        style: 'Commercial giants',
        cash: 4500000,
        propertiesValue: 4900000,
        propCount: 1,
        color: '#1d4ed8',
        riskBias: 0.58,
        lastAction: 'Evaluating IT Hub offices.',
      },
    ],
    alerts: [],
    pendingEvent: null,
    lastRentIncome: 0,
    lastExpenses: 0,
    lastEmiPaid: 0,
    lastCashDelta: 0,
    netWorthHistory: [],
    stats: {
      totalRentEarned: 0,
      plotsBuilt: 0,
      upgradesDone: 0,
      dealsNegotiated: 0,
      negotiationSavings: 0,
      eventsResolved: 0,
      cleanRentMonths: 0,
      survivedCrash: false,
      seizedCount: 0,
      propertiesSold: 0,
    },
    ended: false,
    endSummary: null,
  };

  if (sc.startWithTwoPlots) {
    const plot1: Property = {
      id: nextId(s, 'p'),
      title: '1400 sq.ft Plot · Highway Belt',
      type: 'plot',
      localityId: 'highway',
      area: 1400,
      purchasePrice: 2200000,
      value: 2350000,
      condition: 95,
      upgrades: {},
      listedForRent: false,
      tenant: null,
      tenantOffers: [],
      offersRefreshedMonth: -1,
      renovation: null,
      monthsOwned: 0,
      totalRentEarned: 0,
      totalMaintPaid: 0,
      hiddenDefect: false,
      defectExposed: false,
    };
    const plot2: Property = {
      id: nextId(s, 'p'),
      title: '1200 sq.ft Plot · New Township',
      type: 'plot',
      localityId: 'township',
      area: 1200,
      purchasePrice: 2650000,
      value: 2800000,
      condition: 95,
      upgrades: {},
      listedForRent: false,
      tenant: null,
      tenantOffers: [],
      offersRefreshedMonth: -1,
      renovation: null,
      monthsOwned: 0,
      totalRentEarned: 0,
      totalMaintPaid: 0,
      hiddenDefect: false,
      defectExposed: false,
    };
    s.properties.push(plot1, plot2);
    addAlert(s, 'Land Rush started! Open Portfolio to build houses, flats, or shops on your plots.', 'info');
  } else {
    const starter: Property = {
      id: nextId(s, 'p'),
      title: '1BHK Starter Flat · Old City',
      type: 'flat',
      localityId: 'old_city',
      area: 620,
      purchasePrice: 1850000,
      value: 1920000,
      condition: 76,
      upgrades: {},
      listedForRent: true,
      tenant: null,
      tenantOffers: [],
      offersRefreshedMonth: 0,
      renovation: null,
      monthsOwned: 0,
      totalRentEarned: 0,
      totalMaintPaid: 0,
      hiddenDefect: false,
      defectExposed: false,
    };
    const starterRent = Math.round(calcPropertyRentPotential(s, starter) * 0.98);
    starter.tenant = {
      name: 'Rohan Kulkarni',
      profile: 'steady',
      reliability: 0.88,
      monthlyRent: starterRent,
      depositHeld: starterRent * 2,
      leaseMonthsLeft: 18,
      leaseTotalMonths: 18,
      missedMonths: 0,
      lateFlag: false,
    };
    s.properties.push(starter);

    if (cfg.starterLoan > 0 && !s.noLoansAllowed) {
      const rate = getEffectiveLoanRate(s);
      s.loans.push({
        id: nextId(s, 'ln'),
        propId: starter.id,
        propTitle: starter.title,
        principal: cfg.starterLoan,
        remaining: cfg.starterLoan,
        annualRate: rate,
        emi: calcEMI(cfg.starterLoan, rate, 120),
        tenureMonths: 120,
        monthsLeft: 120,
        missedCount: 0,
      });
    }
    addAlert(s, `Welcome! ${sc.label} started. Target: ${formatINR(s.targetNetWorth)}.`, 'info');
  }

  refreshListings(s, 8, rng);
  s.netWorthHistory.push(calcNetWorth(s));
  return s;
}

function advanceMarketCycle(s: RealtyGameState, rng: RngFn): void {
  const m = s.market;
  m.monthsInPhase += 1;
  if (m.monthsInPhase >= m.phaseDuration) {
    const prev = m.phase;
    let next: MarketPhaseId = 'normal';
    if (m.phase === 'boom') next = rng() < 0.68 ? 'normal' : 'slowdown';
    else if (m.phase === 'normal') {
      const r = rng();
      next = r < 0.34 ? 'boom' : r < 0.78 ? 'slowdown' : 'crash';
    } else if (m.phase === 'slowdown') {
      const r = rng();
      next = r < 0.56 ? 'normal' : r < 0.84 ? 'crash' : 'boom';
    } else {
      next = rng() < 0.76 ? 'normal' : 'slowdown';
      s.stats.survivedCrash = true;
    }
    m.phase = next;
    m.monthsInPhase = 0;
    const pdef = MARKET_PHASES[next];
    m.phaseDuration = randInt(pdef.minM, pdef.maxM, rng);
    m.baseInterestRate = pdef.rate;
    addAlert(s, `Market shifted: ${MARKET_PHASES[prev].label} → ${pdef.label}.`, next === 'boom' ? 'good' : next === 'crash' ? 'bad' : 'warn');
  }

  const sev = m.phase === 'crash' ? DIFFICULTIES[s.difficulty].crashSeverity : 1;
  const move = MARKET_PHASES[m.phase].monthlyApp * sev + rand(-0.004, 0.004, rng);
  m.index = clamp(m.index * (1 + move), 0.62, 3.6);
  m.history.push(Number(m.index.toFixed(4)));
  if (m.history.length > 60) m.history.shift();
}

function stepRivals(s: RealtyGameState, rng: RngFn): void {
  const rs = DIFFICULTIES[s.difficulty].rivalSpeed;
  const mApp = MARKET_PHASES[s.market.phase].monthlyApp;
  for (const r of s.rivals) {
    r.propertiesValue = Math.round(r.propertiesValue * (1 + mApp + rand(0.001, 0.004, rng)));
    r.cash += Math.round(r.propertiesValue * 0.0045 * rs);

    if (s.listings.length > 3 && rng() < 0.16 * rs) {
      const candIdx = s.listings.findIndex(
        (l) => l.askingPrice * 0.9 <= r.cash && (l.tag === 'deal' || l.tag === 'auction' || rng() < r.riskBias),
      );
      if (candIdx >= 0) {
        const picked = s.listings.splice(candIdx, 1)[0];
        r.cash -= Math.round(picked.askingPrice * 0.92);
        r.propertiesValue += picked.fairValue;
        r.propCount += 1;
        r.lastAction = `Snapped up ${picked.title}.`;
        addAlert(s, `${r.name} bought ${picked.title} off the market.`, 'warn');
      }
    }
  }
}

function maybeTriggerEvent(s: RealtyGameState, rng: RngFn): void {
  if (s.pendingEvent || s.month < 2) return;
  const chance = DIFFICULTIES[s.difficulty].eventChance;
  if (rng() > chance) return;

  const built = s.properties.filter((p) => p.type !== 'plot');
  const plots = s.properties.filter((p) => p.type === 'plot');
  const roll = rng();

  let ev: ActiveEvent;
  if (roll < 0.16 && plots.length > 0) {
    const p = pick(plots, rng);
    ev = {
      id: 'plot_rezoning',
      title: 'Plot Rezoning Approval',
      body: `The civic board may rezone ${p.title} for higher commercial density.`,
      tag: 'Land',
      propId: p.id,
      choices: [
        { label: 'Pay filing fee (₹1.5 L)', hint: 'Fast-track zoning', effectText: '+28% plot value' },
        { label: 'Skip rezoning', hint: 'Save cash', effectText: 'No change' },
      ],
    };
  } else if (roll < 0.31) {
    const loc = pick(s.localities, rng);
    ev = {
      id: 'metro_line',
      title: 'New Metro Line Announced',
      body: `A rapid metro station is planned in ${loc.name}, driving buyer excitement.`,
      tag: 'Boom',
      localityId: loc.id,
      choices: [
        { label: 'Back local infrastructure (+₹2 L)', hint: 'Boosts area longer', effectText: '+8 mo boost in ' + loc.name },
        { label: 'Ride the wave free', hint: 'No cost', effectText: '+4 mo boost in ' + loc.name },
      ],
    };
  } else if (roll < 0.45 && built.length > 0) {
    const p = pick(built, rng);
    ev = {
      id: 'water_leak',
      title: 'Major Pipe Burst',
      body: `Heavy monsoon pressure cracked a main line inside ${p.title}.`,
      tag: 'Repair',
      propId: p.id,
      choices: [
        { label: 'Hire licensed plumber (₹65k)', hint: 'Full fix', effectText: 'No condition loss' },
        { label: 'Patch cheaply (₹18k)', hint: 'Temporary fix', effectText: '−10 condition' },
        { label: 'Ignore for now', hint: 'Risky', effectText: '−20 condition, unhappy tenant' },
      ],
    };
  } else if (roll < 0.58) {
    ev = {
      id: 'tax_change',
      title: 'Property Tax Revision',
      body: 'Municipal authorities revised annual upkeep and property tax slabs.',
      tag: 'Policy',
      choices: [
        { label: 'Audit filings (₹40k)', hint: 'Offset hike', effectText: 'Keep taxes steady' },
        { label: 'Accept new slab', hint: 'No upfront cost', effectText: '+12% maintenance costs' },
      ],
    };
  } else if (roll < 0.7) {
    ev = {
      id: 'rate_cut',
      title: 'Central Bank Rate Cut',
      body: 'Borrowing gets cheaper this quarter across banks.',
      tag: 'Finance',
      choices: [
        { label: 'Refinance active loans (₹25k)', hint: 'Lower EMIs', effectText: '−0.8% rate on loans' },
        { label: 'Keep cash liquid', hint: 'No fee', effectText: 'New loans cheaper only' },
      ],
    };
  } else if (roll < 0.81 && built.length > 0) {
    const p = pick(built, rng);
    ev = {
      id: 'legal_dispute',
      title: 'Title Documentation Notice',
      body: `A distant relative questioned a boundary line on ${p.title}.`,
      tag: 'Legal',
      propId: p.id,
      choices: [
        { label: 'Settle with lawyer (₹1.2 L)', hint: 'Clean title', effectText: '+10 credit, resolved' },
        { label: 'Fight in court', hint: '50/50 gamble', effectText: 'Free win or ₹2.6 L fine' },
      ],
    };
  } else if (roll < 0.91) {
    ev = {
      id: 'festival_demand',
      title: 'Festival Season Surge',
      body: 'Strong festive demand spikes buyer enquiries and tenant bids.',
      tag: 'Demand',
      choices: [
        { label: 'Host open house (₹20k)', hint: 'Boost rent & credit', effectText: '+₹1.2 L bonus + refresh offers' },
        { label: 'Let listings sit', hint: 'No spend', effectText: '+₹45k referral bonus' },
      ],
    };
  } else {
    ev = {
      id: 'tech_park',
      title: 'Tech Park Opening',
      body: 'A major software campus just signed leases near IT Hub & New Township.',
      tag: 'Growth',
      choices: [
        { label: 'Run ad campaign (₹35k)', hint: 'Attract premium tenants', effectText: '+IT Hub boost + ₹1.1 L signing bonus' },
        { label: 'Enjoy organic growth', hint: 'No spend', effectText: '+5% IT Hub & Township demand' },
      ],
    };
  }

  s.pendingEvent = ev;
  s.speed = 0;
}

export function resolveEventChoice(
  s: RealtyGameState,
  choiceIdx: number,
  rng: RngFn = Math.random,
): { ok: boolean; msg: string } {
  const ev = s.pendingEvent;
  if (!ev) return { ok: false, msg: 'No active event.' };
  const p = ev.propId ? getProperty(s, ev.propId) : undefined;
  const loc = ev.localityId ? getLocality(s, ev.localityId) : undefined;
  let msg = 'Event resolved.';

  if (ev.id === 'plot_rezoning' && p) {
    if (choiceIdx === 0 && s.cash >= 150000) {
      s.cash -= 150000;
      p.value = Math.round(p.value * 1.28);
      msg = `Rezoning approved! ${p.title} jumped to ${formatINR(p.value)}.`;
    } else if (choiceIdx === 0) {
      msg = 'Not enough cash for filing fee — skipped rezoning.';
    } else {
      msg = 'Skipped rezoning to keep cash.';
    }
  } else if (ev.id === 'metro_line' && loc) {
    if (choiceIdx === 0 && s.cash >= 200000) {
      s.cash -= 200000;
      loc.boomBoostMonths += 8;
      loc.demand = clamp(loc.demand + 0.08, 0.3, 0.98);
      msg = `Backed station infra! ${loc.name} boom boosted for 8 months.`;
    } else {
      loc.boomBoostMonths += 4;
      loc.demand = clamp(loc.demand + 0.04, 0.3, 0.98);
      msg = `Metro hype lifted demand in ${loc.name}.`;
    }
  } else if (ev.id === 'water_leak' && p) {
    if (choiceIdx === 0 && s.cash >= 65000) {
      s.cash -= 65000;
      msg = `Pipe repaired cleanly on ${p.title}.`;
    } else if (choiceIdx === 1 && s.cash >= 18000) {
      s.cash -= 18000;
      p.condition = clamp(p.condition - 10, 15, 100);
      msg = `Patched pipe cheaply. Condition dipped to ${Math.round(p.condition)}%.`;
    } else {
      p.condition = clamp(p.condition - 20, 10, 100);
      if (p.tenant) p.tenant.reliability = clamp(p.tenant.reliability - 0.12, 0.25, 0.98);
      msg = `Leak damaged ${p.title}. Condition now ${Math.round(p.condition)}%.`;
    }
  } else if (ev.id === 'tax_change') {
    if (choiceIdx === 0 && s.cash >= 40000) {
      s.cash -= 40000;
      msg = 'Audit offset the property tax hike.';
    } else {
      s.market.taxMultiplier = clamp(s.market.taxMultiplier * 1.12, 0.85, 1.6);
      msg = 'Upkeep & tax multiplier rose by 12%.';
    }
  } else if (ev.id === 'rate_cut') {
    s.market.baseInterestRate = clamp(s.market.baseInterestRate - 0.008, 0.068, 0.15);
    if (choiceIdx === 0 && s.cash >= 25000) {
      s.cash -= 25000;
      for (const ln of s.loans) {
        ln.annualRate = clamp(ln.annualRate - 0.008, 0.068, 0.16);
        ln.emi = calcEMI(ln.remaining, ln.annualRate, Math.max(12, ln.monthsLeft));
      }
      msg = 'Refinanced all active loans at lower rates!';
    } else {
      msg = 'New loan rates are now lower.';
    }
  } else if (ev.id === 'legal_dispute' && p) {
    if (choiceIdx === 0 && s.cash >= 120000) {
      s.cash -= 120000;
      s.creditScore = clamp(s.creditScore + 10, 300, 900);
      msg = 'Legal dispute settled cleanly (+10 credit).';
    } else if (rng() < 0.5) {
      msg = 'Court ruled in your favor! Zero penalty.';
    } else {
      s.cash -= 260000;
      msg = 'Lost dispute ruling: fined ₹2.6 L.';
    }
  } else if (ev.id === 'festival_demand') {
    if (choiceIdx === 0 && s.cash >= 20000) {
      s.cash += 100000;
      for (const prop of s.properties) {
        if (prop.type !== 'plot' && !prop.tenant && !prop.renovation) {
          prop.tenantOffers = generateTenantOffers(s, prop, rng);
        }
      }
      msg = 'Open house drew strong buyers (+₹1 L net) & fresh tenant offers!';
    } else {
      s.cash += 45000;
      msg = 'Collected ₹45k festive referral bonus.';
    }
  } else if (ev.id === 'tech_park') {
    const it = getLocality(s, 'it_hub');
    const tw = getLocality(s, 'township');
    it.demand = clamp(it.demand + 0.05, 0.3, 0.98);
    tw.demand = clamp(tw.demand + 0.05, 0.3, 0.98);
    if (choiceIdx === 0 && s.cash >= 35000) {
      s.cash += 75000;
      it.boomBoostMonths += 5;
      msg = 'Campaign succeeded! +₹75k net & IT Hub boosted 5 months.';
    } else {
      msg = 'Organic growth lifted IT Hub & New Township demand.';
    }
  }

  s.stats.eventsResolved += 1;
  s.pendingEvent = null;
  addAlert(s, msg, 'info');
  return { ok: true, msg };
}

function checkEndConditions(s: RealtyGameState): void {
  if (s.ended) return;
  const nw = calcNetWorth(s);
  const rent = calcMonthlyRentTotal(s);

  const hitTarget = nw >= s.targetNetWorth && rent >= s.minMonthlyRent;
  if (hitTarget) {
    s.ended = true;
    s.speed = 0;
    s.endSummary = {
      outcome: 'win',
      title: 'Empire Complete!',
      reason:
        s.minMonthlyRent > 0
          ? `Reached ${formatINR(nw)} net worth with ${formatINR(rent)}/mo rent!`
          : `Reached ${formatINR(nw)} net worth in ${dateLabel(s.month)}.`,
      netWorth: nw,
      cash: s.cash,
      debt: calcTotalDebt(s),
      propCount: s.properties.length,
      monthsPlayed: s.month,
      totalRentEarned: s.stats.totalRentEarned,
      plotsBuilt: s.stats.plotsBuilt,
      negotiationSavings: s.stats.negotiationSavings,
      newMilestones: [],
    };
    return;
  }

  if (s.cash < 0 && s.properties.length === 0) {
    s.ended = true;
    s.speed = 0;
    s.endSummary = {
      outcome: 'bankrupt',
      title: 'Bankrupt',
      reason: 'Cash ran dry with zero properties left to liquidate.',
      netWorth: nw,
      cash: s.cash,
      debt: calcTotalDebt(s),
      propCount: 0,
      monthsPlayed: s.month,
      totalRentEarned: s.stats.totalRentEarned,
      plotsBuilt: s.stats.plotsBuilt,
      negotiationSavings: s.stats.negotiationSavings,
      newMilestones: [],
    };
    return;
  }

  if (s.month >= s.maxMonths) {
    s.ended = true;
    s.speed = 0;
    s.endSummary = {
      outcome: 'timeout',
      title: 'Term Ended',
      reason: `Finished ${Math.round(s.maxMonths / 12)} years at ${formatINR(nw)} (goal ${formatINR(s.targetNetWorth)}).`,
      netWorth: nw,
      cash: s.cash,
      debt: calcTotalDebt(s),
      propCount: s.properties.length,
      monthsPlayed: s.month,
      totalRentEarned: s.stats.totalRentEarned,
      plotsBuilt: s.stats.plotsBuilt,
      negotiationSavings: s.stats.negotiationSavings,
      newMilestones: [],
    };
  }
}

export function stepMonth(s: RealtyGameState, rng: RngFn = Math.random): void {
  if (s.ended || s.pendingEvent) return;

  s.month += 1;
  advanceMarketCycle(s, rng);

  // Locality boosts decay
  for (const loc of s.localities) {
    if (loc.boomBoostMonths > 0) loc.boomBoostMonths -= 1;
  }

  const mPhase = MARKET_PHASES[s.market.phase];
  const sev = s.market.phase === 'crash' ? DIFFICULTIES[s.difficulty].crashSeverity : 1;

  let rentIn = 0;
  let expenses = 0;
  let emiPaid = 0;
  let anyRentMissed = false;
  let hadRentedUnit = false;

  for (const p of s.properties) {
    p.monthsOwned += 1;
    const loc = getLocality(s, p.localityId);
    const boost = loc.boomBoostMonths > 0 ? 0.006 : 0;
    const monthlyApp = (loc.baseGrowth + mPhase.monthlyApp * sev + boost) * 0.72 + rand(-0.003, 0.003, rng);
    p.value = Math.max(250000, Math.round(p.value * (1 + monthlyApp)));

    // Advance active construction / renovation / repair
    if (p.renovation) {
      p.renovation.monthsLeft -= 1;
      if (p.renovation.monthsLeft <= 0) {
        const job = p.renovation;
        p.renovation = null;
        if (job.kind === 'repair') {
          p.condition = 100;
          addAlert(s, `Repairs finished on ${p.title}. Condition 100%!`, 'good');
        } else if (job.kind === 'upgrade' && job.upgradeId) {
          const def = UPGRADE_BY_ID[job.upgradeId];
          const newTier = getUpgradeTier(p, job.upgradeId) + 1;
          p.upgrades[job.upgradeId] = newTier;
          p.condition = clamp(p.condition + def.condBonus, 0, 100);
          p.value = Math.round(p.value * (1 + def.valueBonus));
          s.stats.upgradesDone += 1;
          addAlert(s, `${def.label} T${newTier} completed on ${p.title}! Value ${formatINR(p.value)}.`, 'good');
        } else if (job.kind === 'build' && job.buildPlanId) {
          const plan = BUILD_PLAN_BY_ID[job.buildPlanId];
          const prevType = p.type;
          p.type = plan.resultType;
          p.area = Math.round((p.area * plan.areaFactor) / 10) * 10;
          p.title = `${plan.label} · ${loc.name}`;
          p.value = Math.round((p.value + job.cost) * plan.valueMult);
          p.condition = 98;
          p.listedForRent = true;
          p.everBuiltFromPlot = prevType === 'plot' || p.everBuiltFromPlot;
          p.tenantOffers = generateTenantOffers(s, p, rng);
          p.offersRefreshedMonth = s.month;
          s.stats.plotsBuilt += 1;
          addAlert(s, `Finished building ${plan.label}! Value jumped to ${formatINR(p.value)} — 3 tenants applied!`, 'good');
        }
      }
    }

    // Wear & maintenance
    const wear = PROPERTY_TYPES[p.type].wear * (getUpgradeTier(p, 'solar') > 0 ? 0.78 : 1);
    p.condition = clamp(p.condition - wear, 15, 100);
    const maint = Math.round(calcPropertyMaint(p) * s.market.taxMultiplier);
    expenses += maint;
    p.totalMaintPaid += maint;

    // Hidden defect reveal
    if (p.hiddenDefect && !p.defectExposed && p.monthsOwned >= 3 && rng() < 0.28) {
      p.defectExposed = true;
      p.condition = clamp(p.condition - 16, 15, 100);
      addAlert(s, `Hidden defect found in ${p.title}! Condition dropped to ${Math.round(p.condition)}%.`, 'bad');
    }

    // Tenant rent, late rent, damage, lease expiry
    if (p.tenant && !p.renovation) {
      hadRentedUnit = true;
      const t = p.tenant;
      if (rng() > t.reliability) {
        anyRentMissed = true;
        t.missedMonths += 1;
        t.lateFlag = true;
        addAlert(s, `${t.name} missed rent on ${p.title} (${t.missedMonths} mo late).`, 'warn');
        if (t.missedMonths >= 2) {
          const kept = Math.round(t.depositHeld * 0.7);
          const refund = Math.max(0, t.depositHeld - kept);
          s.cash -= refund;
          p.tenant = null;
          p.tenantOffers = generateTenantOffers(s, p, rng);
          p.offersRefreshedMonth = s.month;
          addAlert(s, `${t.name} defaulted & left ${p.title}. Kept ${formatINR(kept)} deposit.`, 'bad');
        }
      } else {
        rentIn += t.monthlyRent;
        p.totalRentEarned += t.monthlyRent;
        s.stats.totalRentEarned += t.monthlyRent;
        t.lateFlag = false;
        t.missedMonths = Math.max(0, t.missedMonths - 1);
        const dmgChance = (getUpgradeTier(p, 'security') > 0 ? 0.015 : 0.035) * (1 - t.reliability);
        if (rng() < dmgChance) {
          p.condition = clamp(p.condition - 8, 15, 100);
          const kept = Math.min(t.depositHeld, 20000);
          t.depositHeld -= kept;
          addAlert(s, `Minor wear/damage reported at ${p.title}; deducted ${formatINR(kept)} from deposit.`, 'warn');
        }
      }

      if (p.tenant) {
        p.tenant.leaseMonthsLeft -= 1;
        if (p.tenant.leaseMonthsLeft <= 0) {
          const refund = p.tenant.depositHeld;
          const oldName = p.tenant.name;
          s.cash -= refund;
          p.tenant = null;
          p.tenantOffers = generateTenantOffers(s, p, rng);
          p.offersRefreshedMonth = s.month;
          addAlert(s, `${oldName}'s lease ended at ${p.title} (refunded ${formatINR(refund)}). 3 new offers ready!`, 'info');
        }
      }
    } else if (p.type !== 'plot' && p.listedForRent && !p.renovation && p.tenantOffers.length === 0) {
      p.tenantOffers = generateTenantOffers(s, p, rng);
      p.offersRefreshedMonth = s.month;
    }
  }

  if (hadRentedUnit && !anyRentMissed) {
    s.stats.cleanRentMonths += 1;
  } else if (anyRentMissed) {
    s.stats.cleanRentMonths = 0;
  }

  // Pay rent & maintenance before EMI
  s.cash += rentIn - expenses;

  // Loans & EMIs
  const seizedIds: string[] = [];
  for (const ln of [...s.loans]) {
    if (s.cash >= ln.emi) {
      s.cash -= ln.emi;
      emiPaid += ln.emi;
      const interest = Math.round((ln.remaining * ln.annualRate) / 12);
      const principalPaid = Math.max(0, ln.emi - interest);
      ln.remaining = Math.max(0, ln.remaining - principalPaid);
      ln.monthsLeft = Math.max(0, ln.monthsLeft - 1);
      ln.missedCount = 0;
      if (ln.remaining <= 500) {
        s.loans = s.loans.filter((x) => x.id !== ln.id);
        s.creditScore = clamp(s.creditScore + 12, 300, 900);
        addAlert(s, `Loan on ${ln.propTitle} is completely paid off!`, 'good');
      }
    } else {
      ln.missedCount += 1;
      s.creditScore = clamp(s.creditScore - 22, 300, 900);
      addAlert(s, `Missed EMI (${ln.missedCount}/3) on ${ln.propTitle}! Credit −22.`, 'bad');
      if (ln.missedCount >= 3) {
        seizedIds.push(ln.propId);
      }
    }
  }

  for (const pid of seizedIds) {
    const p = getProperty(s, pid);
    if (p) {
      s.properties = s.properties.filter((x) => x.id !== pid);
      s.loans = s.loans.filter((l) => l.propId !== pid);
      s.stats.seizedCount += 1;
      addAlert(s, `BANK SEIZED ${p.title} after 3 missed EMIs!`, 'bad');
    }
  }

  s.lastRentIncome = rentIn;
  s.lastExpenses = expenses;
  s.lastEmiPaid = emiPaid;
  s.lastCashDelta = rentIn - expenses - emiPaid;

  // Age listings & rotate
  for (const ls of s.listings) ls.monthsOnMarket += 1;
  s.listings = s.listings.filter((ls) => ls.monthsOnMarket < 8);
  refreshListings(s, 8, rng);

  stepRivals(s, rng);
  maybeTriggerEvent(s, rng);

  s.netWorthHistory.push(calcNetWorth(s));
  if (s.netWorthHistory.length > 60) s.netWorthHistory.shift();

  checkEndConditions(s);
}
