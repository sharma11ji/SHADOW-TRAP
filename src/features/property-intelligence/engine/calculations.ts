/**
 * Pure financial and real-estate analytics formulas.
 * Decoupled from React so every calculation is deterministic and unit-tested.
 */
import type {
  AppreciationHorizonPoint,
  BuyVsRentInputs,
  BuyVsRentResult,
  BuyVsRentYearRow,
  CircleRateGapSummary,
  LocalityMetrics,
  ScenarioId,
} from '../types';

export const SCENARIO_RATE_OFFSET: Record<ScenarioId, number> = {
  conservative: -2.2,
  base: 0,
  bullish: 2.5,
};

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

/** Compound Annual Growth Rate (%) between start and end over n years */
export function computeCAGR(startValue: number, endValue: number, years: number): number {
  if (startValue <= 0 || endValue <= 0 || years <= 0) return 0;
  return Number(((Math.pow(endValue / startValue, 1 / years) - 1) * 100).toFixed(2));
}

/** Gross annual rental yield (%) = (monthlyRent * 12 / propertyPrice) * 100 */
export function computeRentalYield(monthlyRent: number, propertyPrice: number): number {
  if (propertyPrice <= 0 || monthlyRent <= 0) return 0;
  return Number((((monthlyRent * 12) / propertyPrice) * 100).toFixed(2));
}

/** Standard reducing-balance monthly EMI formula; handles 0% interest safely */
export function computeMonthlyEmi(
  principal: number,
  annualInterestRatePct: number,
  tenureYears: number,
): number {
  const safePrincipal = Math.max(0, principal);
  const months = Math.max(1, Math.round(tenureYears * 12));
  if (safePrincipal <= 0) return 0;
  const r = Math.max(0, annualInterestRatePct) / 100 / 12;
  if (r === 0) return safePrincipal / months;
  const factor = Math.pow(1 + r, months);
  return (safePrincipal * r * factor) / (factor - 1);
}

/**
 * Generates historical + projected series and 1/3/5/10-year horizon table
 * for a locality under a chosen appreciation scenario.
 */
export function computeAppreciationProjection(
  locality: LocalityMetrics,
  scenario: ScenarioId,
  customRatePct?: number,
): {
  annualRatePct: number;
  horizons: AppreciationHorizonPoint[];
  timeline: Array<{
    year: number;
    kind: 'historical' | 'projected';
    historicalPsf?: number;
    projectedPsf?: number;
    conservativePsf?: number;
    bullishPsf?: number;
  }>;
} {
  const baseRate =
    customRatePct !== undefined && Number.isFinite(customRatePct)
      ? clamp(customRatePct, -5, 22)
      : clamp(locality.projectedCagrBase + SCENARIO_RATE_OFFSET[scenario], -2, 22);

  const conservativeRate = clamp(locality.projectedCagrBase + SCENARIO_RATE_OFFSET.conservative, -2, 20);
  const bullishRate = clamp(locality.projectedCagrBase + SCENARIO_RATE_OFFSET.bullish, 0, 24);

  const currentYear =
    locality.history5Y.length > 0
      ? locality.history5Y[locality.history5Y.length - 1].year
      : 2026;
  const basePsf = locality.pricePerSqft;
  const size = locality.avgSizeSqft;

  const horizons: AppreciationHorizonPoint[] = ([1, 3, 5, 10] as const).map((yr) => {
    const projectedPsf = Math.round(basePsf * Math.pow(1 + baseRate / 100, yr));
    const projectedTicketInr = projectedPsf * size;
    const startTicket = basePsf * size;
    const absoluteGainInr = projectedTicketInr - startTicket;
    const totalReturnPct = Number((((projectedPsf - basePsf) / Math.max(1, basePsf)) * 100).toFixed(1));
    return {
      horizonYears: yr,
      label: `${yr}Y`,
      projectedPricePerSqft: projectedPsf,
      projectedTicketInr,
      absoluteGainInr,
      totalReturnPct,
      cagrPct: computeCAGR(basePsf, projectedPsf, yr),
    };
  });

  const timeline: Array<{
    year: number;
    kind: 'historical' | 'projected';
    historicalPsf?: number;
    projectedPsf?: number;
    conservativePsf?: number;
    bullishPsf?: number;
  }> = locality.history5Y.map((pt, idx) => ({
    year: pt.year,
    kind: 'historical',
    historicalPsf: pt.pricePerSqft,
    ...(idx === locality.history5Y.length - 1
      ? {
          projectedPsf: pt.pricePerSqft,
          conservativePsf: pt.pricePerSqft,
          bullishPsf: pt.pricePerSqft,
        }
      : {}),
  }));

  for (let i = 1; i <= 10; i++) {
    timeline.push({
      year: currentYear + i,
      kind: 'projected',
      projectedPsf: Math.round(basePsf * Math.pow(1 + baseRate / 100, i)),
      conservativePsf: Math.round(basePsf * Math.pow(1 + conservativeRate / 100, i)),
      bullishPsf: Math.round(basePsf * Math.pow(1 + bullishRate / 100, i)),
    });
  }

  return {
    annualRatePct: Number(baseRate.toFixed(2)),
    horizons,
    timeline,
  };
}

