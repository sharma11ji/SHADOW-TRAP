import {
  DIFFICULTIES,
  MAX_EQUIPPED_PERKS,
  MILESTONES,
  PERK_BY_ID,
  PERKS,
  SCENARIO_BY_ID,
  SCENARIOS,
} from './data';
import { calcNetWorth, calcTotalDebt } from './engine';
import type {
  MilestoneId,
  PerkId,
  RealtyGameState,
  RealtyRushSaveState,
  ScenarioId,
} from './types';

const VALID_MILESTONES = new Set<MilestoneId>(MILESTONES.map((m) => m.id));
const VALID_PERKS = new Set<PerkId>(PERKS.map((p) => p.id));
const VALID_SCENARIOS = new Set<ScenarioId>(SCENARIOS.map((s) => s.id));

export function createDefaultRealtySave(): RealtyRushSaveState {
  return {
    bestNetWorth: 0,
    runsPlayed: 0,
    runsWon: 0,
    totalPlotsBuilt: 0,
    totalDealsNegotiated: 0,
    unlockedMilestones: [],
    equippedPerks: [],
    completedScenarios: [],
    scenarioBests: {},
    soundMuted: false,
    activeRun: null,
    updatedAt: new Date().toISOString(),
  };
}

export function isPerkUnlocked(save: RealtyRushSaveState, perkId: PerkId): boolean {
  const def = PERK_BY_ID[perkId];
  return Boolean(def && save.unlockedMilestones.includes(def.unlockMilestone));
}

export function isScenarioUnlocked(save: RealtyRushSaveState, scenarioId: ScenarioId): boolean {
  const def = SCENARIO_BY_ID[scenarioId];
  if (!def) return false;
  if (!def.unlockMilestone) return true;
  return save.unlockedMilestones.includes(def.unlockMilestone);
}

export function compactRunForCloud(run: RealtyGameState | null): RealtyGameState | null {
  if (!run) return null;
  // Keep Firestore doc compact & fast while preserving full playability
  return {
    ...run,
    speed: 0,
    alerts: run.alerts.slice(0, 12),
    listings: run.listings.slice(0, 8),
    netWorthHistory: run.netWorthHistory.slice(-36),
    market: {
      ...run.market,
      history: run.market.history.slice(-36),
    },
  };
}

function sanitizeActiveRun(raw: unknown): RealtyGameState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<RealtyGameState>;
  if (
    typeof r.cash !== 'number' ||
    !Number.isFinite(r.cash) ||
    typeof r.month !== 'number' ||
    !Array.isArray(r.properties) ||
    !Array.isArray(r.localities) ||
    !r.market
  ) {
    return null;
  }
  const diff = r.difficulty && DIFFICULTIES[r.difficulty] ? r.difficulty : 'normal';
  const scenarioId = r.scenarioId && VALID_SCENARIOS.has(r.scenarioId) ? r.scenarioId : 'classic';
  return {
    ...(r as RealtyGameState),
    difficulty: diff,
    scenarioId,
    speed: 0, // Always load paused so player never gets surprised on resume
    alerts: Array.isArray(r.alerts) ? r.alerts.slice(0, 16) : [],
    listings: Array.isArray(r.listings) ? r.listings.slice(0, 10) : [],
    loans: Array.isArray(r.loans) ? r.loans : [],
    rivals: Array.isArray(r.rivals) ? r.rivals : [],
    equippedPerks: Array.isArray(r.equippedPerks)
      ? r.equippedPerks.filter((id): id is PerkId => VALID_PERKS.has(id)).slice(0, MAX_EQUIPPED_PERKS)
      : [],
    netWorthHistory: Array.isArray(r.netWorthHistory) ? r.netWorthHistory.slice(-48) : [],
    stats: {
      totalRentEarned: Number(r.stats?.totalRentEarned) || 0,
      plotsBuilt: Number(r.stats?.plotsBuilt) || 0,
      upgradesDone: Number(r.stats?.upgradesDone) || 0,
      dealsNegotiated: Number(r.stats?.dealsNegotiated) || 0,
      negotiationSavings: Number(r.stats?.negotiationSavings) || 0,
      eventsResolved: Number(r.stats?.eventsResolved) || 0,
      cleanRentMonths: Number(r.stats?.cleanRentMonths) || 0,
      survivedCrash: Boolean(r.stats?.survivedCrash),
      seizedCount: Number(r.stats?.seizedCount) || 0,
      propertiesSold: Number(r.stats?.propertiesSold) || 0,
    },
  };
}

