import type { HoverboardId, RunnerRunSummary, ShadowRunnerSaveState } from './types';

export interface HoverboardDef {
  id: HoverboardId;
  name: string;
  hindiName: string;
  cost: number;
  deckColor: string;
  trimColor: string;
  glowColor: string;
  perkEn: string;
  perkHi: string;
}

export const HOVERBOARDS: readonly HoverboardDef[] = [
  {
    id: 'classic',
    name: 'Metro Cruiser',
    hindiName: 'मेट्रो क्रूज़र',
    cost: 0,
    deckColor: '#F59E0B',
    trimColor: '#EF4444',
    glowColor: '#FDE047',
    perkEn: 'Crash shield · 30s ride',
    perkHi: 'टकराव सुरक्षा · 30 सेकंड',
  },
  {
    id: 'flame',
    name: 'Turbo Flame',
    hindiName: 'टर्बो फ़्लेम',
    cost: 250,
    deckColor: '#EA580C',
    trimColor: '#FACC15',
    glowColor: '#FB923C',
    perkEn: 'Blazing spark trail',
    perkHi: 'तेज़ चिंगारी ट्रेल',
  },
  {
    id: 'neon',
    name: 'Cyber Surfer',
    hindiName: 'साइबर सर्फ़र',
    cost: 500,
    deckColor: '#0284C7',
    trimColor: '#22D3EE',
    glowColor: '#38BDF8',
    perkEn: 'Hyper neon drift',
    perkHi: 'हाइपर नियॉन ड्रिफ्ट',
  },
  {
    id: 'gold',
    name: 'Royal Star',
    hindiName: 'रॉयल स्टार',
    cost: 900,
    deckColor: '#CA8A04',
    trimColor: '#FEF08A',
    glowColor: '#FDE047',
    perkEn: 'Golden starlight wake',
    perkHi: 'गोल्डन स्टार वेक',
  },
] as const;

export const HOVERBOARD_BY_ID: Record<HoverboardId, HoverboardDef> = {
  classic: HOVERBOARDS[0],
  flame: HOVERBOARDS[1],
  neon: HOVERBOARDS[2],
  gold: HOVERBOARDS[3],
};

const VALID_BOARDS = new Set<HoverboardId>(['classic', 'flame', 'neon', 'gold']);

export function createDefaultShadowRunnerSave(): Required<ShadowRunnerSaveState> {
  return {
    bestScore: 0,
    bestDistanceM: 0,
    bestEmbers: 0,
    totalRuns: 0,
    totalDistanceM: 0,
    totalEmbersCollected: 0,
    keys: 3,
    hoverboards: 5,
    selectedBoard: 'classic',
    unlockedBoards: ['classic'],
  };
}

export function sanitizeShadowRunnerSave(input: unknown): Required<ShadowRunnerSaveState> {
  if (!input || typeof input !== 'object') {
    return createDefaultShadowRunnerSave();
  }
  const raw = input as Partial<ShadowRunnerSaveState>;
  const safeInt = (val: unknown, fallback = 0): number => {
    if (val === undefined || val === null) return fallback;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
  };
  const unlockedRaw = Array.isArray(raw.unlockedBoards)
    ? raw.unlockedBoards.filter((b): b is HoverboardId => VALID_BOARDS.has(b as HoverboardId))
    : [];
  const unlockedBoards: HoverboardId[] = unlockedRaw.includes('classic')
    ? Array.from(new Set(unlockedRaw))
    : ['classic', ...Array.from(new Set(unlockedRaw))];
  const selectedBoard: HoverboardId =
    typeof raw.selectedBoard === 'string' &&
    VALID_BOARDS.has(raw.selectedBoard as HoverboardId) &&
    unlockedBoards.includes(raw.selectedBoard as HoverboardId)
      ? (raw.selectedBoard as HoverboardId)
      : 'classic';

  return {
    bestScore: safeInt(raw.bestScore, 0),
    bestDistanceM: safeInt(raw.bestDistanceM, 0),
    bestEmbers: safeInt(raw.bestEmbers, 0),
    totalRuns: safeInt(raw.totalRuns, 0),
    totalDistanceM: safeInt(raw.totalDistanceM, 0),
    totalEmbersCollected: safeInt(raw.totalEmbersCollected, 0),
    keys: safeInt(raw.keys, 3),
    hoverboards: safeInt(raw.hoverboards, 5),
    selectedBoard,
    unlockedBoards,
  };
}

export function applyRunnerRunToSave(
  prev: ShadowRunnerSaveState | undefined,
  summary: RunnerRunSummary,
): Required<ShadowRunnerSaveState> {
  const base = sanitizeShadowRunnerSave(prev);
  return {
    ...base,
    bestScore: Math.max(base.bestScore, Math.floor(summary.score)),
    bestDistanceM: Math.max(base.bestDistanceM, Math.floor(summary.distanceM)),
    bestEmbers: Math.max(base.bestEmbers, Math.floor(summary.embersCollected)),
    totalRuns: base.totalRuns + 1,
    totalDistanceM: base.totalDistanceM + Math.max(0, Math.floor(summary.distanceM)),
    totalEmbersCollected: base.totalEmbersCollected + Math.max(0, Math.floor(summary.embersCollected)),
    keys: base.keys + Math.max(0, Math.floor(summary.keysCollected ?? 0)),
  };
}

export function mergeShadowRunnerSave(
  local: ShadowRunnerSaveState | undefined,
  cloud: ShadowRunnerSaveState | undefined,
): Required<ShadowRunnerSaveState> {
  const a = sanitizeShadowRunnerSave(local);
  const b = sanitizeShadowRunnerSave(cloud);
  const mergedBoards = Array.from(new Set<HoverboardId>([...a.unlockedBoards, ...b.unlockedBoards]));
  return {
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestDistanceM: Math.max(a.bestDistanceM, b.bestDistanceM),
    bestEmbers: Math.max(a.bestEmbers, b.bestEmbers),
    totalRuns: Math.max(a.totalRuns, b.totalRuns),
    totalDistanceM: Math.max(a.totalDistanceM, b.totalDistanceM),
    totalEmbersCollected: Math.max(a.totalEmbersCollected, b.totalEmbersCollected),
    keys: Math.max(a.keys, b.keys),
    hoverboards: Math.max(a.hoverboards, b.hoverboards),
    selectedBoard: a.selectedBoard,
    unlockedBoards: mergedBoards,
  };
}