/**
 * Evaluates circle (ready reckoner) rate vs prevailing market rate and
 * computes statutory stamp duty / registration charge impact.
 * In India, duty is typically assessed on max(agreement/market value, circle value).
 */
export function computeCircleRateSummary(
  locality: LocalityMetrics,
  stampDutyPct: number,
  registrationFeePct: number,
  areaSqft?: number,
  deviationFlagPct = 25,
): CircleRateGapSummary {
  const safeArea = Math.max(100, areaSqft ?? locality.avgSizeSqft);
  const gapPerSqft = locality.pricePerSqft - locality.circleRatePerSqft;
  const gapPct =
    locality.circleRatePerSqft > 0
      ? Number(((gapPerSqft / locality.circleRatePerSqft) * 100).toFixed(1))
      : 0;
  const absGap = Math.abs(gapPct);
  const severity: CircleRateGapSummary['severity'] =
    absGap >= deviationFlagPct ? 'high' : absGap >= 15 ? 'moderate' : 'normal';

  const circleTotalValue = Math.round(locality.circleRatePerSqft * safeArea);
  const marketTotalValue = Math.round(locality.pricePerSqft * safeArea);
  const effectiveDutyBase = Math.max(circleTotalValue, marketTotalValue);

  const safeDutyPct = clamp(stampDutyPct, 0, 15);
  const safeRegPct = clamp(registrationFeePct, 0, 5);

  const stampDutyOnCircle = Math.round((circleTotalValue * safeDutyPct) / 100);
  const stampDutyOnMarket = Math.round((marketTotalValue * safeDutyPct) / 100);
  const effectiveStampDuty = Math.round((effectiveDutyBase * safeDutyPct) / 100);
  const registrationFee = Math.round((effectiveDutyBase * safeRegPct) / 100);
  const totalGovtCharges = effectiveStampDuty + registrationFee;
  const additionalDutyDueToMarketGap = Math.max(0, stampDutyOnMarket - stampDutyOnCircle);

  return {
    locality,
    gapPerSqft,
    gapPct,
    isFlagged: absGap >= deviationFlagPct,
    severity,
    circleTotalValue,
    marketTotalValue,
    stampDutyOnCircle,
    stampDutyOnMarket,
    effectiveDutyBase,
    effectiveStampDuty,
    registrationFee,
    totalGovtCharges,
    additionalDutyDueToMarketGap,
  };
}

export interface BuyVsRentValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof BuyVsRentInputs, string>>;
}