export function sanitizeRealtySave(raw: unknown): RealtyRushSaveState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultRealtySave();
  }
  const s = raw as Partial<RealtyRushSaveState>;
  const unlockedMilestones = Array.isArray(s.unlockedMilestones)
    ? Array.from(new Set(s.unlockedMilestones.filter((m): m is MilestoneId => VALID_MILESTONES.has(m))))
    : [];
  const unlockedSet = new Set(unlockedMilestones);
  const equippedPerks = Array.isArray(s.equippedPerks)
    ? Array.from(
        new Set(
          s.equippedPerks.filter(
            (p): p is PerkId => VALID_PERKS.has(p) && unlockedSet.has(PERK_BY_ID[p].unlockMilestone),
          ),
        ),
      ).slice(0, MAX_EQUIPPED_PERKS)
    : [];
  const completedScenarios = Array.isArray(s.completedScenarios)
    ? Array.from(new Set(s.completedScenarios.filter((id): id is ScenarioId => VALID_SCENARIOS.has(id))))
    : [];
  const scenarioBests: Partial<Record<ScenarioId, number>> = {};
  if (s.scenarioBests && typeof s.scenarioBests === 'object') {
    for (const [k, v] of Object.entries(s.scenarioBests)) {
      if (VALID_SCENARIOS.has(k as ScenarioId) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        scenarioBests[k as ScenarioId] = Math.round(v);
      }
    }
  }
  return {
    bestNetWorth: Math.max(0, Math.round(Number(s.bestNetWorth) || 0)),
    runsPlayed: Math.max(0, Math.floor(Number(s.runsPlayed) || 0)),
    runsWon: Math.max(0, Math.floor(Number(s.runsWon) || 0)),
    totalPlotsBuilt: Math.max(0, Math.floor(Number(s.totalPlotsBuilt) || 0)),
    totalDealsNegotiated: Math.max(0, Math.floor(Number(s.totalDealsNegotiated) || 0)),
    unlockedMilestones,
    equippedPerks,
    completedScenarios,
    scenarioBests,
    soundMuted: Boolean(s.soundMuted),
    activeRun: sanitizeActiveRun(s.activeRun),
    updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
  };
}

export function toggleEquippedPerk(save: RealtyRushSaveState, perkId: PerkId): RealtyRushSaveState {
  if (!isPerkUnlocked(save, perkId)) return save;
  const exists = save.equippedPerks.includes(perkId);
  const next = exists
    ? save.equippedPerks.filter((id) => id !== perkId)
    : save.equippedPerks.length >= MAX_EQUIPPED_PERKS
      ? [...save.equippedPerks.slice(1), perkId]
      : [...save.equippedPerks, perkId];
  return {
    ...save,
    equippedPerks: next,
    updatedAt: new Date().toISOString(),
  };
}

export function evaluateRealtyMilestones(
  save: RealtyRushSaveState,
  run: RealtyGameState | null,
): { nextSave: RealtyRushSaveState; newlyUnlocked: MilestoneId[] } {
  const unlocked = new Set<MilestoneId>(save.unlockedMilestones);
  const newlyUnlocked: MilestoneId[] = [];
  const grant = (id: MilestoneId) => {
    if (!unlocked.has(id)) {
      unlocked.add(id);
      newlyUnlocked.push(id);
    }
  };

  const nw = run ? calcNetWorth(run) : save.bestNetWorth;
  const totalPlots = save.totalPlotsBuilt + (run?.stats.plotsBuilt ?? 0);
  const totalNegs = save.totalDealsNegotiated + (run?.stats.dealsNegotiated ?? 0);

  if (nw >= 10000000 || save.bestNetWorth >= 10000000) grant('first_crore');
  if (totalPlots >= 2) grant('master_builder');
  if ((run?.stats.cleanRentMonths ?? 0) >= 12) grant('full_house');
  if (totalNegs >= 3) grant('negotiation_shark');
  if (run && run.properties.length >= 3 && calcTotalDebt(run) === 0) grant('debt_free_mogul');
  if (run?.stats.survivedCrash) grant('crash_survivor');
  if (run?.ended && run.endSummary?.outcome === 'win') {
    grant('empire_win');
    if (run.scenarioId !== 'classic') grant('scenario_victor');
  }

  if (newlyUnlocked.length === 0) return { nextSave: save, newlyUnlocked: [] };
  return {
    nextSave: {
      ...save,
      unlockedMilestones: Array.from(unlocked),
      updatedAt: new Date().toISOString(),
    },
    newlyUnlocked,
  };
}

