export type DifficultyId = 'easy' | 'normal' | 'hard';
export type MarketPhaseId = 'boom' | 'normal' | 'slowdown' | 'crash';
export type PropertyTypeId = 'flat' | 'shop' | 'house' | 'plot' | 'commercial';
export type BuildPlanId = 'house' | 'flats' | 'shop_row' | 'commercial';
export type UpgradeId = 'interior' | 'parking' | 'room' | 'solar' | 'security' | 'rooftop';
export type PerkId =
  | 'builder_discount'
  | 'silver_tongue'
  | 'bankers_favorite'
  | 'tenant_magnet'
  | 'quick_contractor'
  | 'seed_investor';
export type ScenarioId = 'classic' | 'land_rush' | 'crash_survival' | 'commercial_king' | 'cash_only';
export type MilestoneId =
  | 'first_crore'
  | 'master_builder'
  | 'full_house'
  | 'negotiation_shark'
  | 'debt_free_mogul'
  | 'crash_survivor'
  | 'scenario_victor'
  | 'empire_win';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  cash: number;
  target: number;
  starterLoan: number;
  eventChance: number;
  crashSeverity: number;
  rivalSpeed: number;
  desc: string;
}

export interface MarketPhaseDef {
  id: MarketPhaseId;
  label: string;
  monthlyApp: number;
  rentMult: number;
  rate: number;
  minM: number;
  maxM: number;
  color: string;
  floorBias: number;
}

export interface PropertyTypeDef {
  id: PropertyTypeId;
  label: string;
  minArea: number;
  maxArea: number;
  basePriceSqFt: number;
  yieldMonthly: number;
  maintRate: number;
  wear: number;
  desc: string;
}

export interface BuildPlanDef {
  id: BuildPlanId;
  label: string;
  resultType: Exclude<PropertyTypeId, 'plot'>;
  costMult: number; // multiplied by plot current value
  minCost: number;
  months: number;
  areaFactor: number;
  valueMult: number; // post-build market value relative to (plot + cost)
  rentBonus: number;
  desc: string;
}

export interface UpgradeDef {
  id: UpgradeId;
  label: string;
  maxTier: number;
  costPct: number;
  minCost: number;
  months: number;
  condBonus: number;
  valueBonus: number;
  rentBonus: number;
  desc: string;
  compatibleTypes: PropertyTypeId[];
}

export interface PerkDef {
  id: PerkId;
  label: string;
  shortDesc: string;
  unlockMilestone: MilestoneId;
}

export interface MilestoneDef {
  id: MilestoneId;
  label: string;
  desc: string;
  unlocksPerk?: PerkId;
  unlocksScenario?: ScenarioId;
}

export interface ScenarioDef {
  id: ScenarioId;
  label: string;
  tagline: string;
  maxMonths: number;
  targetNetWorth: number;
  minMonthlyRent?: number;
  noLoansAllowed?: boolean;
  startInCrash?: boolean;
  startWithTwoPlots?: boolean;
  startingCashDelta?: number;
  unlockMilestone?: MilestoneId;
}

export interface Locality {
  id: string;
  name: string;
  desc: string;
  priceIndex: number;
  baseGrowth: number;
  demand: number;
  risk: number;
  trend: number;
  mapX: number;
  mapY: number;
  color: string;
  boomBoostMonths: number;
}

export interface Tenant {
  name: string;
  profile: 'steady' | 'premium' | 'budget';
  reliability: number; // 0..1
  monthlyRent: number;
  depositHeld: number;
  leaseMonthsLeft: number;
  leaseTotalMonths: number;
  missedMonths: number;
  lateFlag: boolean;
}

export interface TenantOffer {
  id: string;
  name: string;
  profile: 'steady' | 'premium' | 'budget';
  monthlyRent: number;
  depositAmount: number;
  depositMonths: number;
  reliability: number;
  leaseMonths: number;
  trait: string;
}

export interface ActiveJob {
  kind: 'repair' | 'upgrade' | 'build';
  upgradeId?: UpgradeId;
  buildPlanId?: BuildPlanId;
  label: string;
  monthsLeft: number;
  totalMonths: number;
  cost: number;
}

