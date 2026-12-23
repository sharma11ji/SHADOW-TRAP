import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  MoveDiagonal2,
  RotateCcw,
  Sparkles,
  Sword,
  X,
  Zap,
} from 'lucide-react';
import type {
  CustomTouchLayout,
  Language,
  TouchControlId,
  TouchControlMargin,
  TouchControlStyle,
} from '../game/types';
import {
  clampButtonPlacement,
  computeCompactTouchLayout,
  getControlBaseSize,
  MAX_CUSTOM_BUTTON_SCALE,
  MIN_CUSTOM_BUTTON_SCALE,
  resolveControlRect,
  sanitizeCustomTouchLayout,
  TOUCH_CONTROL_IDS_BUTTONS,
  TOUCH_CONTROL_IDS_JOYSTICK,
} from '../services/touchLayout';
import { UI } from './uiTokens';

interface TouchControlCustomizerProps {
  language: Language;
  styleMode: TouchControlStyle;
  scale: number;
  opacity: number;
  margin: TouchControlMargin;
  initialLayout?: CustomTouchLayout;
  onSave: (nextLayout: CustomTouchLayout | undefined) => void;
  onCancel: () => void;
}

interface DragState {
  id: TouchControlId;
  pointerId: number;
  startX: number;
  startY: number;
  startCenterX: number;
  startCenterY: number;
}

interface ResizeState {
  id: TouchControlId;
  pointerId: number;
  centerX: number;
  centerY: number;
  startDist: number;
  startScale: number;
}

const TOP_BAR_HEIGHT_PX = 44;

const CONTROL_LABELS: Record<TouchControlId, { en: string; hi: string }> = {
  left: { en: 'Move Left', hi: 'बाएँ' },
  right: { en: 'Move Right', hi: 'दाएँ' },
  joystick: { en: 'Joystick', hi: 'जॉयस्टिक' },
  jump: { en: 'Jump', hi: 'जंप' },
  attack: { en: 'Attack', hi: 'हमला' },
  dash: { en: 'Dash', hi: 'डैश' },
  special: { en: 'Special', hi: 'स्पेशल' },
};

function capturePointerSafe(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // ignore synthetic pointer events
  }
}