export function syncActiveRunIntoSave(
  prev: RealtyRushSaveState,
  run: RealtyGameState,
  commitEndedRun = false,
): { nextSave: RealtyRushSaveState; newlyUnlocked: MilestoneId[] } {
  const nw = calcNetWorth(run);
  let base: RealtyRushSaveState = {
    ...prev,
    bestNetWorth: Math.max(prev.bestNetWorth, nw),
    scenarioBests: {
      ...prev.scenarioBests,
      [run.scenarioId]: Math.max(prev.scenarioBests[run.scenarioId] ?? 0, nw),
    },
    activeRun: compactRunForCloud(run),
    updatedAt: new Date().toISOString(),
  };

  if (commitEndedRun && run.ended && run.endSummary) {
    base = {
      ...base,
      runsPlayed: base.runsPlayed + 1,
      runsWon: base.runsWon + (run.endSummary.outcome === 'win' ? 1 : 0),
      totalPlotsBuilt: base.totalPlotsBuilt + run.stats.plotsBuilt,
      totalDealsNegotiated: base.totalDealsNegotiated + run.stats.dealsNegotiated,
      completedScenarios:
        run.endSummary.outcome === 'win'
          ? Array.from(new Set([...base.completedScenarios, run.scenarioId]))
          : base.completedScenarios,
      activeRun: null,
    };
  }

  return evaluateRealtyMilestones(base, run);
}

export function mergeRealtySave(
  localRaw: RealtyRushSaveState | undefined,
  cloudRaw: RealtyRushSaveState | undefined,
): RealtyRushSaveState {
  const local = sanitizeRealtySave(localRaw);
  const cloud = sanitizeRealtySave(cloudRaw);
  const union = <T,>(a: T[], b: T[]): T[] => Array.from(new Set([...a, ...b]));

  const scenarioBests: Partial<Record<ScenarioId, number>> = { ...cloud.scenarioBests };
  for (const [k, v] of Object.entries(local.scenarioBests)) {
    const id = k as ScenarioId;
    scenarioBests[id] = Math.max(scenarioBests[id] ?? 0, v ?? 0);
  }

  const localTs = Date.parse(local.updatedAt || '') || 0;
  const cloudTs = Date.parse(cloud.updatedAt || '') || 0;
  const pickedActiveRun =
    local.activeRun && cloud.activeRun
      ? localTs >= cloudTs
        ? local.activeRun
        : cloud.activeRun
      : local.activeRun ?? cloud.activeRun;

  return sanitizeRealtySave({
    bestNetWorth: Math.max(local.bestNetWorth, cloud.bestNetWorth),
    runsPlayed: Math.max(local.runsPlayed, cloud.runsPlayed),
    runsWon: Math.max(local.runsWon, cloud.runsWon),
    totalPlotsBuilt: Math.max(local.totalPlotsBuilt, cloud.totalPlotsBuilt),
    totalDealsNegotiated: Math.max(local.totalDealsNegotiated, cloud.totalDealsNegotiated),
    unlockedMilestones: union(local.unlockedMilestones, cloud.unlockedMilestones),
    equippedPerks: localTs >= cloudTs ? local.equippedPerks : cloud.equippedPerks,
    completedScenarios: union(local.completedScenarios, cloud.completedScenarios),
    scenarioBests,
    soundMuted: local.soundMuted,
    activeRun: pickedActiveRun,
    updatedAt: new Date(Math.max(localTs, cloudTs, Date.now())).toISOString(),
  });
}
