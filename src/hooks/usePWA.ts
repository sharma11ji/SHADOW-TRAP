import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  clearInstallPromptDismissal,
  detectInstallGuidePlatform,
  detectStandaloneMode,
  isInstallPromptDismissed,
  isRunningInsideNativeAndroidWrapper,
  recordInstallPromptDismissal,
  shouldShowAutoInstallBanner,
  shouldShowInstallControl,
  type BeforeInstallPromptEvent,
  type InstallGuidePlatform,
} from '../services/pwaService';
import {
  AUTO_RELOAD_GRACE_MS,
  buildVersionCheckUrl,
  computeBackoffDelayMs,
  findCompetingScopeRegistrations,
  hasRecentReloadAttempt,
  isNewerBuildAvailable,
  isTrustedUpdateOrigin,
  recordPendingUpdateReload,
  shouldRunUpdateCheck,
  validateVersionManifest,
  verifyPostReloadSuccess,
  VERSION_CHECK_INTERVAL_MS,
  VERSION_CHECK_MIN_THROTTLE_MS,
  type WebUpdateStatus,
  type WebVersionManifest,
} from '../services/webAutoUpdate';

export interface PWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isStandalone: boolean;
  justInstalled: boolean;
  isDismissed: boolean;
  showInstallControl: boolean;
  showAutoBanner: boolean;
  platform: InstallGuidePlatform;
  install: () => Promise<'accepted' | 'dismissed' | 'unsupported'>;
  dismissPrompt: () => void;
  clearInstalledNotice: () => void;
}

export function usePWAInstall(): PWAInstallState {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandaloneMode());
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandaloneMode());
  const [justInstalled, setJustInstalled] = useState(false);
  const [isNativeAndroidWrapper] = useState<boolean>(() => isRunningInsideNativeAndroidWrapper());
  const [isDismissed, setIsDismissed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isInstallPromptDismissed(window.localStorage) : false,
  );
  const [platform] = useState<InstallGuidePlatform>(() =>
    typeof navigator !== 'undefined' ? detectInstallGuidePlatform(navigator.userAgent) : 'desktop',
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const syncStandalone = () => {
      const standaloneNow = detectStandaloneMode();
      setIsStandalone(standaloneNow);
      if (standaloneNow) {
        setIsInstalled(true);
      }
    };
    syncStandalone();

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setJustInstalled(true);
      setDeferredPrompt(null);
      clearInstallPromptDismissal(window.localStorage);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', syncStandalone);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', syncStandalone);
    };
  }, []);

  // Auto-hide the install success toast after 4.5s
  useEffect(() => {
    if (!justInstalled) return;
    const timer = window.setTimeout(() => setJustInstalled(false), 4500);
    return () => window.clearTimeout(timer);
  }, [justInstalled]);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unsupported'> => {
    if (!deferredPrompt) return 'unsupported';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setJustInstalled(true);
        setDeferredPrompt(null);
        clearInstallPromptDismissal(window.localStorage);
        return 'accepted';
      }
      recordInstallPromptDismissal(window.localStorage);
      setIsDismissed(true);
      return 'dismissed';
    } catch {
      return 'unsupported';
    }
  }, [deferredPrompt]);

  const dismissPrompt = useCallback(() => {
    recordInstallPromptDismissal(window.localStorage);
    setIsDismissed(true);
  }, []);

  const clearInstalledNotice = useCallback(() => {
    setJustInstalled(false);
  }, []);

  const isInstallable = Boolean(deferredPrompt);

  return {
    isInstallable,
    isInstalled,
    isStandalone,
    justInstalled,
    isDismissed,
    showInstallControl: shouldShowInstallControl({ isInstalled, isNativeAndroidWrapper }),
    showAutoBanner: shouldShowAutoInstallBanner({
      isInstalled,
      isNativeAndroidWrapper,
      isInstallable,
      isDismissed,
    }),
    platform,
    install,
    dismissPrompt,
    clearInstalledNotice,
  };
}

