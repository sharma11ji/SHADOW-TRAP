import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import { createTrollState } from '../../game/troll/engine';
import { TROLL_HEIGHT, TROLL_WIDTH } from '../../game/troll/levels';
import {
  createDefaultTrollTouchSettings,
  sanitizeTrollTouchSettings,
} from '../../game/troll/progression';
import { TrollRenderer } from '../../game/troll/renderer';
import type { Language } from '../../game/types';
import type {
  TrollTouchButtonId,
  TrollTouchSettings,
} from '../../game/troll/types';
import {
  computeTrollStageLayout,
  getTrollBaseButtonSize,
  resolveNonOverlappingPlacement,
  TROLL_TOUCH_BUTTON_IDS,
} from '../../services/trollTouchLayout';
import { UI } from '../uiTokens';

interface TrollTouchCustomizerProps {
  language: Language;
  initialSettings?: TrollTouchSettings;
  previewLevelIndex?: number; // draws a real Troll level behind buttons if renderBackgroundPreview is true
  renderBackgroundPreview?: boolean;
  onSave: (nextSettings: TrollTouchSettings) => void;
  onCancel: () => void;
}

const TOOLBAR_H = 44;

const LABELS: Record<TrollTouchButtonId, { en: string; hi: string }> = {
  left: { en: 'Left', hi: 'बाएँ' },
  right: { en: 'Right', hi: 'दाएँ' },
  jump: { en: 'Jump', hi: 'जंप' },
};

function captureSafe(el: HTMLElement, id: number): void {
  try {
    el.setPointerCapture(id);
  } catch {
    // ignore synthetic pointer events
  }
}

