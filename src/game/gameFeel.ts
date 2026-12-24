/**
 * Pure, zero-DOM gameplay feel helpers for SHADOW TRAP.
 *
 * Design principles:
 * - Zero allocations per frame (operates on numbers or pre-allocated pools).
 * - Strictly deterministic, zero-drift screen shake returning exact {0,0} when idle.
 * - Full accessibility support: Screen Shake OFF, Reduced Motion, reduced flashing,
 *   and low-quality / low-particle mobile performance scaling.
 * - Consecutive ember collection feedback is purely visual/audio (never alters
 *   actual coin counts or score formulas).
 */

import type { GraphicsQuality, ParticleDensity } from './types';

export const DEATH_SLOWMO_DURATION = 0.42;
export const DEATH_SLOWMO_REDUCED_DURATION = 0.28;
export const DEATH_SLOWMO_MIN_SCALE = 0.26;
export const EMBER_CHAIN_WINDOW_SEC = 1.65;
export const MAX_COLLECT_POPUPS = 12;

export type ShakeEventKind =
  | 'normal_damage'
  | 'obstacle_damage'
  | 'major_impact'
  | 'enemy_hit'
  | 'enemy_crit'
  | 'boss_hit'
  | 'death'
  | 'thunder';

export interface AccessibilityEffectsConfig {
  reducedShake: boolean;
  reducedEffects: boolean;
  graphicsQuality: GraphicsQuality;
  particleDensity: ParticleDensity;
}

export interface ResolvedEffectsProfile {
  shakeScale: number;
  flashScale: number;
  glowEnabled: boolean;
  particleScale: number;
  maxFlashAlpha: number;
  deathDurationSec: number;
  deathSlowMoMinScale: number;
}

export interface ShakeOffset {
  x: number;
  y: number;
}

export interface EmberCollectionFeedback {
  chainCount: number;
  chainTimer: number;
  tier: 0 | 1 | 2 | 3;
  particleCount: number;
  speedMax: number;
  sizeMax: number;
  emitRing: boolean;
  ringColor: string;
  particleColor: string;
  popupText: string;
  popupColor: string;
  audioIntensity: number;
}

export function getParticleDensityFactor(density?: ParticleDensity): number {
  if (density === 'low') return 0.35;
  if (density === 'medium') return 0.65;
  return 1.0;
}

export function resolveAccessibilityEffects(
  cfg: AccessibilityEffectsConfig,
): ResolvedEffectsProfile {
  const qualityFactor =
    cfg.graphicsQuality === 'low' ? 0.45 : cfg.graphicsQuality === 'medium' ? 0.75 : 1.0;
  const densityFactor = getParticleDensityFactor(cfg.particleDensity);
  const reducedMotionFactor = cfg.reducedEffects ? 0.55 : 1.0;

  return {
    // Screen Shake OFF strictly disables camera shake (0.0); Reduced Motion softens it cleanly.
    shakeScale: cfg.reducedShake ? 0 : cfg.reducedEffects ? 0.35 : 1,
    flashScale: cfg.reducedEffects ? 0.38 : cfg.graphicsQuality === 'low' ? 0.75 : 1,
    glowEnabled: cfg.graphicsQuality !== 'low' && !cfg.reducedEffects,
    particleScale: Math.min(qualityFactor, densityFactor, reducedMotionFactor),
    maxFlashAlpha: cfg.reducedEffects ? 0.14 : 0.34,
    deathDurationSec: cfg.reducedEffects ? DEATH_SLOWMO_REDUCED_DURATION : DEATH_SLOWMO_DURATION,
    deathSlowMoMinScale: cfg.reducedEffects ? 0.55 : DEATH_SLOWMO_MIN_SCALE,
  };
}

export function getShakeIntensityForEvent(kind: ShakeEventKind): number {
  switch (kind) {
    case 'thunder':
      return 0.12;
    case 'enemy_hit':
      return 0.14;
    case 'enemy_crit':
      return 0.28;
    case 'normal_damage':
      return 0.42;
    case 'obstacle_damage':
      return 0.56;
    case 'boss_hit':
      return 0.62;
    case 'major_impact':
      return 0.68;
    case 'death':
      return 0.86;
  }
}

export function clampTrauma(trauma: number): number {
  if (!Number.isFinite(trauma)) return 0;
  return Math.max(0, Math.min(1, trauma));
}

export function addTraumaValue(
  current: number,
  amount: number,
  shakeScale: number,
): number {
  if (shakeScale <= 0 || amount <= 0) return clampTrauma(current);
  return clampTrauma(current + amount * shakeScale);
}

export function decayTrauma(current: number, dt: number, rate = 2.2): number {
  if (current <= 0) return 0;
  const next = current - Math.max(0, dt) * rate;
  return next <= 0.008 ? 0 : next;
}

/**
 * Deterministic, zero-drift trauma screen shake.
 * Guarantees exact { x: 0, y: 0 } when disabled or once trauma settles.
 */
