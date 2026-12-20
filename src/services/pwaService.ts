/**
 * Pure PWA installability, standalone detection, dismissal cooldown,
 * and platform instruction helpers for SHADOW TRAP.
 */

export const PWA_DISMISS_STORAGE_KEY = 'shadow_trap_pwa_install_dismissed_v1';
export const PWA_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export type InstallGuidePlatform =
  | 'ios_safari'
  | 'android_chrome'
  | 'android_browser'
  | 'desktop';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function detectStandaloneMode(
  win: Pick<Window, 'matchMedia' | 'navigator'> | null | undefined =
    typeof window !== 'undefined' ? window : null,
): boolean {
  if (!win) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)').matches) return true;
    if (win.matchMedia?.('(display-mode: fullscreen)').matches) return true;
  } catch {
    // Ignore matchMedia errors in older browsers
  }
  const nav = win.navigator as Navigator & { standalone?: boolean };
  return nav?.standalone === true;
}

export function isRunningInsideNativeAndroidWrapper(
  win: (Window & { ShadowTrapAndroidUpdates?: unknown }) | null | undefined =
    typeof window !== 'undefined' ? window : null,
): boolean {
  return Boolean(win && win.ShadowTrapAndroidUpdates);
}

export function detectInstallGuidePlatform(userAgent: string): InstallGuidePlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios_safari';
  }
  if (/android/.test(ua)) {
    if (/chrome/.test(ua) && !/edga|opr|samsungbrowser|firefox/.test(ua)) {
      return 'android_chrome';
    }
    return 'android_browser';
  }
  return 'desktop';
}

export function isInstallPromptDismissed(
  storage: StorageLike | null,
  nowMs: number = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(PWA_DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { dismissedAt?: unknown };
    if (typeof parsed.dismissedAt !== 'number' || !Number.isFinite(parsed.dismissedAt)) {
      return false;
    }
    return nowMs - parsed.dismissedAt < PWA_DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function recordInstallPromptDismissal(
  storage: StorageLike | null,
  nowMs: number = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PWA_DISMISS_STORAGE_KEY, JSON.stringify({ dismissedAt: nowMs }));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearInstallPromptDismissal(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(PWA_DISMISS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function shouldShowInstallControl(state: {
  isInstalled: boolean;
  isNativeAndroidWrapper: boolean;
}): boolean {
  return !state.isInstalled && !state.isNativeAndroidWrapper;
}

export function shouldShowAutoInstallBanner(state: {
  isInstalled: boolean;
  isNativeAndroidWrapper: boolean;
  isInstallable: boolean;
  isDismissed: boolean;
}): boolean {
  return (
    !state.isInstalled &&
    !state.isNativeAndroidWrapper &&
    state.isInstallable &&
    !state.isDismissed
  );
}

export interface InstallGuideCopy {
  title: string;
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
  steps: string[];
  stepsHi: string[];
}

export function getInstallGuideCopy(platform: InstallGuidePlatform): InstallGuideCopy {
  switch (platform) {
    case 'ios_safari':
      return {
        title: 'Install on iPhone / iPad',
        titleHi: 'iPhone / iPad पर इंस्टॉल करें',
        subtitle: 'Add SHADOW TRAP to your Home Screen for a full-screen standalone app.',
        subtitleHi: 'पूर्ण-स्क्रीन ऐप अनुभव के लिए SHADOW TRAP को होम स्क्रीन पर जोड़ें।',
        steps: [
          'Open this page in Safari if you are using another browser.',
          'Tap the Share button at the bottom of Safari.',
          'Scroll down and tap "Add to Home Screen", then tap "Add".',
        ],
        stepsHi: [
          'यदि आप अन्य ब्राउज़र उपयोग कर रहे हैं तो इस पेज को Safari में खोलें।',
          'Safari के नीचे Share बटन पर टैप करें।',
          'नीचे स्क्रॉल करके "Add to Home Screen" चुनें और "Add" टैप करें।',
        ],
      };
    case 'android_chrome':
      return {
        title: 'Install on Android',
        titleHi: 'Android पर इंस्टॉल करें',
        subtitle: 'Install SHADOW TRAP directly from Chrome for standalone launch.',
        subtitleHi: 'स्टैंडअलोन अनुभव के लिए Chrome से SHADOW TRAP इंस्टॉल करें।',
        steps: [
          'Tap the Chrome menu icon (⋮) in the top-right corner.',
          'Select "Install app" or "Add to Home screen".',
          'Tap "Install" to add SHADOW TRAP to your device.',
        ],
        stepsHi: [
          'ऊपरी दाएँ कोने में Chrome मेनू आइकन (⋮) पर टैप करें।',
          '"Install app" या "Add to Home screen" चुनें।',
          'SHADOW TRAP इंस्टॉल करने के लिए "Install" पर टैप करें।',
        ],
      };
    case 'android_browser':
      return {
        title: 'Install on Android Browser',
        titleHi: 'Android ब्राउज़र से इंस्टॉल करें',
        subtitle: 'For the best Android PWA experience, use Chrome or your browser menu.',
        subtitleHi: 'सर्वोत्तम Android PWA अनुभव के लिए Chrome या ब्राउज़र मेनू उपयोग करें।',
        steps: [
          'Open your browser menu (⋮ or ≡) and look for "Install" or "Add to Home screen".',
          'If your browser does not support installation, open this URL in Google Chrome.',
          'Tap "Install" to launch SHADOW TRAP in standalone mode.',
        ],
        stepsHi: [
          'अपने ब्राउज़र का मेनू (⋮ या ≡) खोलें और "Install" या "Add to Home screen" चुनें।',
          'यदि यह ब्राउज़र समर्थन नहीं करता, तो इस लिंक को Google Chrome में खोलें।',
          'स्टैंडअलोन मोड में खेलने के लिए "Install" टैप करें।',
        ],
      };
    default:
      return {
        title: 'Install SHADOW TRAP',
        titleHi: 'SHADOW TRAP इंस्टॉल करें',
        subtitle: 'Install as a standalone desktop or mobile app from a supported browser.',
        subtitleHi: 'समर्थित ब्राउज़र से इसे स्टैंडअलोन ऐप के रूप में इंस्टॉल करें।',
        steps: [
          'Open SHADOW TRAP in Google Chrome or Microsoft Edge.',
          'Click the Install icon in the address bar or open the browser menu.',
          'Select "Install SHADOW TRAP" to launch in standalone mode.',
        ],
        stepsHi: [
          'SHADOW TRAP को Google Chrome या Microsoft Edge में खोलें।',
          'एड्रेस बार में Install आइकन या ब्राउज़र मेनू खोलें।',
          'स्टैंडअलोन ऐप के रूप में चलाने के लिए "Install SHADOW TRAP" चुनें।',
        ],
      };
  }
}