export interface Property {
  id: string;
  title: string;
  type: PropertyTypeId;
  localityId: string;
  area: number;
  purchasePrice: number;
  value: number;
  condition: number; // 0..100
  upgrades: Partial<Record<UpgradeId, number>>; // tier 1..maxTier
  listedForRent: boolean;
  tenant: Tenant | null;
  tenantOffers: TenantOffer[];
  offersRefreshedMonth: number;
  renovation: ActiveJob | null;
  monthsOwned: number;
  totalRentEarned: number;
  totalMaintPaid: number;
  hiddenDefect: boolean;
  defectExposed: boolean;
  everBuiltFromPlot?: boolean;
}

export interface Loan {
  id: string;
  propId: string;
  propTitle: string;
  principal: number;
  remaining: number;
  annualRate: number;
  emi: number;
  tenureMonths: number;
  monthsLeft: number;
  missedCount: number;
}

export interface Listing {
  id: string;
  title: string;
  type: PropertyTypeId;
  localityId: string;
  area: number;
  fairValue: number;
  askingPrice: number;
  condition: number;
  tag: 'deal' | 'auction' | 'risky' | 'normal';
  hiddenDefect: boolean;
  monthsOnMarket: number;
  sellerPatience: number;
  sellerFloor: number;
  lastCounter: number | null;
  negotiatedPrice: number | null;
  roundsUsed: number;
}

export interface Rival {
  id: string;
  name: string;
  style: string;
  cash: number;
  propertiesValue: number;
  propCount: number;
  color: string;
  riskBias: number;
  lastAction: string;
}

export interface MarketState {
  phase: MarketPhaseId;
  monthsInPhase: number;
  phaseDuration: number;
  index: number;
  baseInterestRate: number;
  taxMultiplier: number;
  history: number[];
}

export interface AlertItem {
  id: string;
  month: number;
  text: string;
  kind: 'info' | 'good' | 'warn' | 'bad';
}

export interface EventChoice {
  label: string;
  hint: string;
  effectText: string;
}

export interface ActiveEvent {
  id: string;
  title: string;
  body: string;
  tag: string;
  propId?: string;
  localityId?: string;
  choices: EventChoice[];
}

export interface EndSummary {
  outcome: 'win' | 'bankrupt' | 'timeout';
  title: string;
  reason: string;
  netWorth: number;
  cash: number;
  debt: number;
  propCount: number;
  monthsPlayed: number;
  totalRentEarned: number;
  plotsBuilt: number;
  negotiationSavings: number;
  newMilestones: MilestoneId[];
}

export interface RealtyStats {
  totalRentEarned: number;
  plotsBuilt: number;
  upgradesDone: number;
  dealsNegotiated: number;
  negotiationSavings: number;
  eventsResolved: number;
  cleanRentMonths: number;
  survivedCrash: boolean;
  seizedCount: number;
  propertiesSold: number;
}

export interface RealtyGameState {
  version: number;
  difficulty: DifficultyId;
  scenarioId: ScenarioId;
  equippedPerks: PerkId[];
  month: number;
  maxMonths: number;
  targetNetWorth: number;
  minMonthlyRent: number;
  noLoansAllowed: boolean;
  cash: number;
  creditScore: number;
  speed: 0 | 1 | 2 | 4;
  seq: number;
  market: MarketState;
  localities: Locality[];
  properties: Property[];
  loans: Loan[];
  listings: Listing[];
  rivals: Rival[];
  alerts: AlertItem[];
  pendingEvent: ActiveEvent | null;
  lastRentIncome: number;
  lastExpenses: number;
  lastEmiPaid: number;
  lastCashDelta: number;
  netWorthHistory: number[];
  stats: RealtyStats;
  ended: boolean;
  endSummary: EndSummary | null;
}

/** Compact save structure embedded in SaveData for localStorage + Firebase cloud sync */
export interface RealtyRushSaveState {
  bestNetWorth: number;
  runsPlayed: number;
  runsWon: number;
  totalPlotsBuilt: number;
  totalDealsNegotiated: number;
  unlockedMilestones: MilestoneId[];
  equippedPerks: PerkId[];
  completedScenarios: ScenarioId[];
  scenarioBests: Partial<Record<ScenarioId, number>>;
  soundMuted: boolean;
  activeRun: RealtyGameState | null;
  updatedAt: string;
}

export interface CreditTerms {
  rateBonus: number; // negative = cheaper loan
  minDownPct: number;
  maxLtv: number;
  rating: string;
}
