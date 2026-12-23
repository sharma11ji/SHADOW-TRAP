import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acceptTenantOffer,
  buyListing,
  calcNetWorth,
  createNewGame,
  evictTenant,
  generateTenantOffers,
  negotiateListing,
  refreshTenantOffers,
  resolveEventChoice,
  startPlotConstruction,
  startRenovation,
  stepMonth,
} from './engine';
import {
  createDefaultRealtySave,
  evaluateRealtyMilestones,
  mergeRealtySave,
  sanitizeRealtySave,
  syncActiveRunIntoSave,
  toggleEquippedPerk,
} from './progression';
import type { Listing } from './types';

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('plot development converts empty plot into building with 3 tenant offers', () => {
  const rng = makeRng(42);
  const g = createNewGame({
    difficulty: 'easy',
    scenarioId: 'land_rush',
    equippedPerks: ['builder_discount', 'quick_contractor'],
    rng,
  });
  const plot = g.properties.find((p) => p.type === 'plot');
  assert.ok(plot, 'Land Rush should start with plots');
  const cashBefore = g.cash;
  const startRes = startPlotConstruction(g, plot.id, 'flats');
  assert.equal(startRes.ok, true);
  assert.ok(g.cash < cashBefore);
  assert.equal(plot.renovation?.kind, 'build');
  assert.equal(plot.renovation?.monthsLeft, 5, 'quick_contractor reduces 6 mo to 5 mo');

  for (let i = 0; i < 6; i++) {
    if (g.pendingEvent) resolveEventChoice(g, 0, rng);
    stepMonth(g, rng);
  }
  assert.equal(plot.type, 'flat');
  assert.equal(plot.renovation, null);
  assert.equal(g.stats.plotsBuilt, 1);
  assert.equal(plot.tenantOffers.length, 3, 'Finished building must offer 3 tenant choices');
});

test('tiered upgrades respect max tiers and builder discount perk', () => {
  const rng = makeRng(7);
  const gBase = createNewGame({ difficulty: 'easy', rng });
  const gPerk = createNewGame({ difficulty: 'easy', equippedPerks: ['builder_discount'], rng: makeRng(7) });
  gBase.cash = 10000000;
  gPerk.cash = 10000000;
  const pBase = gBase.properties[0];
  const pPerk = gPerk.properties[0];

  const r1 = startRenovation(gBase, pBase.id, 'interior');
  const r2 = startRenovation(gPerk, pPerk.id, 'interior');
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.ok(gPerk.cash > gBase.cash, 'builder_discount must save cash');

  for (let tier = 1; tier <= 3; tier++) {
    while (pBase.renovation) {
      if (gBase.pendingEvent) resolveEventChoice(gBase, 0, rng);
      stepMonth(gBase, rng);
    }
    assert.equal(pBase.upgrades.interior, tier);
    if (tier < 3) {
      assert.equal(startRenovation(gBase, pBase.id, 'interior').ok, true);
    } else {
      assert.equal(startRenovation(gBase, pBase.id, 'interior').ok, false, 'Tier 4 should be rejected');
    }
  }
});

test('3-offer tenant picker credits deposit upfront and refunds or keeps deposit on exit', () => {
  const rng = makeRng(19);
  const g = createNewGame({ difficulty: 'normal', rng });
  const p = g.properties[0];
  p.tenant = null;
  p.tenantOffers = generateTenantOffers(g, p, rng);
  p.offersRefreshedMonth = g.month;

  assert.equal(p.tenantOffers.length, 3);
  const profiles = p.tenantOffers.map((o) => o.profile).sort();
  assert.deepEqual(profiles, ['budget', 'premium', 'steady']);

  const cashBefore = g.cash;
  const chosen = p.tenantOffers[1];
  const acc = acceptTenantOffer(g, p.id, chosen.id);
  assert.equal(acc.ok, true);
  assert.equal(g.cash, cashBefore + chosen.depositAmount);
  const signedTenant = g.properties[0].tenant;
  assert.equal(signedTenant?.depositHeld, chosen.depositAmount);

  // Clean lease end refunds full deposit
  const beforeCleanExit = g.cash;
  const evClean = evictTenant(g, p.id, rng);
  assert.equal(evClean.ok, true);
  assert.equal(g.cash, beforeCleanExit - chosen.depositAmount);
  assert.equal(p.tenantOffers.length, 3);

  // Refresh charges broker fee on second refresh in same month
  const feeBefore = g.cash;
  const ref = refreshTenantOffers(g, p.id, rng);
  assert.equal(ref.ok, true);
  assert.ok(g.cash < feeBefore);

  // Late tenant forfeits 60% deposit
  const chosen2 = p.tenantOffers[0];
  acceptTenantOffer(g, p.id, chosen2.id);
  const secondTenant = g.properties[0].tenant;
  assert.ok(secondTenant);
  secondTenant.missedMonths = 1;
  const cashBeforeEvict = g.cash;
  evictTenant(g, p.id, rng);
  const expectedRefund = chosen2.depositAmount - Math.round(chosen2.depositAmount * 0.6);
  assert.equal(g.cash, cashBeforeEvict - expectedRefund);
});

