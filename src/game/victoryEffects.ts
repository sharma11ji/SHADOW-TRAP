import type { ParticleDensity } from './types';

export type VictoryParticleKind = 'confetti' | 'spark' | 'star';

export interface VictoryParticleSpec {
  id: number;
  kind: VictoryParticleKind;
  /** Normalized horizontal origin (0..1 of viewport width) */
  originX: number;
  /** Normalized vertical origin (0..1 of viewport height) */
  originY: number;
  /** Initial velocity in CSS px / sec */
  vx: number;
  vy: number;
  /** Size in CSS px */
  size: number;
  /** Secondary dimension for confetti ribbon aspect ratio */
  aspect: number;
  rotation: number;
  rotationSpeed: number;
  /** Delay before spawn (seconds) */
  delay: number;
  /** Lifetime (seconds) */
  life: number;
  /** Sinusoidal flutter phase & frequency */
  flutterPhase: number;
  flutterFreq: number;
  color: string;
  /** Gravity multiplier */
  gravity: number;
  /** Air drag per second (0..1 retained roughly) */
  drag: number;
}

export interface VictoryBurstConfig {
  stars: number;
  isGrandVictory?: boolean;
  isNewPersonalRecord?: boolean;
  hasWorldReward?: boolean;
  reducedEffects?: boolean;
  particleDensity?: ParticleDensity;
  seed?: number;
}

const STANDARD_PALETTE = ['#38BDF8', '#A78BFA', '#7C3AED', '#F8FAFC', '#60A5FA'] as const;
const CELEBRATION_PALETTE = [
  '#FBBF24',
  '#38BDF8',
  '#A78BFA',
  '#FB923C',
  '#34D399',
  '#F8FAFC',
] as const;

const DENSITY_MULTIPLIER: Record<ParticleDensity, number> = {
  low: 0.45,
  medium: 0.72,
  high: 1.0,
};

function makeSeededPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes celebratory particle count scaled by victory tier and accessibility settings.
 * Returns 0 when reducedEffects is enabled.
 */
export function getVictoryParticleCount(config: VictoryBurstConfig): number {
  if (config.reducedEffects) return 0;

  const stars = Math.max(1, Math.min(3, Math.floor(config.stars || 1)));
  let base = stars === 3 ? 64 : stars === 2 ? 44 : 28;
  if (config.isNewPersonalRecord) base += 12;
  if (config.hasWorldReward) base += 18;
  if (config.isGrandVictory) base += 28;

  const density = config.particleDensity ?? 'high';
  const scaled = Math.round(base * (DENSITY_MULTIPLIER[density] ?? 1));
  return Math.max(0, Math.min(110, scaled));
}

/**
 * Generates deterministic multi-origin celebratory particle specs (side cannons + center halo burst).
 */
export function createVictoryParticles(config: VictoryBurstConfig): VictoryParticleSpec[] {
  const count = getVictoryParticleCount(config);
  if (count <= 0) return [];

  const stars = Math.max(1, Math.min(3, Math.floor(config.stars || 1)));
  const isHighTier =
    stars >= 3 || Boolean(config.isGrandVictory) || Boolean(config.hasWorldReward);
  const palette = isHighTier ? CELEBRATION_PALETTE : STANDARD_PALETTE;
  const rand = makeSeededPrng(
    config.seed ??
      (stars * 997 +
        (config.isGrandVictory ? 7919 : 0) +
        (config.isNewPersonalRecord ? 1301 : 0) +
        (config.hasWorldReward ? 3571 : 0)),
  );

  const particles: VictoryParticleSpec[] = [];
  for (let i = 0; i < count; i++) {
    // Distribute between left cannon, right cannon, and central radial burst
    const lane = i % 3;
    const isCenter = lane === 2;
    const originX = isCenter ? 0.5 + (rand() - 0.5) * 0.14 : lane === 0 ? 0.18 : 0.82;
    const originY = isCenter ? 0.44 + (rand() - 0.5) * 0.08 : 0.62 + (rand() - 0.5) * 0.06;

    const kindRoll = rand();
    const kind: VictoryParticleKind = isHighTier
      ? kindRoll < 0.2
        ? 'star'
        : kindRoll < 0.52
          ? 'spark'
          : 'confetti'
      : kindRoll < 0.1
        ? 'star'
        : kindRoll < 0.48
          ? 'spark'
          : 'confetti';

    let vx: number;
    let vy: number;
    if (isCenter) {
      const angle = rand() * Math.PI * 2;
      const speed = (kind === 'confetti' ? 170 : 140) + rand() * 240;
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed - 110;
    } else {
      const dir = lane === 0 ? 1 : -1;
      const angle = -Math.PI * (0.28 + rand() * 0.24);
      const speed = 260 + rand() * 290;
      vx = Math.cos(angle) * speed * dir * (0.65 + rand() * 0.45);
      vy = Math.sin(angle) * speed;
    }

    const size =
      kind === 'confetti'
        ? 6 + rand() * 5
        : kind === 'star'
          ? 7 + rand() * 5
          : 2.5 + rand() * 2.5;

    particles.push({
      id: i,
      kind,
      originX,
      originY,
      vx,
      vy,
      size,
      aspect: kind === 'confetti' ? 0.42 + rand() * 0.28 : 1,
      rotation: rand() * Math.PI * 2,
      rotationSpeed: (rand() - 0.5) * (kind === 'confetti' ? 10 : 4.5),
      delay: (isCenter ? 0.04 : 0.12) + rand() * 0.26,
      life: 1.35 + rand() * 1.15,
      flutterPhase: rand() * Math.PI * 2,
      flutterFreq: 3.5 + rand() * 3.5,
      color: palette[Math.floor(rand() * palette.length)],
      gravity: kind === 'spark' ? 240 : kind === 'star' ? 180 : 390,
      drag: kind === 'confetti' ? 1.45 : 1.1,
    });
  }

  return particles;
}

