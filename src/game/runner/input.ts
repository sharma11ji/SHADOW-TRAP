import type { RunnerAction } from './types';

export const SWIPE_MIN_DISTANCE_PX = 24;
export const SWIPE_FAST_VELOCITY_PX_MS = 0.55;
export const SWIPE_FAST_MIN_DISTANCE_PX = 14;
export const SWIPE_AXIS_DOMINANCE = 1.18;
export const DOUBLE_TAP_MAX_DELAY_MS = 310;
export const DOUBLE_TAP_MAX_MOVE_PX = 26;

export interface SwipeGestureStart {
  pointerId: number;
  startX: number;
  startY: number;
  startTimeMs: number;
  lastAction: RunnerAction | null;
  fired: boolean;
}

/**
 * Pure swipe classifier tuned for one-handed Android portrait play.
 * Returns null if the gesture is still within deadzone or too ambiguous.
 */
export function classifySwipe(
  dx: number,
  dy: number,
  elapsedMs: number,
  sensitivity = 1.0,
): RunnerAction | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  const safeSens = Number.isFinite(sensitivity) ? Math.max(0.65, Math.min(1.6, sensitivity)) : 1.0;
  const distThreshold = SWIPE_MIN_DISTANCE_PX / safeSens;
  const fastThreshold = SWIPE_FAST_MIN_DISTANCE_PX / safeSens;

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  const dist = Math.hypot(dx, dy);
  const dt = Math.max(1, Number.isFinite(elapsedMs) ? elapsedMs : 16);
  const velocity = dist / dt;

  const passedDistance = dist >= distThreshold;
  const passedFastFlick = dist >= fastThreshold && velocity >= SWIPE_FAST_VELOCITY_PX_MS / safeSens;
  if (!passedDistance && !passedFastFlick) return null;

  if (absX > absY * SWIPE_AXIS_DOMINANCE) {
    return dx < 0 ? 'left' : 'right';
  }
  if (absY > absX * SWIPE_AXIS_DOMINANCE) {
    return dy < 0 ? 'jump' : 'slide';
  }
  return null;
}

/**
 * Maps keyboard key codes/names to runner actions without preventing non-game keys.
 */
export function mapKeyToRunnerAction(key: string): RunnerAction | 'pause' | 'restart' | null {
  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'left';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'right';
    case 'ArrowUp':
    case 'w':
    case 'W':
    case ' ':
      return 'jump';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'slide';
    case 'h':
    case 'H':
    case 'e':
    case 'E':
    case 'Shift':
      return 'hoverboard';
    case 'p':
    case 'P':
    case 'Escape':
      return 'pause';
    case 'r':
    case 'R':
      return 'restart';
    default:
      return null;
  }
}

export interface DoubleTapDetector {
  onTap(x: number, y: number, nowMs: number): boolean;
  reset(): void;
}

/**
 * Detects quick double-taps (like Subway Surfers hoverboard activation) without
 * falsely triggering on swipes.
 */
export function createDoubleTapDetector(): DoubleTapDetector {
  let lastTapMs = -1e9;
  let lastX = 0;
  let lastY = 0;
  return {
    onTap(x: number, y: number, nowMs: number): boolean {
      const dt = nowMs - lastTapMs;
      const dist = Math.hypot(x - lastX, y - lastY);
      if (dt > 0 && dt <= DOUBLE_TAP_MAX_DELAY_MS && dist <= DOUBLE_TAP_MAX_MOVE_PX * 2) {
        lastTapMs = -1e9;
        return true;
      }
      lastTapMs = nowMs;
      lastX = x;
      lastY = y;
      return false;
    },
    reset(): void {
      lastTapMs = -1e9;
    },
  };
}

export interface SwipeTracker {
  onDown(pointerId: number, x: number, y: number, nowMs: number): void;
  onMove(pointerId: number, x: number, y: number, nowMs: number): RunnerAction | null;
  onUp(pointerId: number, x: number, y: number, nowMs: number): RunnerAction | null;
  cancel(pointerId?: number): void;
  isActive(): boolean;
  activeCount(): number;
}

/**
 * Multi-touch pointer/touch swipe tracker preventing accidental same-direction
 * double-switches, cross-finger dropouts, or stuck gestures on Android browsers.
 * Supports crisp chained directional changes (e.g. swipe right then sharply up)
 * while ignoring continued dragging along the same axis.
 */
export function createSwipeTracker(sensitivity = 1.0): SwipeTracker {
  const pointers = new Map<number, SwipeGestureStart>();
  const safeSens = Number.isFinite(sensitivity) ? Math.max(0.65, Math.min(1.6, sensitivity)) : 1.0;
  const chainScale = 1.35;

  return {
    onDown(pointerId: number, x: number, y: number, nowMs: number): void {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      pointers.set(pointerId, {
        pointerId,
        startX: x,
        startY: y,
        startTimeMs: nowMs,
        lastAction: null,
        fired: false,
      });
    },
    onMove(pointerId: number, x: number, y: number, nowMs: number): RunnerAction | null {
      const entry = pointers.get(pointerId);
      if (!entry || !Number.isFinite(x) || !Number.isFinite(y)) return null;

      if (!entry.fired) {
        const action = classifySwipe(
          x - entry.startX,
          y - entry.startY,
          nowMs - entry.startTimeMs,
          safeSens,
        );
        if (action) {
          entry.fired = true;
          entry.lastAction = action;
          entry.startX = x;
          entry.startY = y;
          entry.startTimeMs = nowMs;
          return action;
        }
        return null;
      }

      const dx = x - entry.startX;
      const dy = y - entry.startY;
      const dist = Math.hypot(dx, dy);
      if (dist >= (SWIPE_MIN_DISTANCE_PX * chainScale) / safeSens) {
        const next = classifySwipe(dx, dy, nowMs - entry.startTimeMs, safeSens);
        if (next === entry.lastAction) {
          // Keep following the furthest point along the same swipe so a later perpendicular turn reads cleanly
          entry.startX = x;
          entry.startY = y;
          entry.startTimeMs = nowMs;
          return null;
        }
        if (next) {
          entry.lastAction = next;
          entry.startX = x;
          entry.startY = y;
          entry.startTimeMs = nowMs;
          return next;
        }
      }
      return null;
    },
    onUp(pointerId: number, x: number, y: number, nowMs: number): RunnerAction | null {
      const entry = pointers.get(pointerId);
      if (!entry) return null;
      let action: RunnerAction | null = null;
      if (!entry.fired && Number.isFinite(x) && Number.isFinite(y)) {
        action = classifySwipe(
          x - entry.startX,
          y - entry.startY,
          nowMs - entry.startTimeMs,
          safeSens,
        );
      }
      pointers.delete(pointerId);
      return action;
    },
    cancel(pointerId?: number): void {
      if (typeof pointerId === 'number') {
        pointers.delete(pointerId);
      } else {
        pointers.clear();
      }
    },
    isActive(): boolean {
      return pointers.size > 0;
    },
    activeCount(): number {
      return pointers.size;
    },
  };
}
