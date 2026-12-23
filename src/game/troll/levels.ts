import type { TrollDeathCause, TrollLevelDef } from './types';

export const TROLL_WIDTH = 800;
export const TROLL_HEIGHT = 450;
export const TROLL_GROUND_Y = 380;

export const TROLL_PHYSICS = {
  playerW: 22,
  playerH: 28,
  speed: 230,
  groundAccel: 2800,
  airAccel: 1800,
  groundFriction: 2600,
  airFriction: 700,
  gravity: 1800,
  jumpVelocity: 640,
  maxFallSpeed: 900,
  jumpCutVelocity: -230,
  coyoteSec: 0.1,
  jumpBufferSec: 0.1,
  fixedDt: 1 / 120,
  maxFrameDt: 1 / 30,
  hazardShrinkPx: 2,
  vanishDelaySec: 0.5,
  spikeHeightPx: 16,
  popupHeightPx: 20,
  popupTriggerRangePx: 95,
  popupRiseSec: 0.09,
  popupLethalRatio: 0.6,
  ceilingHeightPx: 60,
  ceilingFallSpeed: 1100,
  doorW: 34,
  doorH: 58,
  shySlideSec: 0.4,
  respawnDelaySec: 0.7,
  fallKillY: TROLL_HEIGHT + 40,
} as const;

export const TROLL_COLORS = {
  desk: '#14203a',
  paper: '#dde8ef',
  paperHi: '#f7fbfd',
  grid: '#c2d1db',
  ink: '#1b2a49',
  danger: '#e0245e',
  doorGreen: '#2bb673',
  highlight: '#f6c000',
  pencilRgb: '27,42,73',
} as const;

export const TROLL_COIN_REWARD = 25;
export const TROLL_SHY_DOOR_TOAST = 'Darwaza sharma gaya!';

const G = TROLL_GROUND_Y;

/**
 * Data-driven Troll Mode levels. Add new objects here to expand Troll Mode
 * without touching simulation or rendering code.
 */
export const TROLL_LEVELS: readonly TrollLevelDef[] = [
  {
    id: 1,
    name: 'Trust Nothing',
    hint: 'Zameen pakki dikhti hai. Darwaza bhi.',
    start: [40, G - 28],
    solids: [
      { x: 0, y: G, w: 300, h: 70 },
      { x: 440, y: G, w: 360, h: 70 },
    ],
    vanish: [{ x: 300, y: G, w: 140, h: 70 }],
    spikes: [{ x: 190, y: G, w: 36 }],
    ceilings: [{ x: 520, w: 60, trig: 470 }],
    fakeDoors: [{ x: 640, y: G - 58 }],
    goal: { x: 744, y: G - 58 },
  },
  {
    id: 2,
    name: 'Surprise Popups',
    hint: 'Zameen ko tumse dikkat hai.',
    start: [40, G - 28],
    solids: [
      { x: 0, y: G, w: 330, h: 70 },
      { x: 650, y: G, w: 150, h: 70 },
    ],
    popups: [
      { x: 150, y: G, w: 36 },
      { x: 240, y: G, w: 36 },
    ],
    vanish: [
      { x: 350, y: G, w: 60, h: 70 },
      { x: 440, y: G, w: 60, h: 70 },
      { x: 530, y: G, w: 60, h: 70 },
    ],
    ceilings: [{ x: 700, w: 50, trig: 650 }],
    goal: { x: 762, y: G - 58 },
  },
  {
    id: 3,
    name: 'The Fake Exit',
    hint: 'Paas wala exit jhootha hai. Upar dekho.',
    start: [40, G - 28],
    solids: [
      { x: 0, y: G, w: 800, h: 70 },
      { x: 100, y: 290, w: 100, h: 16 },
      { x: 60, y: 115, w: 120, h: 16 },
    ],
    vanish: [{ x: 250, y: 200, w: 90, h: 16 }],
    spikes: [{ x: 330, y: G, w: 36 }],
    popups: [{ x: 450, y: G, w: 36 }],
    fakeDoors: [{ x: 700, y: G - 58 }],
    goal: { x: 70, y: 115 - 58 },
  },
  {
    id: 4,
    name: 'Crumbling Bridges',
    hint: 'Rukna mat. Darwaza sharmila hai.',
    start: [40, G - 28],
    solids: [
      { x: 0, y: G, w: 130, h: 70 },
      { x: 670, y: G, w: 130, h: 70 },
      { x: 735, y: 290, w: 65, h: 16 },
    ],
    vanish: [
      { x: 150, y: G, w: 70, h: 70 },
      { x: 260, y: G, w: 70, h: 70 },
      { x: 370, y: G, w: 70, h: 70 },
      { x: 480, y: G, w: 70, h: 70 },
      { x: 590, y: G, w: 70, h: 70 },
    ],
    goal: {
      x: 720,
      y: G - 58,
      run: { tx: 762, ty: 290 - 58, range: 100 },
    },
  },
  {
    id: 5,
    name: 'Maximum Troll',
    hint: 'Ab tak jo seekha, sab trap hai.',
    start: [40, G - 28],
    solids: [
      { x: 0, y: G, w: 240, h: 70 },
      { x: 560, y: G, w: 240, h: 70 },
      { x: 745, y: 290, w: 55, h: 16 },
      { x: 660, y: 205, w: 70, h: 16 },
    ],
    popups: [{ x: 140, y: G, w: 36 }],
    vanish: [
      { x: 260, y: G, w: 70, h: 70 },
      { x: 350, y: G, w: 70, h: 70 },
      { x: 440, y: G, w: 70, h: 70 },
    ],
    ceilings: [{ x: 620, w: 60, trig: 575 }],
    fakeDoors: [{ x: 700, y: G - 58 }],
    goal: {
      x: 762,
      y: 290 - 58,
      run: { tx: 685, ty: 205 - 58, range: 90 },
    },
  },
];

export const TROLL_DEATH_LINES: Record<TrollDeathCause, readonly string[]> = {
  spike: [
    'Nokeeli cheez pe bharosa kar liya?',
    'Spikes toh spikes hain bhai.',
    'Aankhein khol ke koodo yaar!',
    'Lagta hai pair chubh gaya!',
  ],
  popup: [
    'Yeh kaante abhi tak chhupe hue the!',
    'Zameen ke neeche bhi daant hain.',
    'Surprise! Kaisa laga?',
    'Itni aasani se nikalne nahi dunga!',
  ],
  ceiling: [
    'Chhat ko tumse pyaar ho gaya!',
    'Upar dekha tha? Ab der ho gayi.',
    'Gravity ne dhokha de diya!',
    'Bhaag lete toh bach jaate!',
  ],
  fake: [
    'Woh darwaza jhootha tha bhai!',
    'Har hara darwaza exit nahi hota.',
    'Nakli exit pakad liya, wah!',
    'Darwaze bhi aajkal jhooth bolte hain.',
  ],
  fall: [
    'Zameen ne chat chhod di.',
    'Neeche sirf gaddha tha, dost.',
    'Hawa mein chalne ki koshish?',
    'Phir se gir gaye!',
  ],
};

export function pickTrollDeathLine(
  cause: TrollDeathCause,
  randomFn: () => number = Math.random,
): string {
  const pool = TROLL_DEATH_LINES[cause] ?? TROLL_DEATH_LINES.fall;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(randomFn() * pool.length)));
  return pool[idx];
}

export const TROLL_TAGLINE = 'Har level jhooth bolta hai. Kisi cheez par bharosa mat karo.';
