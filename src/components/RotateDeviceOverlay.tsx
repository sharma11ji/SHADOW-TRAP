import React, { useState } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';
import type { Language } from '../game/types';
import type { OrientationLockStatus } from '../services/orientationService';
import { UI } from './uiTokens';

interface RotateDeviceOverlayProps {
  visible: boolean;
  language: Language;
  canAttemptLock: boolean;
  lockStatus: OrientationLockStatus;
  onRequestLandscape: () => Promise<OrientationLockStatus>;
  onDismiss: () => void;
}

/**
 * Clean, non-blocking rotate-to-landscape guidance overlay for mobile portrait browsers
 * when automatic Screen Orientation API locking is unavailable.
 * Includes a session dismissal button so unsupported devices never face an endless loop.
 */
export const RotateDeviceOverlay: React.FC<RotateDeviceOverlayProps> = ({
  visible,
  language,
  canAttemptLock,
  lockStatus,
  onRequestLandscape,
  onDismiss,
}) => {
  const [locking, setLocking] = useState(false);

  if (!visible) return null;

  const hi = language === 'hi';

  const handleLockClick = async () => {
    setLocking(true);
    try {
      await onRequestLandscape();
    } finally {
      setLocking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#06060B]/94 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={hi ? 'लैंडस्केप मोड में घुमाएँ' : 'Rotate to Landscape'}
      data-testid="rotate-device-overlay"
    >
      <div className={`${UI.panel} max-w-xs w-full p-4 sm:p-5 text-center flex flex-col items-center gap-3`}>
        <div className="relative w-12 h-12 rounded-xl bg-[#7C3AED]/15 border border-[#7C3AED]/40 flex items-center justify-center text-[#A78BFA]">
          <Smartphone className="w-6 h-6 animate-rotate-phone" />
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-base font-bold tracking-wide text-[#F8FAFC]">
            {hi ? 'फ़ोन को लैंडस्केप घुमाएँ' : 'Rotate to Landscape'}
          </h2>
          <p className="text-xs text-[#94A3B8] leading-snug">
            {hi
              ? 'बेहतर अरीना दृश्य और टच कंट्रोल के लिए लैंडस्केप मोड चुनें।'
              : 'Turn sideways for full-arena view and compact touch controls.'}
          </p>
        </div>

        {lockStatus === 'denied' && (
          <p className="text-[11px] text-[#38BDF8] leading-snug">
            {hi
              ? 'इस ब्राउज़र में ऑटो-रोटेशन उपलब्ध नहीं है — कृपया डिवाइस को हाथ से घुमाएँ।'
              : 'Auto-rotation is restricted by this browser — simply turn your device sideways.'}
          </p>
        )}

        <div className="w-full flex flex-col gap-2.5 pt-1">
          {canAttemptLock && lockStatus !== 'unsupported' && (
            <button
              type="button"
              disabled={locking}
              data-testid="rotate-lock-btn"
              onClick={() => void handleLockClick()}
              className={`${UI.btnPrimary} w-full`}
            >
              <RotateCw className={`w-4 h-4 ${locking ? 'animate-spin' : ''}`} />
              <span>
                {locking
                  ? hi
                    ? 'घुमाया जा रहा है...'
                    : 'Switching...'
                  : hi
                    ? 'लैंडस्केप मोड'
                    : 'Switch to Landscape'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="rotate-continue-portrait-btn"
            onClick={onDismiss}
            className={`${UI.btnSecondary} w-full text-xs`}
          >
            {hi ? 'पोर्ट्रेट में जारी रखें' : 'Continue in Portrait'}
          </button>
        </div>
      </div>
    </div>
  );
};
