import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type { Language } from '../game/types';
import { getInstallGuideCopy, type InstallGuidePlatform } from '../services/pwaService';
import { UI } from './uiTokens';

interface PWAInstallGuideModalProps {
  platform: InstallGuidePlatform;
  language: Language;
  onClose: () => void;
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  platform,
  language,
  onClose,
}) => {
  const hi = language === 'hi';
  const copy = getInstallGuideCopy(platform);

  return (
    <div
      className={UI.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={hi ? copy.titleHi : copy.title}
      data-testid="pwa-install-guide-modal"
    >
      <div className={`${UI.panel} max-w-sm w-full`}>
        <div className={UI.panelHeader}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/18 border border-[#7C3AED]/40 flex items-center justify-center text-[#A78BFA]">
              <Smartphone className="w-4 h-4" />
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#F8FAFC]">
              {hi ? copy.titleHi : copy.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={hi ? 'बंद करें' : 'Close install guide'}
            className={UI.btnIcon}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            {hi ? copy.subtitleHi : copy.subtitle}
          </p>

          <ol className="flex flex-col gap-2.5">
            {(hi ? copy.stepsHi : copy.steps).map((step, index) => (
              <li
                key={step}
                className={`${UI.card} p-3 flex items-start gap-3 text-xs text-[#E2E8F0] leading-relaxed`}
              >
                <span className="w-5 h-5 rounded-md bg-[#7C3AED]/25 text-[#C4B5FD] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <button type="button" onClick={onClose} className={`${UI.btnPrimary} w-full`}>
            {hi ? 'समझ गया' : 'Got It'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface PWAInstallBannerProps {
  language: Language;
  onInstall: () => void;
  onDismiss: () => void;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  language,
  onInstall,
  onDismiss,
}) => {
  const hi = language === 'hi';

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-sm pointer-events-auto"
      role="region"
      aria-label={hi ? 'ऐप इंस्टॉल करें' : 'Install SHADOW TRAP App'}
      data-testid="pwa-install-banner"
    >
      <div className={`${UI.panel} p-3.5 flex items-center justify-between gap-3`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/18 border border-[#7C3AED]/35 flex items-center justify-center text-[#A78BFA] shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F8FAFC] leading-tight truncate">
              {hi ? 'SHADOW TRAP इंस्टॉल करें' : 'Install SHADOW TRAP'}
            </div>
            <div className="text-[11px] text-[#94A3B8] truncate">
              {hi ? 'पूर्ण-स्क्रीन स्टैंडअलोन ऐप' : 'Full-screen standalone app'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onInstall}
            data-testid="pwa-banner-install-btn"
            className={UI.btnPrimarySm}
          >
            {hi ? 'इंस्टॉल' : 'Install'}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={hi ? 'इंस्टॉल प्रॉम्प्ट बंद करें' : 'Dismiss install prompt'}
            className="w-8 h-8 rounded-lg bg-[#1A1C2B] hover:bg-[#23263A] text-[#94A3B8] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface PWAUpdateToastProps {
  language: Language;
  applying: boolean;
  onReload: () => void;
  onDismiss: () => void;
}

export const PWAUpdateToast: React.FC<PWAUpdateToastProps> = ({
  language,
  applying,
  onReload,
  onDismiss,
}) => {
  const hi = language === 'hi';

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-sm pointer-events-auto"
      role="status"
      aria-live="polite"
      data-testid="pwa-sw-update-toast"
    >
      <div className={`${UI.panel} p-3.5 flex items-center justify-between gap-3`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center text-[#38BDF8] shrink-0">
            <RefreshCw className={`w-4 h-4 ${applying ? 'animate-spin' : ''}`} />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              {hi ? 'नया अपडेट तैयार है' : 'New version ready'}
            </div>
            <div className="text-[11px] text-[#94A3B8]">
              {hi ? 'ताज़ा संस्करण लोड करें' : 'Reload to update SHADOW TRAP'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={applying}
            onClick={onReload}
            className={UI.btnPrimarySm}
          >
            {applying ? (hi ? 'लोड...' : 'Updating...') : hi ? 'अपडेट' : 'Reload'}
          </button>
          {!applying && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={hi ? 'बाद में अपडेट करें' : 'Dismiss update notice'}
              className="w-8 h-8 rounded-lg bg-[#1A1C2B] hover:bg-[#23263A] text-[#94A3B8] hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface PWAInstalledToastProps {
  language: Language;
  onDismiss: () => void;
}

export const PWAInstalledToast: React.FC<PWAInstalledToastProps> = ({
  language,
  onDismiss,
}) => {
  const hi = language === 'hi';

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xs pointer-events-auto"
      role="status"
      aria-live="polite"
      data-testid="pwa-installed-toast"
    >
      <div className={`${UI.panel} px-4 py-3 flex items-center justify-between gap-2.5`}>
        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#F8FAFC]">
          <CheckCircle2 className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <span>{hi ? 'SHADOW TRAP इंस्टॉल हो गया' : 'SHADOW TRAP installed'}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={hi ? 'बंद करें' : 'Close notice'}
          className="text-[#94A3B8] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

interface OnlineConnectionErrorOverlayProps {
  isOnline: boolean;
  language: Language;
  onRetryOnline: () => void;
}

/**
 * SHADOW TRAP is an online-only PWA: when internet connectivity is lost,
 * present a clear connection error instead of faking offline gameplay.
 */
export const OnlineConnectionErrorOverlay: React.FC<OnlineConnectionErrorOverlayProps> = ({
  isOnline,
  language,
  onRetryOnline,
}) => {
  const [checking, setChecking] = useState(false);
  const [retryNote, setRetryNote] = useState<string | null>(null);

  if (isOnline) return null;

  const hi = language === 'hi';

  const handleRetry = async () => {
    setChecking(true);
    setRetryNote(null);
    try {
      if (navigator.onLine) {
        onRetryOnline();
        return;
      }
      // Verify live network reachability without using cached SW responses
      const res = await fetch(`${window.location.origin}${window.location.pathname}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      if (res.ok) {
        onRetryOnline();
        return;
      }
    } catch {
      // Still disconnected
    } finally {
      setChecking(false);
    }
    setRetryNote(
      hi
        ? 'अभी भी इंटरनेट कनेक्शन नहीं मिला। कृपया Wi-Fi या मोबाइल डेटा जांचें।'
        : 'Still offline. Please check your Wi-Fi or mobile data connection.',
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06060B]/92 backdrop-blur-md"
      role="alertdialog"
      aria-modal="true"
      aria-label={hi ? 'इंटरनेट कनेक्शन त्रुटि' : 'Internet Connection Required'}
      data-testid="online-connection-error"
    >
      <div className={`${UI.panel} max-w-sm w-full`}>
        <div className={UI.panelHeader}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
              <WifiOff className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#F8FAFC]">
                {hi ? 'कनेक्शन टूट गया' : 'Connection Lost'}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {hi ? 'ऑनलाइन गेमप्ले आवश्यक है' : 'Internet connection required'}
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            {hi
              ? 'SHADOW TRAP खेलने और क्लाउड प्रगति सिंक करने के लिए सक्रिय इंटरनेट कनेक्शन आवश्यक है। आपकी प्रगति सुरक्षित है।'
              : 'SHADOW TRAP requires an active internet connection for live gameplay and Firebase cloud sync. Your progress is safe.'}
          </p>

          {retryNote && (
            <p className="text-xs text-amber-300 leading-relaxed">{retryNote}</p>
          )}

          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRetry()}
            className={`${UI.btnPrimary} w-full`}
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>
              {checking
                ? hi
                  ? 'जांच हो रही है...'
                  : 'Checking...'
                : hi
                  ? 'पुनः कनेक्ट करें'
                  : 'Retry Connection'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
