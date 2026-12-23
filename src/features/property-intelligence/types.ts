/**
 * Domain types for the Property Intelligence dashboard.
 * Structured so mock data can be swapped for a live REST / GraphQL backend without changing UI components.
 */

export type ModuleId =
  | 'market'
  | 'compare'
  | 'appreciation'
  | 'circle-rate'
  | 'developments'
  | 'buy-vs-rent';

export type CityId = 'bengaluru' | 'ncr' | 'mumbai' | 'pune';

export type PropertySegment = 'apartment' | 'villa' | 'plot' | 'commercial';

export type ScenarioId = 'conservative' | 'base' | 'bullish';

export type ProjectCategory =
  | 'metro'
  | 'highway'
  | 'commercial'
  | 'school'
  | 'hospital';

export type ProjectStatus =
  | 'proposed'
  | 'approved'
  | 'under_construction'
  | 'nearing_completion';

export interface MarketQuarterPoint {
  period: string; // e.g. 'Q1 2024'
  avgPricePerSqft: number; // INR / sq.ft.
  transactionVolume: number; // registered units
  activeInventory: number; // active listings
  absorptionRatePct: number; // % of inventory sold per quarter
  rentalIndex: number; // indexed to 100
}

export interface CityMarketSnapshot {
  id: CityId;
  name: string;
  region: string;
  currency: 'INR';
  avgPricePerSqft: number;
  yoyPriceChangePct: number;
  activeInventoryUnits: number;
  monthsOfSupply: number;
  demandScore: number; // 0-100 composite demand index
  avgRentalYieldPct: number;
  avgStampDutyMalePct: number;
  avgStampDutyFemalePct: number;
  registrationFeePct: number;
  lastUpdated: string;
  quarterlyHistory: MarketQuarterPoint[];
  segmentBreakdown: Array<{
    segment: PropertySegment;
    label: string;
    avgPricePerSqft: number;
    sharePct: number;
    yoyChangePct: number;
  }>;
}

export interface LocalityMetrics {
  id: string;
  cityId: CityId;
  name: string;
  corridor: string;
  avgPriceInr: number; // typical 2/3 BHK ticket size
  avgSizeSqft: number;
  pricePerSqft: number;
  circleRatePerSqft: number; // government ready reckoner rate
  monthlyRentInr: number;
  rentalYieldPct: number; // gross annual yield %
  connectivityScore: number; // 0-100
  amenitiesScore: number; // 0-100
  livabilityScore: number; // 0-100
  yoyChangePct: number;
  historicalCagr5Y: number; // %
  projectedCagrBase: number; // %
  inventoryMonths: number;
  demandTrend: 'rising' | 'steady' | 'cooling';
  /** Normalized 0-100 schematic coordinates for the corridor ranking map */
  mapX: number;
  mapY: number;
  /** Historical indexed price/sq.ft. over last 5 years */
  history5Y: Array<{
    year: number;
    pricePerSqft: number;
  }>;
  notes: string;
}

export interface DevelopmentProject {
  id: string;
  cityId: CityId;
  localityIds: string[];
  name: string;
  category: ProjectCategory;
  status: ProjectStatus;
  completionYear: number;
  distanceKm: number;
  estimatedImpactPct: number; // expected property value uplift (%)
  impactRating: 'High' | 'Medium' | 'Low';
  scaleLabel: string; // e.g. '42 km corridor · ₹18,500 Cr'
  summary: string;
}

export interface PropertyDataset {
  cities: CityMarketSnapshot[];
  localities: LocalityMetrics[];
  projects: DevelopmentProject[];
  assumptionsNote: string;
  isMockData: boolean;
}

export interface BuyVsRentInputs {
  propertyPrice: number; // INR
  downPaymentPct: number; // 5-90
  loanInterestRatePct: number; // 0-20
  loanTenureYears: number; // 1-30
  monthlyRent: number; // INR
  rentGrowthPct: number; // 0-15
  appreciationPct: number; // -5 to 20
  stampDutyPct: number; // default 6%
  maintenanceMonthly: number; // default derived/user editable
  investmentReturnPct: number; // opportunity cost return on down payment + savings
  horizonYears: number; // default max(15, tenure)
}

export interface BuyVsRentYearRow {
  year: number;
  buyCumulativeOutflow: number;
  rentCumulativeOutflow: number;
  propertyValue: number;
  remainingLoanBalance: number;
  buyNetWealth: number; // property value - loan balance - cumulative non-equity outflow adjusted
  rentInvestmentPortfolio: number; // down payment + monthly cashflow diff compounded
  wealthAdvantageBuy: number; // buyNetWealth - rentInvestmentPortfolio (positive => buying wins)
}

export interface BuyVsRentResult {
  loanAmount: number;
  downPayment: number;
  upfrontBuyingCost: number; // stamp duty + registration
  monthlyEmi: number;
  firstYearMonthlyBuyOutflow: number;
  totalInterestPaid: number;
  totalBuyOutflow: number;
  totalRentOutflow: number;
  breakEvenYear: number | null; // first year buyNetWealth >= rentInvestmentPortfolio
  endingNetWealthBuy: number;
  endingNetWealthRent: number;
  netWealthDifference: number; // buy - rent
  rows: BuyVsRentYearRow[];
}

export interface AppreciationHorizonPoint {
  horizonYears: 1 | 3 | 5 | 10;
  label: string;
  projectedPricePerSqft: number;
  projectedTicketInr: number;
  absoluteGainInr: number;
  totalReturnPct: number;
  cagrPct: number;
}

export interface CircleRateGapSummary {
  locality: LocalityMetrics;
  gapPerSqft: number;
  gapPct: number; // (market - circle) / circle * 100
  isFlagged: boolean; // true when |gapPct| >= threshold
  severity: 'normal' | 'moderate' | 'high';
  circleTotalValue: number;
  marketTotalValue: number;
  stampDutyOnCircle: number;
  stampDutyOnMarket: number;
  effectiveDutyBase: number;
  effectiveStampDuty: number;
  registrationFee: number;
  totalGovtCharges: number;
  additionalDutyDueToMarketGap: number;
}
