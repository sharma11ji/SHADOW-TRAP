/**
 * Shared haptic feedback and joystick sensitivity helpers.
 * Supports optional Android WebView native bridge (`window.AndroidHaptics.vibrate`)
 * with safe `navigator.vibrate` fallback.
 */
export type HapticStyle = 'tap' | 'action' | 'impact' | 'error';

const HAPTIC_PATTERNS: Record<HapticStyle, number | number[]> = {
  tap: 8,
  action: 12,
  impact: [16, 20, 12],
  error: [25, 30, 40],
};

interface AndroidHapticsBridge {
  vibrate?: (ms: number) => void;
}

export function triggerHaptic(enabled: boolean, style: HapticStyle = 'tap'): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const bridge = (window as unknown as { AndroidHaptics?: AndroidHapticsBridge })
      .AndroidHaptics;
    if (bridge?.vibrate) {
      const pattern = HAPTIC_PATTERNS[style];
      bridge.vibrate(Array.isArray(pattern) ? pattern[0] : pattern);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERNS[style]);
    }
  } catch {
    // Ignore unsupported vibration APIs on restricted browsers/WebViews
  }
}

export const MIN_JOYSTICK_SENSITIVITY = 0.5;
export const MAX_JOYSTICK_SENSITIVITY = 1.5;

/**
 * Converts a user sensitivity multiplier (0.5..1.5) into a joystick deadzone ratio.
 * Higher sensitivity => smaller deadzone so slight thumb tilts engage immediately.
 */
export function computeJoystickDeadzoneRatio(sensitivity = 1): number {
  const safe = Number.isFinite(sensitivity)
    ? Math.max(MIN_JOYSTICK_SENSITIVITY, Math.min(MAX_JOYSTICK_SENSITIVITY, sensitivity))
    : 1;
  return Number((0.34 - (safe - MIN_JOYSTICK_SENSITIVITY) * 0.2).toFixed(3));
}