export const TrollTouchCustomizer: React.FC<TrollTouchCustomizerProps> = ({
  language,
  initialSettings,
  previewLevelIndex = 0,
  renderBackgroundPreview = false,
  onSave,
  onCancel,
}) => {
  const hi = language === 'hi';
  const [settings, setSettings] = useState<TrollTouchSettings>(
    () =>
      sanitizeTrollTouchSettings(initialSettings) ?? createDefaultTrollTouchSettings(),
  );
  const [draggingId, setDraggingId] = useState<TrollTouchButtonId | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 800,
    h: typeof window !== 'undefined' ? window.innerHeight : 360,
  }));

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    id: TrollTouchButtonId;
    pointerId: number;
    startX: number;
    startY: number;
    startCenterX: number;
    startCenterY: number;
  } | null>(null);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Capture Escape so only the customizer closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const stageLayout = useMemo(
    () =>
      computeTrollStageLayout({
        viewportWidth: viewport.w,
        viewportHeight: viewport.h,
        showControls: true,
        headerHeightPx: TOOLBAR_H,
        touchSettings: settings,
      }),
    [viewport.w, viewport.h, settings],
  );

  // When opened from Settings (outside active Troll gameplay), render a real Troll level preview
  useEffect(() => {
    if (!renderBackgroundPreview) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const renderer = new TrollRenderer();
    const previewState = createTrollState(previewLevelIndex);
    renderer.render(ctx, previewState, 0, { reducedMotion: true });
    return () => {
      renderer.dispose();
    };
  }, [renderBackgroundPreview, previewLevelIndex, stageLayout.canvas.width, stageLayout.canvas.height]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const layoutRef = useRef(stageLayout);
  layoutRef.current = stageLayout;

  const handleDragMove = useCallback(
    (id: TrollTouchButtonId, e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();

      const desiredX = drag.startCenterX + (e.clientX - drag.startX);
      const desiredY = drag.startCenterY + (e.clientY - drag.startY);
      const curSettings = settingsRef.current;
      const curLayout = layoutRef.current;
      const baseSize = getTrollBaseButtonSize(id, curSettings.sizeScale);
      const existingScale = curSettings.customLayout?.[id]?.scale ?? 1;

      const placement = resolveNonOverlappingPlacement(
        id,
        desiredX,
        desiredY,
        existingScale,
        curLayout.buttons,
        baseSize,
        viewport.w,
        viewport.h,
        TOOLBAR_H,
      );

      setSettings((prev) => ({
        ...prev,
        customLayout: {
          ...(prev.customLayout ?? {}),
          [id]: placement,
        },
      }));
    },
    [viewport.w, viewport.h],
  );

  const finishDrag = useCallback((pointerId?: number) => {
    if (pointerId !== undefined && dragRef.current && dragRef.current.pointerId !== pointerId) {
      return;
    }
    dragRef.current = null;
    setDraggingId(null);
  }, []);

  const handleSwapSides = () => {
    setSettings((prev) => ({
      ...prev,
      swapSides: !prev.swapSides,
      customLayout: undefined,
    }));
  };

  const handleReset = () => {
    setSettings(createDefaultTrollTouchSettings());
  };

  const handleSave = () => {
    const clean = sanitizeTrollTouchSettings(settings) ?? createDefaultTrollTouchSettings();
    onSave(clean);
  };

  return (
    <div
      data-testid="troll-touch-customizer"
      role="dialog"
      aria-modal="true"
      aria-label={hi ? 'ट्रॉल कंट्रोल कस्टमाइज़ करें' : 'Customize Troll Controls'}
      onContextMenu={(e) => e.preventDefault()}
      className={`fixed inset-0 z-[70] select-none touch-none overflow-hidden ${
        renderBackgroundPreview ? 'bg-[#14203a]' : 'bg-[#090d1a]/38'
      }`}
    >
      {/* Real level preview when opened from SettingsModal */}
      {renderBackgroundPreview && (
        <canvas
          ref={previewCanvasRef}
          width={TROLL_WIDTH}
          height={TROLL_HEIGHT}
          style={{
            position: 'fixed',
            left: `${stageLayout.canvas.left}px`,
            top: `${stageLayout.canvas.top}px`,
            width: `${stageLayout.canvas.width}px`,
            height: `${stageLayout.canvas.height}px`,
          }}
          className="pointer-events-none rounded-[4px] border border-[#1b2a49] bg-[#dde8ef] shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
        />
      )}

      {/* Slim top customizer toolbar — fits cleanly down to 640px without clipping Save */}
      <header className="relative z-40 h-[44px] w-full px-2 bg-[#0f182c]/95 border-b border-white/12 flex items-center justify-between gap-1.5 text-[#F8FAFC]">
        <div className="flex items-center gap-1.5 md:gap-3 min-w-0">
          {/* Size slider */}
          <label className="flex items-center gap-1 text-[11px] md:text-[12px] text-[#cbd5e1] whitespace-nowrap">
            <span>{hi ? 'आकार' : 'Size'}</span>
            <input
              data-testid="troll-customizer-size"
              type="range"
              min={85}
              max={140}
              step={1}
              value={Math.round(settings.sizeScale * 100)}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  sizeScale: Number(e.target.value) / 100,
                }))
              }
              className="w-14 md:w-20 st-slider cursor-pointer"
            />
            <span className="tabular-nums text-[#F8FAFC] font-semibold w-8 text-right">
              {Math.round(settings.sizeScale * 100)}%
            </span>
          </label>

          {/* Opacity slider */}
          <label className="flex items-center gap-1 text-[11px] md:text-[12px] text-[#cbd5e1] whitespace-nowrap">
            <span>{hi ? 'दृश्यता' : 'Opacity'}</span>
            <input
              data-testid="troll-customizer-opacity"
              type="range"
              min={15}
              max={85}
              step={1}
              value={Math.round(settings.opacity * 100)}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  opacity: Number(e.target.value) / 100,
                }))
              }
              className="w-14 md:w-20 st-slider st-slider-blue cursor-pointer"
            />
            <span className="tabular-nums text-[#F8FAFC] font-semibold w-8 text-right">
              {Math.round(settings.opacity * 100)}%
            </span>
          </label>

          {/* Swap Sides (left-handed mode) */}
          <button
            type="button"
            data-testid="troll-customizer-swap"
            aria-label={hi ? 'बाएँ हाथ के लिए साइड बदलें' : 'Swap sides (left-handed)'}
            aria-pressed={settings.swapSides}
            onClick={handleSwapSides}
            className={`${settings.swapSides ? UI.btnAccentBlueXs : UI.btnSecondarySm} px-2`}
            title={hi ? 'बाएँ हाथ के लिए साइड बदलें' : 'Swap sides (left-handed)'}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{hi ? 'साइड बदलें' : 'Swap Sides'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 md:gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="troll-customizer-reset"
            aria-label={hi ? 'रीसेट' : 'Reset'}
            onClick={handleReset}
            className={`${UI.btnSecondarySm} px-2`}
            title={hi ? 'डिफ़ॉल्ट पर रीसेट करें' : 'Reset to default'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{hi ? 'रीसेट' : 'Reset'}</span>
          </button>
          <button
            type="button"
            data-testid="troll-customizer-cancel"
            onClick={onCancel}
            className={`${UI.btnSecondarySm} px-2`}
          >
            <X className="w-3.5 h-3.5" />
            <span>{hi ? 'रद्द' : 'Cancel'}</span>
          </button>
          <button
            type="button"
            data-testid="troll-customizer-save"
            onClick={handleSave}
            className={`${UI.btnPrimaryXs} px-2.5`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{hi ? 'सेव' : 'Save'}</span>
          </button>
        </div>
      </header>

      {/* Subtle helper cue */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed left-1/2 -translate-x-1/2 top-[52px] z-20 px-2.5 py-0.5 rounded-full border border-white/15 text-[11px] font-medium text-[#dde8ef] transition-opacity ${
          draggingId ? 'opacity-0' : 'opacity-100'
        }`}
        style={{ backgroundColor: 'rgba(15, 24, 44, 0.9)' }}
      >
        {hi ? 'बटन कहीं भी ड्रैग करें' : 'Drag buttons anywhere · overlap & edge protected'}
      </div>

      {/* Draggable round Troll controls */}
      {TROLL_TOUCH_BUTTON_IDS.map((id) => {
        const spec = stageLayout.buttons[id];
        const isJump = id === 'jump';
        const isDragging = draggingId === id;
        const iconPx = Math.max(22, Math.round(spec.sizePx * 0.44));
        const label = hi ? LABELS[id].hi : LABELS[id].en;

        return (
          <button
            key={id}
            type="button"
            data-testid={`troll-customizer-btn-${id}`}
            data-center-x={Math.round(spec.centerX)}
            data-center-y={Math.round(spec.centerY)}
            data-size={spec.sizePx}
            aria-label={`Drag ${label}`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              captureSafe(e.currentTarget, e.pointerId);
              setDraggingId(id);
              dragRef.current = {
                id,
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                startCenterX: spec.centerX,
                startCenterY: spec.centerY,
              };
            }}
            onPointerMove={(e) => handleDragMove(id, e)}
            onPointerUp={(e) => finishDrag(e.pointerId)}
            onPointerCancel={(e) => finishDrag(e.pointerId)}
            onLostPointerCapture={() => finishDrag()}
            style={{
              position: 'fixed',
              left: `${spec.centerX - spec.sizePx / 2}px`,
              top: `${spec.centerY - spec.sizePx / 2}px`,
              width: `${spec.sizePx}px`,
              height: `${spec.sizePx}px`,
              opacity: isDragging ? 0.92 : settings.opacity,
              boxShadow: isDragging
                ? '0 0 0 3px rgba(246,192,0,0.9)'
                : '0 0 0 2px rgba(56,189,248,0.65)',
            }}
            className={`z-30 rounded-full flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing ${
              isJump
                ? 'bg-[#2bb673] border-[2px] border-[#0f172a] text-[#f7fbfd]'
                : 'bg-[#dde8ef] border-[2px] border-[#0f172a] text-[#0f172a]'
            }`}
          >
            {id === 'left' && <ChevronLeft strokeWidth={2.6} style={{ width: iconPx, height: iconPx }} />}
            {id === 'right' && <ChevronRight strokeWidth={2.6} style={{ width: iconPx, height: iconPx }} />}
            {id === 'jump' && <ArrowUp strokeWidth={2.8} style={{ width: iconPx, height: iconPx }} />}
          </button>
        );
      })}
    </div>
  );
};
