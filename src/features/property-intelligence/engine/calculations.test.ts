import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAppreciationProjection,
  computeBuyVsRent,
  computeCAGR,
  computeCircleRateSummary,
  computeMonthlyEmi,
  computeRentalYield,
  validateBuyVsRentInputs,
} from './calculations';
import { MOCK_PROPERTY_DATASET } from '../dataset/mockData';
import type { LocalityMetrics } from '../types';

test('computeCAGR computes compound annual growth accurately and guards invalid inputs', () => {
  assert.equal(computeCAGR(100, 161.051, 5), 10);
  assert.equal(computeCAGR(100, 100, 10), 0);
  assert.equal(computeCAGR(0, 200, 5), 0);
  assert.equal(computeCAGR(100, 200, 0), 0);
});

test('computeRentalYield and computeMonthlyEmi handle standard and 0% interest cases', () => {
  assert.equal(computeRentalYield(40000, 12000000), 4.0);
  assert.equal(computeRentalYield(0, 12000000), 0);
  assert.equal(computeMonthlyEmi(1200000, 0, 10), 10000);
  const emi = computeMonthlyEmi(10000000, 8.5, 20);
  assert.ok(emi > 86000 && emi < 87500, `Unexpected EMI: ${emi}`);
});

test('computeAppreciationProjection returns 1, 3, 5, and 10 year horizons matching scenario order', () => {
  const loc = MOCK_PROPERTY_DATASET.localities[0];
  const low = computeAppreciationProjection(loc, 'conservative');
  const base = computeAppreciationProjection(loc, 'base');
  const high = computeAppreciationProjection(loc, 'bullish');

  assert.equal(base.horizons.length, 4);
  assert.deepEqual(
    base.horizons.map((h) => h.horizonYears),
    [1, 3, 5, 10],
  );
  assert.ok(low.horizons[3].projectedTicketInr < base.horizons[3].projectedTicketInr);
  assert.ok(base.horizons[3].projectedTicketInr < high.horizons[3].projectedTicketInr);
  assert.ok(base.timeline.length >= 15);
});

test('computeCircleRateSummary flags high deviations and calculates duty impact accurately', () => {
  const dwarka = MOCK_PROPERTY_DATASET.localities.find(
    (l: LocalityMetrics) => l.id === 'ncr-dwarka',
  );
  assert.ok(dwarka, 'Expected ncr-dwarka locality in MOCK_PROPERTY_DATASET');
  const summary = computeCircleRateSummary(dwarka, 7, 1, 1000, 25);
  assert.ok(summary.gapPct > 50, `Expected high gap for Dwarka, got ${summary.gapPct}%`);
  assert.equal(summary.isFlagged, true);
  assert.equal(summary.severity, 'high');
  assert.equal(summary.effectiveDutyBase, summary.marketTotalValue);
  assert.ok(summary.additionalDutyDueToMarketGap > 0);
  assert.equal(summary.totalGovtCharges, summary.effectiveStampDuty + summary.registrationFee);
});

test('computeBuyVsRent and validateBuyVsRentInputs behave deterministically', () => {
  const inputs = {
    propertyPrice: 12000000,
    downPaymentPct: 20,
    loanInterestRatePct: 8.5,
    loanTenureYears: 20,
    monthlyRent: 38000,
    rentGrowthPct: 6,
    appreciationPct: 9,
    stampDutyPct: 6,
    maintenanceMonthly: 4500,
    investmentReturnPct: 10,
    horizonYears: 20,
  };
  assert.equal(validateBuyVsRentInputs(inputs).valid, true);
  const res = computeBuyVsRent(inputs);
  assert.equal(res.rows.length, 20);
  assert.equal(res.downPayment, 2400000);
  assert.equal(res.loanAmount, 9600000);
  assert.ok(res.totalInterestPaid > 0);
  assert.ok(res.breakEvenYear === null || (res.breakEvenYear >= 1 && res.breakEvenYear <= 20));
  assert.equal(res.netWealthDifference, res.endingNetWealthBuy - res.endingNetWealthRent);

  const bad = validateBuyVsRentInputs({ ...inputs, downPaymentPct: 2, monthlyRent: 500 });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.downPaymentPct);
  assert.ok(bad.errors.monthlyRent);
});