export interface ServiceWorkerUpdateState {
  status: WebUpdateStatus;
  needRefresh: boolean;
  applyingUpdate: boolean;
  waitingForSafePoint: boolean;
  availableVersion: string | null;
  updatedToVersion: string | null;
  currentVersion: string;
  applyUpdate: () => Promise<void>;
  dismissUpdatedNotice: () => void;
}

export interface ServiceWorkerUpdateOptions {
  /** True ONLY when the game is idle at a safe point (e.g. main menu / login, never mid-gameplay). */
  safeToReload: boolean;
  /** Flushes localStorage & best-effort Firebase cloud sync right before reloading. */
  onBeforeReload?: () => void | Promise<void>;
}

// Module-level singleton guard prevents duplicate SW registrations under React StrictMode
let swRegistrationStarted = false;
let sharedUpdateSwFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let sharedRegistration: ServiceWorkerRegistration | null = null;

function readCurrentBuildMeta(): { version: string; buildId: string; basePath: string } {
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
  const buildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : `${version}-dev`;
  const basePath = typeof __APP_BASE_PATH__ !== 'undefined' ? __APP_BASE_PATH__ : '/';
  return { version, buildId, basePath };
}

export function useServiceWorkerUpdate(
  optionsOrCallback?: ServiceWorkerUpdateOptions | (() => void | Promise<void>),
): ServiceWorkerUpdateState {
  const safeToReload =
    typeof optionsOrCallback === 'function' || optionsOrCallback === undefined
      ? false
      : Boolean(optionsOrCallback.safeToReload);
  const onBeforeReload =
    typeof optionsOrCallback === 'function'
      ? optionsOrCallback
      : optionsOrCallback?.onBeforeReload;

  const meta = readCurrentBuildMeta();
  const [status, setStatus] = useState<WebUpdateStatus>('idle');
  const [needRefresh, setNeedRefresh] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [updatedToVersion, setUpdatedToVersion] = useState<string | null>(null);

  const safeToReloadRef = useRef(safeToReload);
  safeToReloadRef.current = safeToReload;
  const beforeReloadRef = useRef(onBeforeReload);
  beforeReloadRef.current = onBeforeReload;

  const pendingManifestRef = useRef<WebVersionManifest | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const failCountRef = useRef<number>(0);
  const retryTimerRef = useRef<number | null>(null);
  const graceTimerRef = useRef<number | null>(null);
  const applyingRef = useRef<boolean>(false);
  const reloadingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const swWaitingRef = useRef<boolean>(false);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const clearGraceTimer = useCallback(() => {
    if (graceTimerRef.current !== null) {
      window.clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
  }, []);

  const performSafeReload = useCallback(async () => {
    if (applyingRef.current || reloadingRef.current) return;
    if (!navigator.onLine) {
      if (mountedRef.current) setStatus('offline');
      return;
    }

    const pending = pendingManifestRef.current;
    const targetBuildId = pending?.buildId ?? `sw-${Date.now()}`;
    const targetVersion = pending?.version ?? meta.version;

    // Prevent reload loops if a CDN edge briefly serves stale assets
    if (pending && hasRecentReloadAttempt(window.sessionStorage, pending.buildId)) {
      if (mountedRef.current) {
        setNeedRefresh(false);
        setStatus('idle');
      }
      return;
    }

    applyingRef.current = true;
    if (mountedRef.current) {
      setApplyingUpdate(true);
      setStatus('applying');
    }

    // 1. Flush local progress synchronously + best-effort Firebase cloud save (bounded timeout)
    try {
      await Promise.race([
        Promise.resolve(beforeReloadRef.current?.()),
        new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
      ]);
    } catch {
      // Never block an update indefinitely on transient cloud errors; local save is synchronous
    }

    // 2. If user re-entered gameplay while flushing cloud save, abort reload gracefully
    if (!safeToReloadRef.current) {
      applyingRef.current = false;
      if (mountedRef.current) {
        setApplyingUpdate(false);
        setStatus('waiting_safe_point');
      }
      return;
    }

    // 3. Record expected buildId for strict post-reload verification & loop protection
    recordPendingUpdateReload(window.sessionStorage, {
      targetBuildId,
      targetVersion,
      attemptedAt: Date.now(),
    });

    reloadingRef.current = true;

    // 4. Activate waiting service worker cleanly (or reload directly if detected via version.json)
    try {
      if (sharedUpdateSwFn && swWaitingRef.current) {
        // Guard against controllerchange failing to fire in older browsers (cleared automatically on unload)
        window.setTimeout(() => {
          if (safeToReloadRef.current) {
            window.location.reload();
          }
        }, 3000);
        await sharedUpdateSwFn(true);
        return;
      }

      if (sharedRegistration?.waiting) {
        sharedRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        window.setTimeout(() => {
          window.location.reload();
        }, 1200);
        return;
      }

      window.location.reload();
    } catch {
      reloadingRef.current = false;
      applyingRef.current = false;
      if (mountedRef.current) {
        setApplyingUpdate(false);
        setStatus('error');
      }
    }
  }, [meta.version]);

  // Verify genuine post-reload version update once on mount (never show false success)
  useEffect(() => {
    mountedRef.current = true;
    const verification = verifyPostReloadSuccess(window.sessionStorage, meta.buildId);
    if (verification.updated && verification.version) {
      setUpdatedToVersion(verification.version);
      setStatus('updated');
      const hideTimer = window.setTimeout(() => {
        if (mountedRef.current) {
          setUpdatedToVersion(null);
          setStatus((prev) => (prev === 'updated' ? 'idle' : prev));
        }
      }, 3600);
      return () => {
        mountedRef.current = false;
        window.clearTimeout(hideTimer);
      };
    }
    return () => {
      mountedRef.current = false;
    };
  }, [meta.buildId]);

  // Register Service Worker (singleton) + run dual update detection (SW + version.json)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isRunningInsideNativeAndroidWrapper()) return;

    const trustedOrigin = isTrustedUpdateOrigin(window.location.origin, window.location.protocol);

    const scheduleRetry = () => {
      clearRetryTimer();
      if (!navigator.onLine) return;
      const delay = computeBackoffDelayMs(failCountRef.current);
      failCountRef.current = Math.min(failCountRef.current + 1, 5);
      retryTimerRef.current = window.setTimeout(() => {
        void runUpdateCheck(true);
      }, delay);
    };

    const markUpdateReady = (manifest?: WebVersionManifest | null) => {
      if (manifest) {
        if (hasRecentReloadAttempt(window.sessionStorage, manifest.buildId)) {
          return;
        }
        pendingManifestRef.current = manifest;
        if (mountedRef.current) setAvailableVersion(manifest.version);
      }
      failCountRef.current = 0;
      clearRetryTimer();
      if (mountedRef.current) {
        setNeedRefresh(true);
        setStatus(safeToReloadRef.current ? 'applying' : 'waiting_safe_point');
      }
    };

    const attachInstallingListener = (reg: ServiceWorkerRegistration) => {
      const watchWorker = (worker: ServiceWorker | null) => {
        if (!worker) return;
        if (mountedRef.current && worker.state === 'installing') {
          setStatus((prev) => (prev === 'applying' ? prev : 'downloading'));
        }
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            swWaitingRef.current = true;
            markUpdateReady();
          } else if (worker.state === 'redundant' && !swWaitingRef.current) {
            if (mountedRef.current) {
              setStatus((prev) => (prev === 'downloading' ? 'idle' : prev));
            }
          }
        });
      };

      if (reg.waiting && navigator.serviceWorker.controller) {
        swWaitingRef.current = true;
        markUpdateReady();
      }
      if (reg.installing) {
        watchWorker(reg.installing);
      }
      reg.addEventListener('updatefound', () => {
        watchWorker(reg.installing);
      });
    };

    const runUpdateCheck = async (force = false) => {
      if (!trustedOrigin) return;
      const shouldCheck = shouldRunUpdateCheck({
        online: navigator.onLine,
        isVisible: document.visibilityState === 'visible',
        lastCheckAt: lastCheckAtRef.current,
        nowMs: Date.now(),
        minIntervalMs: VERSION_CHECK_MIN_THROTTLE_MS,
        force,
      });
      if (!shouldCheck) {
        if (!navigator.onLine && mountedRef.current) {
          setStatus((prev) => (prev === 'waiting_safe_point' ? prev : 'offline'));
        }
        return;
      }

      lastCheckAtRef.current = Date.now();
      if (mountedRef.current) {
        setStatus((prev) =>
          prev === 'idle' || prev === 'offline' || prev === 'error' ? 'checking' : prev,
        );
      }

      let foundRemoteUpdate = false;

      // Check authoritative version.json (no-store, same origin HTTPS)
      const versionUrl = buildVersionCheckUrl(meta.basePath, window.location.origin, Date.now());
      if (versionUrl) {
        try {
          const resp = await fetch(versionUrl, {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
          });
          if (resp.ok) {
            const ct = resp.headers.get('content-type') || '';
            if (ct.includes('json')) {
              const parsed = validateVersionManifest(await resp.json());
              if (
                parsed &&
                isNewerBuildAvailable(meta.buildId, parsed) &&
                !hasRecentReloadAttempt(window.sessionStorage, parsed.buildId)
              ) {
                foundRemoteUpdate = true;
                pendingManifestRef.current = parsed;
                if (mountedRef.current) {
                  setAvailableVersion(parsed.version);
                  setStatus('downloading');
                }
              }
            }
            failCountRef.current = 0;
          } else {
            scheduleRetry();
          }
        } catch {
          scheduleRetry();
        }
      }

      // Check Service Worker update (downloads updated hashed assets atomically in background)
      const reg = sharedRegistration;
      if (reg && navigator.onLine) {
        try {
          await reg.update();
          if (reg.waiting && navigator.serviceWorker.controller) {
            swWaitingRef.current = true;
            markUpdateReady(pendingManifestRef.current);
            return;
          }
        } catch {
          scheduleRetry();
        }
      }

      if (foundRemoteUpdate && pendingManifestRef.current) {
        // If SW didn't report a waiting worker yet (e.g. non-SW browser or edge cache), still mark ready safely
        markUpdateReady(pendingManifestRef.current);
        return;
      }

      if (mountedRef.current && !swWaitingRef.current && !pendingManifestRef.current) {
        setStatus((prev) => (prev === 'checking' || prev === 'offline' ? 'idle' : prev));
      }
    };

    // Register Service Worker exactly once per app session
    if ('serviceWorker' in navigator && !swRegistrationStarted && trustedOrigin) {
      swRegistrationStarted = true;

      // Ensure no duplicate registrations compete for our exact app scope
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          const expectedScope = new URL(meta.basePath, window.location.origin).toString();
          const duplicates = findCompetingScopeRegistrations(regs, expectedScope);
          for (const dup of duplicates) {
            void dup.unregister().catch(() => {});
          }
        })
        .catch(() => {});

      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          swWaitingRef.current = true;
          markUpdateReady(pendingManifestRef.current);
        },
        onRegisteredSW(_swUrl, registration) {
          sharedRegistration = registration ?? null;
          lastCheckAtRef.current = Date.now();
          if (registration) {
            attachInstallingListener(registration);
          }
          // Kick off startup version.json check immediately
          void runUpdateCheck(true);
        },
        onRegisterError() {
          // Allow graceful version.json detection even if SW is blocked by browser privacy settings
          void runUpdateCheck(true);
        },
      });
      sharedUpdateSwFn = updateSW;
    } else {
      // Already registered (e.g., StrictMode remount) or SW unavailable: sync listeners & check
      if (sharedRegistration?.waiting && navigator.serviceWorker?.controller) {
        swWaitingRef.current = true;
        markUpdateReady(pendingManifestRef.current);
      } else {
        void runUpdateCheck(false);
      }
    }

    // Periodic check while active & visible
    const intervalId = window.setInterval(() => {
      void runUpdateCheck(false);
    }, VERSION_CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runUpdateCheck(false);
      }
    };
    const onFocus = () => {
      void runUpdateCheck(false);
    };
    const onOnline = () => {
      failCountRef.current = 0;
      clearRetryTimer();
      void runUpdateCheck(true);
    };
    const onOffline = () => {
      clearRetryTimer();
      clearGraceTimer();
      if (mountedRef.current) {
        setStatus((prev) => (prev === 'waiting_safe_point' ? prev : 'offline'));
      }
    };
    // Catch Vite dynamic chunk 404s after a fresh GitHub Pages deploy & safely trigger reload
    const onPreloadError = (event: Event) => {
      if (!navigator.onLine) return;
      event.preventDefault();
      markUpdateReady(pendingManifestRef.current);
      if (safeToReloadRef.current) {
        void performSafeReload();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('vite:preloadError', onPreloadError);

    return () => {
      window.clearInterval(intervalId);
      clearRetryTimer();
      clearGraceTimer();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('vite:preloadError', onPreloadError);
    };
  }, [clearGraceTimer, clearRetryTimer, meta.basePath, meta.buildId, performSafeReload]);

  // Smart Auto-Reload scheduler: only activates when game is genuinely idle at a safe point
  useEffect(() => {
    clearGraceTimer();
    if (!needRefresh || applyingUpdate) return;

    if (!safeToReload) {
      setStatus('waiting_safe_point');
      return;
    }

    if (!navigator.onLine) {
      setStatus('offline');
      return;
    }

    setStatus('applying');
    graceTimerRef.current = window.setTimeout(() => {
      if (safeToReloadRef.current && navigator.onLine) {
        void performSafeReload();
      }
    }, AUTO_RELOAD_GRACE_MS);

    return () => {
      clearGraceTimer();
    };
  }, [applyingUpdate, clearGraceTimer, needRefresh, performSafeReload, safeToReload]);

  const dismissUpdatedNotice = useCallback(() => {
    setUpdatedToVersion(null);
    setStatus((prev) => (prev === 'updated' ? 'idle' : prev));
  }, []);

  return {
    status,
    needRefresh,
    applyingUpdate,
    waitingForSafePoint: needRefresh && !safeToReload && !applyingUpdate,
    availableVersion,
    updatedToVersion,
    currentVersion: meta.version,
    applyUpdate: performSafeReload,
    dismissUpdatedNotice,
  };
}

/**
 * Supports Android hardware/gesture Back navigation smoothly when running as a PWA:
 * pushes a lightweight history state when a modal or active gameplay view opens so
 * pressing Back closes the top overlay or pauses gameplay rather than exiting the app.
 */
export function useAndroidBackNavigation(
  hasBackTarget: boolean,
  onBack: () => void,
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const pushedDepthRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (hasBackTarget && !pushedDepthRef.current) {
      try {
        window.history.pushState({ shadowTrapView: true }, '');
        pushedDepthRef.current = true;
      } catch {
        // Ignore restricted history APIs
      }
    } else if (!hasBackTarget && pushedDepthRef.current) {
      pushedDepthRef.current = false;
    }
  }, [hasBackTarget]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      if (pushedDepthRef.current) {
        pushedDepthRef.current = false;
        onBackRef.current();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
}