export const VICTORY_MAX_ACTIVE_PARTICLES = 180;

export interface ClickBurstConfig {
  /** Normalized horizontal click point (0..1) */
  originX: number;
  /** Normalized vertical click point (0..1) */
  originY: number;
  isHighTier?: boolean;
  reducedEffects?: boolean;
  particleDensity?: ParticleDensity;
  count?: number;
  seed?: number;
}

/**
 * Generates a localized radial confetti + spark + star pop at a player tap/click location.
 */
export function createClickBurstParticles(config: ClickBurstConfig): VictoryParticleSpec[] {
  if (config.reducedEffects) return [];
  const density = config.particleDensity ?? 'high';
  const rawBase = config.count ?? 22;
  const count = Math.max(
    4,
    Math.min(40, Math.round(rawBase * (DENSITY_MULTIPLIER[density] ?? 1))),
  );
  const clampedX = Math.max(0.02, Math.min(0.98, Number.isFinite(config.originX) ? config.originX : 0.5));
  const clampedY = Math.max(0.02, Math.min(0.98, Number.isFinite(config.originY) ? config.originY : 0.5));
  const isHighTier = Boolean(config.isHighTier);
  const palette = isHighTier ? CELEBRATION_PALETTE : STANDARD_PALETTE;
  const rand = makeSeededPrng(config.seed ?? Date.now());

  const particles: VictoryParticleSpec[] = [];
  for (let i = 0; i < count; i++) {
    const roll = rand();
    const kind: VictoryParticleKind =
      roll < 0.28 ? 'star' : roll < 0.58 ? 'spark' : 'confetti';
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const speed = (kind === 'confetti' ? 140 : 120) + rand() * 210;
    const size =
      kind === 'confetti'
        ? 5.5 + rand() * 4.5
        : kind === 'star'
          ? 6 + rand() * 4.5
          : 2.2 + rand() * 2.2;

    particles.push({
      id: i,
      kind,
      originX: clampedX,
      originY: clampedY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 95,
      size,
      aspect: kind === 'confetti' ? 0.42 + rand() * 0.28 : 1,
      rotation: rand() * Math.PI * 2,
      rotationSpeed: (rand() - 0.5) * (kind === 'confetti' ? 11 : 5),
      delay: 0,
      life: 0.95 + rand() * 0.75,
      flutterPhase: rand() * Math.PI * 2,
      flutterFreq: 4 + rand() * 3.5,
      color: palette[Math.floor(rand() * palette.length)],
      gravity: kind === 'spark' ? 210 : kind === 'star' ? 150 : 350,
      drag: kind === 'confetti' ? 1.55 : 1.2,
    });
  }

  return particles;
}

/**
 * Applies a subtle radial scatter + swipe-swirl impulse to a particle inside the pointer radius.
 * Returns true if the particle was affected.
 */
export function applyPointerImpulse(
  particle: { x: number; y: number; vx: number; vy: number; rotationSpeed: number },
  pointerX: number,
  pointerY: number,
  pointerVx: number,
  pointerVy: number,
  radius = 110,
  dt = 0.016,
): boolean {
  const dx = particle.x - pointerX;
  const dy = particle.y - pointerY;
  const distSq = dx * dx + dy * dy;
  if (distSq <= 0.0001 || distSq >= radius * radius) return false;

  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / radius;
  const nx = dx / dist;
  const ny = dy / dist;
  const frameScale = Math.min(2.5, Math.max(0.25, dt * 60));

  // Gentle push outward plus slight follow-through along the pointer swipe vector
  const push = falloff * 26 * frameScale;
  particle.vx += nx * push + Math.max(-420, Math.min(420, pointerVx)) * falloff * 0.045 * frameScale;
  particle.vy += ny * push + Math.max(-420, Math.min(420, pointerVy)) * falloff * 0.045 * frameScale;
  particle.rotationSpeed += (nx * pointerVy - ny * pointerVx) * 0.0012 * falloff * frameScale;
  return true;
}
