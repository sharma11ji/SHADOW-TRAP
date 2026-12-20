import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language } from '../game/types';
import { formatUpdateBytes } from '../services/appUpdateService';
import type { AppUpdateSnapshot } from '../services/appUpdateTypes';
import { UI } from './uiTokens';

interface AppUpdateOverlayProps {
  snapshot: AppUpdateSnapshot;
  language: Language;
  onStartUpdate: () => void;
  onCompleteInstall: () => void;
  onDismissFlexible: () => void;
}

function getStatusLabel(snapshot: AppUpdateSnapshot, hi: boolean): string {
  switch (snapshot.phase) {
    case 'available':
      return snapshot.requiresImmediateAction
        ? hi
          ? 'अनिवार्य सुरक्षा अपडेट उपलब्ध है'
          : 'Required security update available'
        : hi
          ? 'नया अपडेट उपलब्ध है'
          : 'Update available on Google Play';
    case 'pending':
      return hi ? 'डाउनलोड की तैयारी हो रही है...' : 'Preparing download...';
    case 'downloading':
      return snapshot.progressPercent !== null
        ? hi
          ? `डाउनलोड हो रहा है • ${snapshot.progressPercent}%`
          : `Downloading • ${snapshot.progressPercent}%`
        : hi
          ? 'डाउनलोड हो रहा है...'
          : 'Downloading update...';
    case 'downloaded':
      return snapshot.flushingProgress
        ? hi
          ? 'प्रगति सेव हो रही है...'
          : 'Saving your progress...'
        : hi
          ? 'इंस्टॉल के लिए तैयार'
          : 'Ready to install';
    case 'installing':
      return hi ? 'अपडेट इंस्टॉल हो रहा है...' : 'Installing update...';
    case 'installed':
      return hi ? 'अपडेट पूरा हुआ' : 'Update installed';
    case 'interrupted':
      return hi ? 'अपडेट रुक गया था — जारी रखें' : 'Update paused — resume to continue';
    case 'failed':
      return (
        snapshot.errorMessage ??
        (hi ? 'अपडेट पूरा नहीं हो सका। पुनः प्रयास करें।' : 'Update did not complete. Please retry.')
      );
    default:
      return '';
  }
}

/**
 * Minimalist dark-fantasy Google Play In-App Update UI.
 * Renders NOTHING when no verified Google Play update is active (preserving
 * the approved SHADOW TRAP UI completely on web and up-to-date Android builds).
 */
