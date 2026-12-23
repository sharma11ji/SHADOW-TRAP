export type TrollDeathCause = 'spike' | 'popup' | 'ceiling' | 'fake' | 'fall';

export type TrollScreen = 'home' | 'select' | 'play' | 'pause' | 'clear' | 'end';

export interface TrollRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TrollVanishPlatformDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TrollSpikeDef {
  x: number;
  y: number; // floor line Y; spikes rise upward
  w: number;
}

export interface TrollCeilingDef {
  x: number;
  w: number;
  trig: number;
}

export interface TrollFakeDoorDef {
  x: number;
  y: number;
}

export interface TrollGoalShyDef {
  tx: number;
  ty: number;
  range: number;
}

export interface TrollGoalDef {
  x: number;
  y: number;
  run?: TrollGoalShyDef;
}

export interface TrollLevelDef {
  id: number; // 1-based level number
  name: string;
  hint: string;
  start: readonly [number, number];
  solids: readonly TrollRect[];
  vanish?: readonly TrollVanishPlatformDef[];
  spikes?: readonly TrollSpikeDef[];
  popups?: readonly TrollSpikeDef[];
  ceilings?: readonly TrollCeilingDef[];
  fakeDoors?: readonly TrollFakeDoorDef[];
  goal: TrollGoalDef;
}

export interface TrollVanishRuntime extends TrollRect {
  state: 'idle' | 'armed' | 'gone';
  t: number;
}

export interface TrollPopupRuntime extends TrollSpikeDef {
  on: boolean;
  rise: number; // 0..1
}

export interface TrollCeilingRuntime extends TrollRect {
  trig: number;
  state: 'hang' | 'fall' | 'rest';
  seed: number;
}

export interface TrollGoalRuntime extends TrollRect {
  run: {
    tx: number;
    ty: number;
    range: number;
    fx: number;
    fy: number;
    state: 0 | 1 | 2; // 0 = idle, 1 = sliding, 2 = settled
    t: number;
  } | null;
}

export interface TrollPlayerRuntime extends TrollRect {
  vx: number;
  vy: number;
  onGround: boolean;
  face: 1 | -1;
  coyote: number;
  squash: number;
  dead: boolean;
  deadT: number;
  jumping: boolean;
  runAnim: number;
}

export interface TrollParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

export interface TrollInputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpBuffered: number;
}

export type TrollStepEvent =
  | { type: 'jump' }
  | { type: 'trap_crack' }
  | { type: 'trap_popup' }
  | { type: 'trap_ceiling' }
  | { type: 'ceiling_land' }
  | { type: 'door_shy'; toast: string }
  | { type: 'death'; cause: TrollDeathCause; toast: string }
  | { type: 'respawn' }
  | { type: 'win' };

export interface TrollRuntimeState {
  levelIndex: number;
  elapsedSec: number; // accumulates while alive/active during the level
  levelDeaths: number; // deaths since opening the level from menu (persists across auto-respawns)
  solids: TrollRect[];
  vanish: TrollVanishRuntime[];
  spikes: TrollSpikeDef[];
  popups: TrollPopupRuntime[];
  ceilings: TrollCeilingRuntime[];
  fakeDoors: TrollRect[];
  goal: TrollGoalRuntime;
  player: TrollPlayerRuntime;
  particles: TrollParticle[];
  shake: number;
  won: boolean;
  events: TrollStepEvent[];
}

export interface TrollHudSnapshot {
  levelIndex: number;
  levelName: string;
  hint: string;
  levelDeaths: number;
  totalDeaths: number;
  elapsedSec: number;
}

export interface TrollLevelProgress {
  cleared: boolean;
  stars: 0 | 1 | 2 | 3;
  bestTimeSec: number | null;
  bestDeaths: number | null;
  coinRewardClaimed: boolean;
}

export type TrollTouchButtonId = 'left' | 'right' | 'jump';

export interface TrollTouchButtonPlacement {
  xRatio: number; // 0..1 center X relative to viewport width
  yRatio: number; // 0..1 center Y relative to viewport height
  scale: number;  // multiplier around base size (clamped so final size >= 48px)
}

export interface TrollTouchSettings {
  customLayout?: Partial<Record<TrollTouchButtonId, TrollTouchButtonPlacement>>;
  sizeScale: number; // global size multiplier (0.85..1.4)
  opacity: number;   // idle opacity (0.15..0.85)
  swapSides: boolean; // left-handed mode: jump on left, arrows on right
}

export interface TrollModeSaveState {
  highestUnlockedLevel: number; // 1-based, starts at 1
  totalDeaths: number;
  levels: Record<number, TrollLevelProgress>;
  touchSettings?: TrollTouchSettings;
}
