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

const SW_UPDATE_CHECK_THROTTLE_MS = 5 * 60 * 1000; // Check at most every 5 min on visibility return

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
  needRefresh: boolean;
  applyingUpdate: boolean;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export function useServiceWorkerUpdate(
  onBeforeReload?: () => void | Promise<void>,
): ServiceWorkerUpdateState {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const beforeReloadRef = useRef(onBeforeReload);
  beforeReloadRef.current = onBeforeReload;

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    // Skip web SW registration inside the signed native Android Play wrapper
    if (isRunningInsideNativeAndroidWrapper()) return;

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onRegisteredSW(_swUrl, registration) {
        registrationRef.current = registration ?? null;
        lastCheckAtRef.current = Date.now();
      },
      onRegisterError() {
        // Never crash gameplay if service worker registration is blocked by browser privacy settings
      },
    });
    updateSwRef.current = updateSW;

    const checkForSWUpdate = () => {
      const reg = registrationRef.current;
      if (!reg || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastCheckAtRef.current < SW_UPDATE_CHECK_THROTTLE_MS) return;
      lastCheckAtRef.current = now;
      void reg.update().catch(() => {
        // Ignore transient network errors during background update check
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForSWUpdate();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', checkForSWUpdate);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', checkForSWUpdate);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (!updateSwRef.current || applyingUpdate) return;
    setApplyingUpdate(true);
    try {
      await Promise.race([
        Promise.resolve(beforeReloadRef.current?.()),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
      ]);
      await updateSwRef.current(true);
    } catch {
      setApplyingUpdate(false);
    }
  }, [applyingUpdate]);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, []);

  return {
    needRefresh,
    applyingUpdate,
    applyUpdate,
    dismissUpdate,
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