export const AppUpdateOverlay: React.FC<AppUpdateOverlayProps> = ({
  snapshot,
  language,
  onStartUpdate,
  onCompleteInstall,
  onDismissFlexible,
}) => {
  // Never render fake update UI outside verified Google Play Android sessions
  if (!snapshot.platformSupported || snapshot.source !== 'google_play') {
    return null;
  }

  const hi = language === 'hi';
  const sizeLabel = formatUpdateBytes(snapshot.totalBytesToDownload);
  const downloadedLabel = formatUpdateBytes(snapshot.bytesDownloaded);
  const statusLabel = getStatusLabel(snapshot, hi);

  // 1. IMMEDIATE UPDATE (Mandatory blocking security screen)
  if (snapshot.requiresImmediateAction) {
    const isBusy =
      snapshot.phase === 'pending' ||
      snapshot.phase === 'downloading' ||
      snapshot.phase === 'installing' ||
      snapshot.flushingProgress;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06060B]/92 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-label={hi ? 'अनिवार्य सुरक्षा अपडेट' : 'Required Security Update'}
        data-testid="immediate-update-screen"
      >
        <div className={`${UI.panel} max-w-md w-full`}>
          <div className={UI.panelHeader}>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/18 border border-[#7C3AED]/40 flex items-center justify-center text-[#A78BFA]">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#F8FAFC]">
                  {hi ? 'अनिवार्य अपडेट' : 'Required Update'}
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {hi ? 'आगे खेलने के लिए अपडेट आवश्यक है' : 'Update via Google Play to continue'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex flex-col gap-3.5">
            {/* Version & Size Metadata */}
            <div className={`${UI.card} p-3.5 grid grid-cols-2 gap-3 text-xs`}>
              <div>
                <div className="text-[#94A3B8] mb-0.5">
                  {hi ? 'मौजूदा वर्ज़न' : 'Installed'}
                </div>
                <div className="font-semibold text-[#F8FAFC] tabular-nums">
                  v{snapshot.installedVersionName}
                </div>
              </div>
              <div>
                <div className="text-[#94A3B8] mb-0.5">
                  {hi ? 'नया वर्ज़न' : 'Available'}
                </div>
                <div className="font-semibold text-[#38BDF8] tabular-nums">
                  {snapshot.availableVersionName
                    ? `v${snapshot.availableVersionName}`
                    : hi
                      ? 'नवीनतम'
                      : 'Latest'}
                  {sizeLabel ? ` • ${sizeLabel}` : ''}
                </div>
              </div>
            </div>

            {/* What's New */}
            {snapshot.whatsNew && (
              <div className={`${UI.card} p-3.5`}>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A78BFA] mb-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{hi ? 'नया क्या है' : "What's New"}</span>
                </div>
                <p className="text-xs leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                  {snapshot.whatsNew}
                </p>
              </div>
            )}

            {/* Progress & Status */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#E2E8F0] font-medium flex items-center gap-1.5">
                  {snapshot.phase === 'failed' || snapshot.phase === 'interrupted' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : snapshot.phase === 'downloaded' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                  )}
                  <span>{statusLabel}</span>
                </span>
                {downloadedLabel && sizeLabel && snapshot.phase === 'downloading' && (
                  <span className="text-[#94A3B8] tabular-nums">
                    {downloadedLabel} / {sizeLabel}
                  </span>
                )}
              </div>

              {(snapshot.phase === 'downloading' ||
                snapshot.phase === 'pending' ||
                snapshot.phase === 'installing' ||
                snapshot.phase === 'downloaded') && (
                <div
                  className="h-2 w-full rounded-full bg-[#0D0E17] overflow-hidden border border-white/[0.06]"
                  role="progressbar"
                  aria-valuenow={snapshot.progressPercent ?? 0}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-[#38BDF8] transition-all duration-200"
                    style={{ width: `${snapshot.progressPercent ?? 15}%` }}
                  />
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#94A3B8]">
              {hi
                ? 'आपकी गेम प्रगति, सेव डेटा और उपलब्धियाँ सुरक्षित रहेंगी।'
                : 'Your game progress, saves, and achievements are preserved automatically.'}
            </p>

            {/* Official Action Button */}
            {snapshot.phase === 'downloaded' ? (
              <button
                type="button"
                disabled={snapshot.flushingProgress}
                onClick={onCompleteInstall}
                className={`${UI.btnPrimary} w-full`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>
                  {snapshot.flushingProgress
                    ? hi
                      ? 'प्रगति सेव हो रही है...'
                      : 'Saving Progress...'
                    : hi
                      ? 'रीस्टार्ट और इंस्टॉल करें'
                      : 'Restart & Install'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={onStartUpdate}
                className={`${isBusy ? UI.btnDisabledSm : UI.btnPrimary} w-full`}
              >
                <Download className="w-4 h-4" />
                <span>
                  {snapshot.resumedAfterInterruption
                    ? hi
                      ? 'अपडेट जारी रखें'
                      : 'Resume Update'
                    : snapshot.phase === 'failed'
                      ? hi
                        ? 'पुनः प्रयास करें'
                        : 'Retry Update'
                      : isBusy
                        ? hi
                          ? 'Google Play अपडेट...'
                          : 'Updating via Google Play...'
                        : hi
                          ? 'अभी अपडेट करें'
                          : 'Update Now'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. FLEXIBLE UPDATE (Non-blocking floating bar; player can continue playing)
  const showFlexibleBanner =
    snapshot.mode === 'flexible' &&
    !snapshot.dismissedForCurrentVersion &&
    (snapshot.phase === 'available' ||
      snapshot.phase === 'pending' ||
      snapshot.phase === 'downloading' ||
      snapshot.phase === 'downloaded' ||
      snapshot.phase === 'installing' ||
      snapshot.phase === 'failed' ||
      snapshot.phase === 'interrupted');

  if (!showFlexibleBanner) {
    return null;
  }

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-sm pointer-events-auto"
      role="status"
      aria-live="polite"
      data-testid="flexible-update-banner"
    >
      <div className={`${UI.panel} p-4 flex flex-col gap-3`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#38BDF8]/14 border border-[#38BDF8]/30 flex items-center justify-center text-[#38BDF8] shrink-0 mt-0.5">
              {snapshot.phase === 'downloaded' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : snapshot.phase === 'failed' || snapshot.phase === 'interrupted' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F8FAFC] leading-tight">
                {statusLabel}
              </div>
              <div className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                v{snapshot.installedVersionName}
                {snapshot.availableVersionName ? ` → v${snapshot.availableVersionName}` : ''}
                {sizeLabel ? ` • ${sizeLabel}` : ''}
              </div>
            </div>
          </div>

          {snapshot.phase !== 'downloading' &&
            snapshot.phase !== 'installing' &&
            !snapshot.flushingProgress && (
              <button
                type="button"
                onClick={onDismissFlexible}
                aria-label={hi ? 'अपडेट संदेश बंद करें' : 'Dismiss update notice'}
                className="w-7 h-7 rounded-lg bg-[#1A1C2B] hover:bg-[#23263A] text-[#94A3B8] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
        </div>

        {snapshot.whatsNew && snapshot.phase === 'available' && (
          <p className="text-xs text-[#CBD5E1] leading-relaxed line-clamp-2">
            {snapshot.whatsNew}
          </p>
        )}

        {(snapshot.phase === 'downloading' || snapshot.phase === 'pending') && (
          <div className="flex flex-col gap-1">
            <div
              className="h-1.5 w-full rounded-full bg-[#0D0E17] overflow-hidden"
              role="progressbar"
              aria-valuenow={snapshot.progressPercent ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[#38BDF8] transition-all duration-200"
                style={{ width: `${snapshot.progressPercent ?? 12}%` }}
              />
            </div>
            {downloadedLabel && sizeLabel && (
              <div className="text-[11px] text-[#94A3B8] text-right tabular-nums">
                {downloadedLabel} / {sizeLabel}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {snapshot.phase === 'downloaded' ? (
            <button
              type="button"
              disabled={snapshot.flushingProgress}
              onClick={onCompleteInstall}
              className={UI.btnPrimarySm}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {snapshot.flushingProgress
                  ? hi
                    ? 'सेव हो रहा है...'
                    : 'Saving...'
                  : hi
                    ? 'रीस्टार्ट करें'
                    : 'Restart to Install'}
              </span>
            </button>
          ) : snapshot.phase === 'available' ||
            snapshot.phase === 'failed' ||
            snapshot.phase === 'interrupted' ? (
            <>
              <button
                type="button"
                onClick={onDismissFlexible}
                className={UI.btnSecondarySm}
              >
                {hi ? 'बाद में' : 'Later'}
              </button>
              <button
                type="button"
                onClick={onStartUpdate}
                className={UI.btnPrimarySm}
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {snapshot.phase === 'failed' || snapshot.phase === 'interrupted'
                    ? hi
                      ? 'पुनः प्रयास'
                      : 'Retry'
                    : hi
                      ? 'अपडेट'
                      : 'Update'}
                </span>
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
