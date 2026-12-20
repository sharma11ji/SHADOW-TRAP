/**
 * Mobile Landscape Orientation Manager for SHADOW TRAP.
 *
 * - Prefers automatic landscape lock via the Screen Orientation API where supported
 *   (especially Android Chrome and installed standalone PWA).
 * - Never throws or traps unsupported browsers (iOS Safari, desktop, restricted WebViews).
 * - Allows players on unsupported portrait devices to dismiss the rotate prompt for the
 *   current session so it never becomes an endless rotation blocker.
 */

export const ROTATE_PROMPT_DISMISSED_KEY = 'shadow_trap_rotate_prompt_dismissed_v1';

export type OrientationLockStatus =
  | 'idle'
  | 'locked'
  | 'unsupported'
  | 'denied';

export interface OrientationEnvironment {
  width: number;
  height: number;
  isTouchDevice: boolean;
  isStandalonePwa: boolean;
  userAgent: string;
}

export interface OrientationEvaluation {
  isLandscape: boolean;
  isMobileHandset: boolean;
  shouldShowRotatePrompt: boolean;
}

export interface ScreenOrientationLike {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  type?: string;
}

/**
 * Determines whether the device is a mobile handset (phone-class touch device)
 * rather than a desktop browser or large tablet.
 */
export function isMobileHandsetEnvironment(env: OrientationEnvironment): boolean {
  const minDim = Math.min(env.width, env.height);
  const maxDim = Math.max(env.width, env.height);
  const uaMobile = /Android|iPhone|iPod|Mobile/i.test(env.userAgent) && !/iPad/i.test(env.userAgent);

  // Phone-class touch screen (portrait or landscape) or explicit mobile UA with phone dimensions
  if (env.isTouchDevice && minDim <= 540 && maxDim <= 960) {
    return true;
  }
  if (uaMobile && minDim <= 540) {
    return true;
  }
  return false;
}

/**
 * Evaluates whether the rotate-to-landscape instruction screen should be displayed.
 * Only shown on mobile handsets in portrait orientation when not dismissed by the player.
 */
export function evaluateOrientationState(
  env: OrientationEnvironment,
  dismissed: boolean,
): OrientationEvaluation {
  const isLandscape = env.width >= env.height;
  const isMobileHandset = isMobileHandsetEnvironment(env);
  const shouldShowRotatePrompt = isMobileHandset && !isLandscape && !dismissed;

  return {
    isLandscape,
    isMobileHandset,
    shouldShowRotatePrompt,
  };
}

/**
 * Safely attempts to lock the screen to landscape orientation via the Screen Orientation API.
 * Gracefully handles unsupported browsers and fullscreen/gesture security restrictions.
 */
export async function attemptLandscapeOrientationLock(
  screenOrientation?: ScreenOrientationLike | null,
): Promise<OrientationLockStatus> {
  const target =
    screenOrientation !== undefined
      ? screenOrientation
      : typeof screen !== 'undefined'
        ? (screen.orientation as ScreenOrientationLike | undefined)
        : undefined;

  if (!target || typeof target.lock !== 'function') {
    return 'unsupported';
  }

  try {
    await target.lock('landscape');
    return 'locked';
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotSupportedError' || name === 'TypeError') {
      return 'unsupported';
    }
    // SecurityError / AbortError (e.g., requires fullscreen or user gesture on some mobile browsers)
    return 'denied';
  }
}

export function readRotatePromptDismissed(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const store = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    return store?.getItem(ROTATE_PROMPT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeRotatePromptDismissed(
  dismissed: boolean,
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null,
): void {
  try {
    const store = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    if (!store) return;
    if (dismissed) {
      store.setItem(ROTATE_PROMPT_DISMISSED_KEY, '1');
    } else {
      store.removeItem(ROTATE_PROMPT_DISMISSED_KEY);
    }
  } catch {
    // Ignore restricted storage contexts
  }
}