export function computeShakeOffset(
  trauma: number,
  clockSec: number,
  shakeScale: number,
  maxOffsetPx = 11,
): ShakeOffset {
  if (shakeScale <= 0 || trauma <= 0.01) {
    return { x: 0, y: 0 };
  }
  const t = Number.isFinite(clockSec) ? clockSec : 0;
  const clamped = clampTrauma(trauma);
  const mag = clamped * clamped * Math.min(maxOffsetPx, 14) * Math.min(1, shakeScale);
  if (mag < 0.08) {
    return { x: 0, y: 0 };
  }
  return {
    x: (Math.sin(t * 97) * 0.68 + Math.cos(t * 53) * 0.32) * mag,
    y: (Math.cos(t * 89) * 0.68 + Math.sin(t * 61) * 0.32) * mag,
  };
}

/**
 * Smooth brief damage flash curve (peaks quickly, eases out with zero harsh strobing).
 */
export function computeDamageFlashAlpha(
  timer: number,
  duration: number,
  maxAlpha: number,
): number {
  if (timer <= 0 || duration <= 0 || maxAlpha <= 0) return 0;
  const norm = Math.max(0, Math.min(1, timer / duration));
  return norm * norm * maxAlpha;
}

/**
 * Computes cinematic death slow-motion scale from elapsed death progress (0 -> 1).
 * Starts slow for impact clarity, then eases smoothly upward into Game Over.
 */
export function computeDeathTimeScale(
  remainingSec: number,
  totalDurationSec: number,
  minScale = DEATH_SLOWMO_MIN_SCALE,
): number {
  if (totalDurationSec <= 0 || remainingSec <= 0) return 1;
  const elapsedFrac = Math.max(0, Math.min(1, 1 - remainingSec / totalDurationSec));
  const eased = elapsedFrac * elapsedFrac;
  const safeMin = Math.max(0.18, Math.min(1, minScale));
  return safeMin + (0.72 - safeMin) * eased;
}

/**
 * Computes progressive visual/audio feedback for consecutive ember (coin) collections.
 * Purely cosmetic feedback — does NOT alter coin totals or implement full combo scoring.
 */
export function stepEmberCollectionFeedback(
  prevCount: number,
  prevTimer: number,
  isSecret = false,
): EmberCollectionFeedback {
  const chainCount = prevTimer > 0 ? Math.min(99, prevCount + 1) : 1;
  const tier: 0 | 1 | 2 | 3 =
    chainCount >= 8 ? 3 : chainCount >= 5 ? 2 : chainCount >= 3 ? 1 : 0;

  const baseCount = tier === 3 ? 14 : tier === 2 ? 11 : tier === 1 ? 8 : 6;
  const particleCount = isSecret ? baseCount + 4 : baseCount;
  const speedMax = tier === 3 ? 195 : tier === 2 ? 172 : tier === 1 ? 150 : 128;
  const sizeMax = tier === 3 ? 5.2 : tier === 2 ? 4.6 : tier === 1 ? 4.2 : 3.8;
  const emitRing = isSecret || tier >= 2;
  const ringColor = tier >= 3 ? '#FEF08A' : tier === 2 ? '#FDE047' : '#FBBF24';
  const particleColor = tier >= 3 ? '#FEF9C3' : tier >= 2 ? '#FDE047' : '#FBBF24';
  const popupColor = tier >= 3 ? '#FEF08A' : tier >= 1 ? '#FDE047' : '#FCD34D';
  const popupText = isSecret
    ? '+1 SECRET'
    : tier >= 2
      ? `+1 · x${chainCount}`
      : '+1';

  // Ascending pentatonic-friendly chime multiplier (1.0 .. 1.42)
  const audioIntensity = Math.min(1.42, 1 + Math.min(chainCount - 1, 7) * 0.06);

  return {
    chainCount,
    chainTimer: EMBER_CHAIN_WINDOW_SEC,
    tier,
    particleCount,
    speedMax,
    sizeMax,
    emitRing,
    ringColor,
    particleColor,
    popupText,
    popupColor,
    audioIntensity,
  };
}

/**
 * Frame-rate-independent exponential camera smoothing with strict level-bound clamping.
 * Prevents drift, overshoot, and jitter on low/variable-FPS Android devices.
 */
export function smoothCameraFollow(
  current: number,
  target: number,
  dt: number,
  lambda: number,
  minBound: number,
  maxBound: number,
): number {
  const safeMax = Math.max(minBound, maxBound);
  const clampedTarget = Math.max(minBound, Math.min(safeMax, target));
  const clampedCurrent = Math.max(minBound, Math.min(safeMax, current));
  if (dt <= 0 || lambda <= 0) return clampedCurrent;
  const alpha = 1 - Math.exp(-lambda * Math.min(dt, 0.05));
  const next = clampedCurrent + (clampedTarget - clampedCurrent) * alpha;
  if (Math.abs(clampedTarget - next) < 0.05) return clampedTarget;
  return Math.max(minBound, Math.min(safeMax, next));
}