export function validateBuyVsRentInputs(inputs: BuyVsRentInputs): BuyVsRentValidationResult {
  const errors: Partial<Record<keyof BuyVsRentInputs, string>> = {};
  if (!Number.isFinite(inputs.propertyPrice) || inputs.propertyPrice < 1_000_000 || inputs.propertyPrice > 500_000_000) {
    errors.propertyPrice = 'Enter a property price between ₹10 L and ₹50 Cr.';
  }
  if (!Number.isFinite(inputs.downPaymentPct) || inputs.downPaymentPct < 5 || inputs.downPaymentPct > 90) {
    errors.downPaymentPct = 'Down payment must be between 5% and 90%.';
  }
  if (!Number.isFinite(inputs.loanInterestRatePct) || inputs.loanInterestRatePct < 0 || inputs.loanInterestRatePct > 20) {
    errors.loanInterestRatePct = 'Interest rate must be between 0% and 20%.';
  }
  if (!Number.isFinite(inputs.loanTenureYears) || inputs.loanTenureYears < 1 || inputs.loanTenureYears > 30) {
    errors.loanTenureYears = 'Loan tenure must be between 1 and 30 years.';
  }
  if (!Number.isFinite(inputs.monthlyRent) || inputs.monthlyRent < 2_000 || inputs.monthlyRent > 2_000_000) {
    errors.monthlyRent = 'Monthly rent must be between ₹2,000 and ₹20 L.';
  }
  if (!Number.isFinite(inputs.rentGrowthPct) || inputs.rentGrowthPct < 0 || inputs.rentGrowthPct > 15) {
    errors.rentGrowthPct = 'Rent growth must be between 0% and 15%.';
  }
  if (!Number.isFinite(inputs.appreciationPct) || inputs.appreciationPct < -5 || inputs.appreciationPct > 20) {
    errors.appreciationPct = 'Appreciation must be between -5% and 20%.';
  }
  if (!Number.isFinite(inputs.investmentReturnPct) || inputs.investmentReturnPct < 0 || inputs.investmentReturnPct > 20) {
    errors.investmentReturnPct = 'Alternative return must be between 0% and 20%.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Full year-by-year Buy vs Rent net wealth & total outflow simulation.
 * Tracks opportunity cost of down payment, stamp duty, and monthly EMI vs rent difference.
 */
export function computeBuyVsRent(raw: BuyVsRentInputs): BuyVsRentResult {
  const propertyPrice = clamp(raw.propertyPrice, 1_000_000, 500_000_000);
  const downPaymentPct = clamp(raw.downPaymentPct, 5, 90);
  const loanInterestRatePct = clamp(raw.loanInterestRatePct, 0, 20);
  const loanTenureYears = Math.round(clamp(raw.loanTenureYears, 1, 30));
  const monthlyRentStart = clamp(raw.monthlyRent, 2_000, 2_000_000);
  const rentGrowthPct = clamp(raw.rentGrowthPct, 0, 15);
  const appreciationPct = clamp(raw.appreciationPct, -5, 20);
  const stampDutyPct = clamp(raw.stampDutyPct, 0, 15);
  const maintenanceStart = Math.max(0, raw.maintenanceMonthly);
  const investmentReturnPct = clamp(raw.investmentReturnPct, 0, 20);
  const horizonYears = Math.round(clamp(raw.horizonYears, 5, 30));

  const downPayment = Math.round((propertyPrice * downPaymentPct) / 100);
  const loanAmount = Math.max(0, propertyPrice - downPayment);
  const upfrontBuyingCost = Math.round((propertyPrice * stampDutyPct) / 100);
  const monthlyEmi = computeMonthlyEmi(loanAmount, loanInterestRatePct, loanTenureYears);

  const monthlyLoanRate = loanInterestRatePct / 100 / 12;
  const monthlyInvestRate = investmentReturnPct / 100 / 12;
  const totalLoanMonths = loanTenureYears * 12;

  let remainingLoan = loanAmount;
  let propertyValue = propertyPrice;
  let buyCumulativeOutflow = downPayment + upfrontBuyingCost;
  let rentCumulativeOutflow = 0;
  let rentPortfolio = downPayment + upfrontBuyingCost; // renter invests upfront cash instead
  let totalInterestPaid = 0;
  let breakEvenYear: number | null = null;

  const rows: BuyVsRentYearRow[] = [];

  for (let year = 1; year <= horizonYears; year++) {
    const monthlyRentThisYear = monthlyRentStart * Math.pow(1 + rentGrowthPct / 100, year - 1);
    const monthlyMaintenanceThisYear = maintenanceStart * Math.pow(1.04, year - 1);

    for (let m = 1; m <= 12; m++) {
      const monthIndex = (year - 1) * 12 + m;
      let emiThisMonth = 0;

      if (monthIndex <= totalLoanMonths && remainingLoan > 0.01) {
        const interest = remainingLoan * monthlyLoanRate;
        const principalPaid = Math.min(remainingLoan, monthlyEmi - interest);
        totalInterestPaid += interest;
        remainingLoan = Math.max(0, remainingLoan - principalPaid);
        emiThisMonth = interest + principalPaid;
      }

      const buyMonthCash = emiThisMonth + monthlyMaintenanceThisYear;
      const rentMonthCash = monthlyRentThisYear;

      buyCumulativeOutflow += buyMonthCash;
      rentCumulativeOutflow += rentMonthCash;

      // Renter portfolio compounds monthly + invests cash saved (or withdraws if rent > buy cash)
      rentPortfolio = rentPortfolio * (1 + monthlyInvestRate) + (buyMonthCash - rentMonthCash);
    }

    propertyValue = propertyValue * (1 + appreciationPct / 100);
    // Home equity net of estimated 1.5% resale brokerage/exit friction
    const buyNetWealth = Math.round(propertyValue * 0.985 - remainingLoan);
    const rentNetWealth = Math.round(rentPortfolio);
    const advantage = buyNetWealth - rentNetWealth;

    if (breakEvenYear === null && advantage >= 0) {
      breakEvenYear = year;
    }

    rows.push({
      year,
      buyCumulativeOutflow: Math.round(buyCumulativeOutflow),
      rentCumulativeOutflow: Math.round(rentCumulativeOutflow),
      propertyValue: Math.round(propertyValue),
      remainingLoanBalance: Math.round(remainingLoan),
      buyNetWealth,
      rentInvestmentPortfolio: rentNetWealth,
      wealthAdvantageBuy: advantage,
    });
  }

  const last = rows[rows.length - 1];
  return {
    loanAmount: Math.round(loanAmount),
    downPayment,
    upfrontBuyingCost,
    monthlyEmi: Math.round(monthlyEmi),
    firstYearMonthlyBuyOutflow: Math.round(monthlyEmi + maintenanceStart),
    totalInterestPaid: Math.round(totalInterestPaid),
    totalBuyOutflow: last.buyCumulativeOutflow,
    totalRentOutflow: last.rentCumulativeOutflow,
    breakEvenYear,
    endingNetWealthBuy: last.buyNetWealth,
    endingNetWealthRent: last.rentInvestmentPortfolio,
    netWealthDifference: last.wealthAdvantageBuy,
    rows,
  };
}

/** Compact INR formatter for KPI cards, charts, and tables */
export function formatInrCompact(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(abs >= 1e8 ? 1 : 2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(abs >= 1e6 ? 1 : 2)} L`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

export function formatInrFull(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${Math.round(Math.abs(value)).toLocaleString('en-IN')}`;
}
