import { useCallback, useEffect, useRef, useState } from 'react';
import {
  attemptLandscapeOrientationLock,
  evaluateOrientationState,
  readRotatePromptDismissed,
  writeRotatePromptDismissed,
  type OrientationEnvironment,
  type OrientationLockStatus,
} from '../services/orientationService';
import { detectStandaloneMode } from '../services/pwaService';

function readOrientationEnvironment(): OrientationEnvironment {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isTouchDevice: false,
      isStandalonePwa: false,
      userAgent: '',
    };
  }
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch =
    coarsePointer || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const standalone = detectStandaloneMode(window);

  return {
    width: window.innerWidth,
    height: window.innerHeight,
    isTouchDevice: hasTouch,
    isStandalonePwa: standalone,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  };
}

export interface LandscapeOrientationState {
  isLandscape: boolean;
  isMobileHandset: boolean;
  shouldShowRotatePrompt: boolean;
  lockStatus: OrientationLockStatus;
  canAttemptLock: boolean;
  requestLandscape: () => Promise<OrientationLockStatus>;
  dismissRotatePrompt: () => void;
}

export function useLandscapeOrientation(): LandscapeOrientationState {
  const [env, setEnv] = useState<OrientationEnvironment>(() => readOrientationEnvironment());
  const [dismissed, setDismissed] = useState<boolean>(() => readRotatePromptDismissed());
  const [lockStatus, setLockStatus] = useState<OrientationLockStatus>('idle');
  const autoAttemptedRef = useRef(false);

  const canAttemptLock =
    typeof screen !== 'undefined' &&
    typeof (screen.orientation as { lock?: unknown } | undefined)?.lock === 'function';

  const requestLandscape = useCallback(async (): Promise<OrientationLockStatus> => {
    // On Android Chrome, requesting fullscreen on a user gesture unlocks orientation.lock()
    try {
      const docEl = document.documentElement as HTMLElement & {
        requestFullscreen?: () => Promise<void>;
      };
      if (!document.fullscreenElement && typeof docEl?.requestFullscreen === 'function') {
        await docEl.requestFullscreen().catch(() => {});
      }
    } catch {
      // Fullscreen is optional; continue to orientation lock attempt
    }

    const status = await attemptLandscapeOrientationLock();
    setLockStatus(status);
    return status;
  }, []);

  const dismissRotatePrompt = useCallback(() => {
    setDismissed(true);
    writeRotatePromptDismissed(true);
  }, []);

  // Track viewport resize & orientation changes
  useEffect(() => {
    const syncEnv = () => {
      const next = readOrientationEnvironment();
      setEnv(next);
      // If the player physically rotated to landscape, clear any previous portrait dismissal
      // so future orientation changes stay responsive without nagging.
      if (next.width >= next.height) {
        setLockStatus((prev) => (prev === 'denied' ? 'idle' : prev));
      }
    };

    syncEnv();
    window.addEventListener('resize', syncEnv);
    window.addEventListener('orientationchange', syncEnv);
    screen.orientation?.addEventListener?.('change', syncEnv);
    return () => {
      window.removeEventListener('resize', syncEnv);
      window.removeEventListener('orientationchange', syncEnv);
      screen.orientation?.removeEventListener?.('change', syncEnv);
    };
  }, []);

  // Attempt silent automatic landscape lock once on mobile PWA startup (never loops or throws)
  useEffect(() => {
    if (autoAttemptedRef.current) return;
    const evalState = evaluateOrientationState(env, dismissed);
    if (!evalState.isMobileHandset) return;

    autoAttemptedRef.current = true;
    if (env.isStandalonePwa || canAttemptLock) {
      void attemptLandscapeOrientationLock().then((status) => {
        setLockStatus(status);
      });
    }
  }, [env, dismissed, canAttemptLock]);

  const evaluated = evaluateOrientationState(env, dismissed);

  return {
    ...evaluated,
    lockStatus,
    canAttemptLock,
    requestLandscape,
    dismissRotatePrompt,
  };
}