export const TouchControlCustomizer: React.FC<TouchControlCustomizerProps> = ({
  language,
  styleMode,
  scale,
  opacity,
  margin,
  initialLayout,
  onSave,
  onCancel,
}) => {
  const hi = language === 'hi';
  const controlIds =
    styleMode === 'joystick' ? TOUCH_CONTROL_IDS_JOYSTICK : TOUCH_CONTROL_IDS_BUTTONS;

  const [workingLayout, setWorkingLayout] = useState<CustomTouchLayout>(
    () => sanitizeCustomTouchLayout(initialLayout) ?? {},
  );
  const [selectedId, setSelectedId] = useState<TouchControlId>(() =>
    styleMode === 'joystick' ? 'joystick' : 'jump',
  );
  const [activeDragId, setActiveDragId] = useState<TouchControlId | null>(null);
  const [activeResizeId, setActiveResizeId] = useState<TouchControlId | null>(null);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 800, h: 360 },
  );

  const dragRef = useRef<DragState | null>(null);
  const resizeRef = useRef<ResizeState | null>(null);

  useEffect(() => {
    const syncViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // Capture Escape before underlying ModalShell sees it so only the customizer closes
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

  useEffect(() => {
    if (!controlIds.includes(selectedId)) {
      setSelectedId(controlIds[0]);
    }
  }, [controlIds, selectedId]);

  const baseLayout = useMemo(
    () =>
      computeCompactTouchLayout({
        viewportWidth: viewport.w,
        viewportHeight: viewport.h,
        userScale: scale,
        margin,
      }),
    [viewport.w, viewport.h, scale, margin],
  );

  const workingLayoutRef = useRef(workingLayout);
  workingLayoutRef.current = workingLayout;

  const selectedScale = workingLayout[selectedId]?.scale ?? 1;
  const selectedScalePct = Math.round(selectedScale * 100);
  const selectedIsCustom = Boolean(workingLayout[selectedId]);
  const hasAnyCustom = Object.keys(workingLayout).length > 0;
  const previewOpacity = Math.max(0.55, Math.min(1, opacity));

  const updateControlPlacement = useCallback(
    (id: TouchControlId, nextCenterX: number, nextCenterY: number, nextScale: number) => {
      const baseSizePx = getControlBaseSize(id, baseLayout);
      const clamped = clampButtonPlacement(
        {
          xRatio: nextCenterX / Math.max(320, viewport.w),
          yRatio: nextCenterY / Math.max(240, viewport.h),
          scale: nextScale,
        },
        baseSizePx,
        viewport.w,
        viewport.h,
        TOP_BAR_HEIGHT_PX,
      );
      setWorkingLayout((prev) => ({
        ...prev,
        [id]: clamped,
      }));
    },
    [baseLayout, viewport.w, viewport.h],
  );

  const handleSliderScaleChange = (pctValue: number) => {
    const nextScale = Math.max(
      MIN_CUSTOM_BUTTON_SCALE,
      Math.min(MAX_CUSTOM_BUTTON_SCALE, pctValue / 100),
    );
    const rect = resolveControlRect(
      selectedId,
      baseLayout,
      workingLayout,
      viewport.w,
      viewport.h,
      styleMode,
      TOP_BAR_HEIGHT_PX,
    );
    updateControlPlacement(selectedId, rect.centerX, rect.centerY, nextScale);
  };

  const handleResetSelected = () => {
    setWorkingLayout((prev) => {
      if (!prev[selectedId]) return prev;
      const next = { ...prev };
      delete next[selectedId];
      return next;
    });
  };

  const handleResetAll = () => {
    setWorkingLayout({});
  };

  const handleSave = () => {
    onSave(sanitizeCustomTouchLayout(workingLayout));
  };

  const finishDrag = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      dragRef.current !== null &&
      dragRef.current.pointerId !== pointerId
    ) {
      return;
    }
    dragRef.current = null;
    setActiveDragId(null);
  }, []);

  const finishResize = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      resizeRef.current !== null &&
      resizeRef.current.pointerId !== pointerId
    ) {
      return;
    }
    resizeRef.current = null;
    setActiveResizeId(null);
  }, []);

  const renderControlGlyph = (id: TouchControlId, iconPx: number, knobPx?: number) => {
    switch (id) {
      case 'left':
        return (
          <ChevronLeft
            strokeWidth={2.4}
            className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          />
        );
      case 'right':
        return (
          <ChevronRight
            strokeWidth={2.4}
            className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          />
        );
      case 'jump':
        return (
          <ArrowUp
            strokeWidth={2.5}
            className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          />
        );
      case 'attack':
        return (
          <Sword
            strokeWidth={2.2}
            className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
            style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          />
        );
      case 'dash':
        return (
          <Zap
            strokeWidth={2.2}
            style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          />
        );
      case 'special':
        return (
          <Sparkles
            strokeWidth={2.2}
            style={{ width: `${iconPx}px`, height: `${iconPx}px` }}
          />
        );
      case 'joystick':
        return (
          <div
            className="rounded-full bg-white/22 border border-white/65 shadow-[0_2px_8px_rgba(0,0,0,0.45)] pointer-events-none"
            style={{
              width: `${knobPx ?? baseLayout.knobSizePx}px`,
              height: `${knobPx ?? baseLayout.knobSizePx}px`,
            }}
          />
        );
    }
  };

  return (
    <div
      data-testid="touch-control-customizer"
      role="dialog"
      aria-modal="true"
      aria-label={hi ? 'टच कंट्रोल कस्टमाइज़ करें' : 'Customize Touch Controls'}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[70] select-none touch-none overflow-hidden bg-[#070811] text-[#F8FAFC]"
      style={{ WebkitTouchCallout: 'none' }}
    >
      {/* Subtle ambient radial vignette + tactical alignment grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(124,58,237,0.08),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:32px_32px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-1/2 border-t border-dashed border-white/[0.06]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-1/2 border-l border-dashed border-white/[0.06]"
      />

      {/* Slim top toolbar */}
      <header
        data-testid="customizer-toolbar"
        className="relative z-30 h-[44px] w-full px-2 sm:px-3 bg-[#12131F]/[0.94] border-b border-white/[0.08] flex items-center justify-between gap-2 overflow-hidden"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#38BDF8] shrink-0" aria-hidden="true" />
            <span
              data-testid="customizer-selected-label"
              className="text-[12px] sm:text-[13px] font-semibold text-[#F8FAFC] truncate max-w-[78px] sm:max-w-[110px]"
            >
              {hi ? CONTROL_LABELS[selectedId].hi : CONTROL_LABELS[selectedId].en}
            </span>
          </div>

          <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-[180px] sm:max-w-[220px]">
            <label htmlFor="customizer-size-slider" className="sr-only">
              {hi ? 'बटन आकार' : 'Button size'}
            </label>
            <input
              id="customizer-size-slider"
              data-testid="customizer-size-slider"
              type="range"
              min={Math.round(MIN_CUSTOM_BUTTON_SCALE * 100)}
              max={Math.round(MAX_CUSTOM_BUTTON_SCALE * 100)}
              step={1}
              value={selectedScalePct}
              onChange={(e) => handleSliderScaleChange(Number(e.target.value))}
              className="w-full min-w-[64px] st-slider st-slider-blue cursor-pointer"
            />
            <span
              data-testid="customizer-size-value"
              className="text-[12px] font-semibold tabular-nums text-[#CBD5E1] w-[38px] text-right shrink-0"
            >
              {selectedScalePct}%
            </span>
          </div>

          <button
            type="button"
            data-testid="reset-selected-control-btn"
            aria-label={hi ? 'चुना गया बटन रीसेट करें' : 'Reset selected button'}
            title={hi ? 'चुना गया बटन रीसेट करें' : 'Reset selected button'}
            disabled={!selectedIsCustom}
            onClick={handleResetSelected}
            className={`w-8 h-8 rounded-[8px] border flex items-center justify-center shrink-0 transition-all ${
              selectedIsCustom
                ? 'bg-[#1A1C2B] hover:bg-[#23263A] border-white/[0.12] text-[#E2E8F0] cursor-pointer active:scale-[0.96]'
                : 'bg-[#151724] border-white/[0.06] text-[#475569] cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="reset-touch-customizer-btn"
            disabled={!hasAnyCustom}
            onClick={handleResetAll}
            className={
              hasAnyCustom
                ? `${UI.btnSecondarySm} px-2 sm:px-2.5`
                : `${UI.btnDisabledSm} px-2 sm:px-2.5`
            }
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {hi ? 'रीसेट' : 'Reset'}
              <span className="hidden sm:inline">{hi ? '' : ' All'}</span>
            </span>
          </button>

          <button
            type="button"
            data-testid="cancel-touch-customizer-btn"
            onClick={onCancel}
            className={`${UI.btnSecondarySm} px-2 sm:px-2.5`}
          >
            <X className="w-3.5 h-3.5" />
            <span>{hi ? 'रद्द' : 'Cancel'}</span>
          </button>

          <button
            type="button"
            data-testid="save-touch-customizer-btn"
            onClick={handleSave}
            className={`${UI.btnPrimaryXs} px-2.5 sm:px-3`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{hi ? 'सेव' : 'Save'}</span>
          </button>
        </div>
      </header>

      {/* Subtle bottom-center instruction cue (fades while dragging/resizing) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-3.5 z-10 flex justify-center px-3 transition-opacity duration-150 ${
          activeDragId || activeResizeId ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <p className="text-[12px] font-medium text-[#94A3B8]/80 text-center leading-tight max-w-[320px]">
          {hi
            ? 'ड्रैग करें · कोने या स्लाइडर से आकार बदलें'
            : 'Drag to move · Corner or slider to resize'}
        </p>
      </div>

      {/* Interactive draggable / resizable controls */}
      <div className="fixed inset-0 z-20 pointer-events-none">
        {controlIds.map((id) => {
          const rect = resolveControlRect(
            id,
            baseLayout,
            workingLayout,
            viewport.w,
            viewport.h,
            styleMode,
            TOP_BAR_HEIGHT_PX,
          );
          const isSelected = selectedId === id;
          const isDragging = activeDragId === id;
          const isResizing = activeResizeId === id;
          const isJoystick = id === 'joystick';
          const scalePct = Math.round((workingLayout[id]?.scale ?? 1) * 100);
          const label = hi ? CONTROL_LABELS[id].hi : CONTROL_LABELS[id].en;

          return (
            <div
              key={id}
              data-testid={`customizer-slot-${id}`}
              data-selected={isSelected ? 'true' : 'false'}
              data-center-x={Math.round(rect.centerX)}
              data-center-y={Math.round(rect.centerY)}
              data-size={rect.sizePx}
              style={{
                position: 'fixed',
                left: `${rect.centerX - rect.sizePx / 2}px`,
                top: `${rect.centerY - rect.sizePx / 2}px`,
                width: `${rect.sizePx}px`,
                height: `${rect.sizePx}px`,
                zIndex: isSelected ? 30 : 20,
              }}
              className="pointer-events-auto touch-none select-none"
            >
              <button
                type="button"
                data-testid={`customizer-control-${id}`}
                aria-label={`${label} (${scalePct}%)`}
                aria-pressed={isSelected}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  capturePointerSafe(e.currentTarget, e.pointerId);
                  setSelectedId(id);
                  setActiveDragId(id);
                  dragRef.current = {
                    id,
                    pointerId: e.pointerId,
                    startX: e.clientX,
                    startY: e.clientY,
                    startCenterX: rect.centerX,
                    startCenterY: rect.centerY,
                  };
                }}
                onPointerMove={(e) => {
                  const drag = dragRef.current;
                  if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const nextX = drag.startCenterX + (e.clientX - drag.startX);
                  const nextY = drag.startCenterY + (e.clientY - drag.startY);
                  const currentScale = workingLayoutRef.current[id]?.scale ?? 1;
                  updateControlPlacement(id, nextX, nextY, currentScale);
                }}
                onPointerUp={(e) => finishDrag(e.pointerId)}
                onPointerCancel={(e) => finishDrag(e.pointerId)}
                onLostPointerCapture={() => finishDrag()}
                className={`relative w-full h-full rounded-full flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] transition-colors duration-75 ${
                  isSelected
                    ? isDragging || isResizing
                      ? 'bg-[#7C3AED]/45 border-2 border-[#38BDF8] text-white shadow-[0_0_0_3px_rgba(124,58,237,0.42)]'
                      : 'bg-[#0E1120]/75 border-2 border-[#38BDF8] text-white shadow-[0_0_0_2px_rgba(124,58,237,0.35)]'
                    : id === 'jump'
                      ? 'bg-[#090B12]/60 border border-white/30 text-white/95'
                      : 'bg-[#090B12]/52 border border-white/22 text-white/90'
                }`}
                style={{ opacity: isSelected ? 1 : previewOpacity }}
              >
                {isJoystick && (
                  <div
                    aria-hidden="true"
                    className="absolute rounded-full border border-white/12 pointer-events-none"
                    style={{ inset: `${Math.max(4, Math.round(rect.sizePx * 0.09))}px` }}
                  />
                )}
                {renderControlGlyph(id, rect.iconSizePx, rect.knobSizePx)}
              </button>

              {/* Corner drag handle for free resizing on the selected button */}
              {isSelected && (
                <button
                  type="button"
                  data-testid="customizer-resize-handle"
                  aria-label={hi ? `${label} का आकार बदलें` : `Resize ${label}`}
                  title={hi ? 'आकार बदलने के लिए ड्रैग करें' : 'Drag to resize'}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    capturePointerSafe(e.currentTarget, e.pointerId);
                    const startDist = Math.max(
                      12,
                      Math.hypot(e.clientX - rect.centerX, e.clientY - rect.centerY),
                    );
                    setActiveResizeId(id);
                    resizeRef.current = {
                      id,
                      pointerId: e.pointerId,
                      centerX: rect.centerX,
                      centerY: rect.centerY,
                      startDist,
                      startScale: workingLayoutRef.current[id]?.scale ?? 1,
                    };
                  }}
                  onPointerMove={(e) => {
                    const rz = resizeRef.current;
                    if (!rz || rz.id !== id || rz.pointerId !== e.pointerId) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const curDist = Math.hypot(e.clientX - rz.centerX, e.clientY - rz.centerY);
                    const ratio = curDist / rz.startDist;
                    const nextScale = Math.max(
                      MIN_CUSTOM_BUTTON_SCALE,
                      Math.min(MAX_CUSTOM_BUTTON_SCALE, rz.startScale * ratio),
                    );
                    updateControlPlacement(id, rz.centerX, rz.centerY, nextScale);
                  }}
                  onPointerUp={(e) => finishResize(e.pointerId)}
                  onPointerCancel={(e) => finishResize(e.pointerId)}
                  onLostPointerCapture={() => finishResize()}
                  className="absolute -right-2 -bottom-2 w-7 h-7 rounded-full bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#06070D] border-2 border-[#06070D] shadow-[0_2px_8px_rgba(0,0,0,0.65)] flex items-center justify-center cursor-nwse-resize touch-none select-none z-40 active:scale-95"
                >
                  <MoveDiagonal2 className="w-3.5 h-3.5" strokeWidth={2.5} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