test('cash_only scenario forbids loans and negotiation unlocks savings', () => {
  const rng = makeRng(99);
  const g = createNewGame({ scenarioId: 'cash_only', equippedPerks: ['silver_tongue'], rng });
  assert.equal(g.noLoansAllowed, true);
  const cheap: Listing = {
    id: 'test_ls',
    title: 'Test Flat',
    type: 'flat',
    localityId: 'old_city',
    area: 600,
    fairValue: 2000000,
    askingPrice: 1500000,
    condition: 80,
    tag: 'deal',
    hiddenDefect: false,
    monthsOnMarket: 0,
    sellerPatience: 3,
    sellerFloor: 1350000,
    lastCounter: null,
    negotiatedPrice: null,
    roundsUsed: 0,
  };
  g.listings.push(cheap);
  const neg = negotiateListing(g, cheap.id, 1320000, rng);
  assert.equal(neg.status, 'accepted', 'silver_tongue lowers effective seller floor');

  const buy = buyListing(g, cheap.id, 0.25, 10, rng);
  assert.equal(buy.ok, true);
  assert.equal(g.loans.length, 0, 'Cash Only scenario must never issue loans');
});

test('milestones, perks, and Firebase cloud merge keep progress safely', () => {
  const rng = makeRng(123);
  const g = createNewGame({ difficulty: 'easy', rng });
  g.cash = 15000000;
  g.stats.plotsBuilt = 2;
  g.stats.dealsNegotiated = 3;
  g.stats.survivedCrash = true;

  const base = createDefaultRealtySave();
  const { nextSave, newlyUnlocked } = evaluateRealtyMilestones(base, g);
  assert.ok(newlyUnlocked.includes('first_crore'));
  assert.ok(newlyUnlocked.includes('master_builder'));
  assert.ok(newlyUnlocked.includes('negotiation_shark'));
  assert.ok(newlyUnlocked.includes('crash_survivor'));

  const withPerk = toggleEquippedPerk(nextSave, 'builder_discount');
  assert.deepEqual(withPerk.equippedPerks, ['builder_discount']);

  const cloud = sanitizeRealtySave({
    bestNetWorth: 90000000,
    runsPlayed: 4,
    runsWon: 2,
    unlockedMilestones: ['empire_win'],
    completedScenarios: ['classic'],
    updatedAt: '2020-01-01T00:00:00.000Z',
  });
  const merged = mergeRealtySave(withPerk, cloud);
  assert.equal(merged.bestNetWorth, 90000000);
  assert.ok(merged.unlockedMilestones.includes('first_crore'));
  assert.ok(merged.unlockedMilestones.includes('empire_win'));
  assert.ok(merged.completedScenarios.includes('classic'));
  assert.deepEqual(merged.equippedPerks, ['builder_discount']);

  const synced = syncActiveRunIntoSave(merged, g, false);
  assert.ok(synced.nextSave.activeRun);
  assert.equal(synced.nextSave.activeRun.speed, 0, 'saved run stays paused? check via sanitize');
});

test('20-year headless simulation stays finite across all scenarios', () => {
  const scenarios = ['classic', 'land_rush', 'crash_survival', 'cash_only', 'commercial_king'] as const;
  for (let si = 0; si < scenarios.length; si++) {
    const rng = makeRng(1000 + si * 77);
    const g = createNewGame({ scenarioId: scenarios[si], difficulty: 'normal', rng });
    for (let m = 0; m < g.maxMonths && !g.ended; m++) {
      if (g.pendingEvent) resolveEventChoice(g, 0, rng);
      for (const p of g.properties) {
        if (!p.tenant && !p.renovation && p.tenantOffers.length > 0 && rng() < 0.8) {
          acceptTenantOffer(g, p.id, p.tenantOffers[0].id);
        }
      }
      stepMonth(g, rng);
      const nw = calcNetWorth(g);
      assert.ok(Number.isFinite(nw), `Net worth must be finite in ${scenarios[si]} month ${m}`);
      assert.ok(Number.isFinite(g.cash), `Cash must be finite in ${scenarios[si]} month ${m}`);
    }
    assert.ok(g.ended || g.month === g.maxMonths);
  }
});
