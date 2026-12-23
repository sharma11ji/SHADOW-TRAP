/**
 * Layout math for Troll Mode touch controls & canvas reservation.
 * Reuses Shadow Trap's touchLayout clamp/scale constants so both games share one system.
 * Guarantees default controls NEVER cover the playable 16:9 canvas (player, floors, spikes, doors).
 */
import {
  clampButtonPlacement,
  MAX_CUSTOM_BUTTON_SCALE,
  MIN_CUSTOM_BUTTON_SCALE,
} from './touchLayout';
import type {
  TrollTouchButtonId,
  TrollTouchButtonPlacement,
  TrollTouchSettings,
} from '../game/troll/types';

export const TROLL_HEADER_HEIGHT_PX = 36;
export const TROLL_DEFAULT_DIR_SIZE_PX = 48;
export const TROLL_DEFAULT_JUMP_SIZE_PX = 54;
export const TROLL_MIN_BUTTON_SIZE_PX = 48;
export const TROLL_BUTTON_GAP_PX = 8;
export const TROLL_EDGE_MARGIN_PX = 8;
export const TROLL_HIT_PADDING_PX = 7; // invisible touch target extends beyond visible circle
export const TROLL_OVERLAP_BUFFER_PX = 8;

export const TROLL_TOUCH_BUTTON_IDS: readonly TrollTouchButtonId[] = ['left', 'right', 'jump'];

export interface TrollCanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TrollResolvedButton {
  id: TrollTouchButtonId;
  centerX: number;
  centerY: number;
  sizePx: number;
  hitSizePx: number;
  isCustom: boolean;
}

export type TrollControlPlacementMode = 'side-margins' | 'bottom-strip';

export interface TrollStageLayout {
  mode: TrollControlPlacementMode;
  canvas: TrollCanvasRect;
  buttons: Record<TrollTouchButtonId, TrollResolvedButton>;
  leftReservePx: number;
  rightReservePx: number;
  bottomReservePx: number;
}

export function getTrollBaseButtonSize(
  id: TrollTouchButtonId,
  sizeScale = 1,
): number {
  const safeScale = Number.isFinite(sizeScale) ? Math.max(0.85, Math.min(1.4, sizeScale)) : 1;
  const base = id === 'jump' ? TROLL_DEFAULT_JUMP_SIZE_PX : TROLL_DEFAULT_DIR_SIZE_PX;
  return Math.max(TROLL_MIN_BUTTON_SIZE_PX, Math.round(base * safeScale));
}

function fit16x9(availW: number, availH: number): { w: number; h: number } {
  const safeW = Math.max(160, availW);
  const safeH = Math.max(90, availH);
  const aspect = 16 / 9;
  if (safeW / safeH > aspect) {
    const h = Math.floor(safeH);
    const w = Math.floor(h * aspect);
    return { w, h };
  }
  const w = Math.floor(safeW);
  const h = Math.floor(w / aspect);
  return { w, h };
}

/**
 * Picks whichever layout ('side-margins' vs 'bottom-strip') produces the LARGEST 16:9 canvas
 * while guaranteeing zero overlap with the default touch controls (when controls are visible).
 */
export function computeTrollStageLayout(input: {
  viewportWidth: number;
  viewportHeight: number;
  showControls: boolean;
  headerHeightPx?: number;
  touchSettings?: TrollTouchSettings;
}): TrollStageLayout {
  const vw = Math.max(320, input.viewportWidth);
  const vh = Math.max(240, input.viewportHeight);
  const headerH = input.headerHeightPx ?? TROLL_HEADER_HEIGHT_PX;
  const availH = Math.max(120, vh - headerH);

  const settings = input.touchSettings;
  const sizeScale = settings?.sizeScale ?? 1;
  const swapSides = Boolean(settings?.swapSides);
  const custom = settings?.customLayout;

  const baseDir = getTrollBaseButtonSize('left', sizeScale);
  const baseJump = getTrollBaseButtonSize('jump', sizeScale);

  const arrowsClusterW = baseDir * 2 + TROLL_BUTTON_GAP_PX + TROLL_EDGE_MARGIN_PX * 2;
  const jumpClusterW = baseJump + TROLL_EDGE_MARGIN_PX * 2;

  let mode: TrollControlPlacementMode = 'side-margins';
  let leftReservePx = 0;
  let rightReservePx = 0;
  let bottomReservePx = 0;
  let canvas: TrollCanvasRect;

  if (!input.showControls) {
    const fit = fit16x9(vw, availH);
    canvas = {
      left: Math.round((vw - fit.w) / 2),
      top: Math.round(headerH + (availH - fit.h) / 2),
      width: fit.w,
      height: fit.h,
    };
  } else {
    const sideLeft = swapSides ? jumpClusterW : arrowsClusterW;
    const sideRight = swapSides ? arrowsClusterW : jumpClusterW;
    const fitSide = fit16x9(Math.max(160, vw - sideLeft - sideRight), availH);
    const areaSide = fitSide.w * fitSide.h;

    const stripH = Math.max(baseDir, baseJump) + TROLL_EDGE_MARGIN_PX * 2;
    const fitBottom = fit16x9(vw, Math.max(90, availH - stripH));
    const areaBottom = fitBottom.w * fitBottom.h;

    if (areaSide >= areaBottom) {
      mode = 'side-margins';
      leftReservePx = sideLeft;
      rightReservePx = sideRight;
      const innerW = vw - sideLeft - sideRight;
      canvas = {
        left: Math.round(sideLeft + (innerW - fitSide.w) / 2),
        top: Math.round(headerH + (availH - fitSide.h) / 2),
        width: fitSide.w,
        height: fitSide.h,
      };
    } else {
      mode = 'bottom-strip';
      bottomReservePx = stripH;
      const innerH = availH - stripH;
      canvas = {
        left: Math.round((vw - fitBottom.w) / 2),
        top: Math.round(headerH + (innerH - fitBottom.h) / 2),
        width: fitBottom.w,
        height: fitBottom.h,
      };
    }
  }

  // Default non-overlapping button positions
  const dirCenterY = vh - TROLL_EDGE_MARGIN_PX - baseDir / 2;
  const jumpCenterY = vh - TROLL_EDGE_MARGIN_PX - baseJump / 2;

  const defaultCenters: Record<TrollTouchButtonId, { x: number; y: number }> = swapSides
    ? {
        jump: { x: TROLL_EDGE_MARGIN_PX + baseJump / 2, y: jumpCenterY },
        left: {
          x: vw - TROLL_EDGE_MARGIN_PX - baseDir - TROLL_BUTTON_GAP_PX - baseDir / 2,
          y: dirCenterY,
        },
        right: { x: vw - TROLL_EDGE_MARGIN_PX - baseDir / 2, y: dirCenterY },
      }
    : {
        left: { x: TROLL_EDGE_MARGIN_PX + baseDir / 2, y: dirCenterY },
        right: {
          x: TROLL_EDGE_MARGIN_PX + baseDir + TROLL_BUTTON_GAP_PX + baseDir / 2,
          y: dirCenterY,
        },
        jump: { x: vw - TROLL_EDGE_MARGIN_PX - baseJump / 2, y: jumpCenterY },
      };

  const buttons = {} as Record<TrollTouchButtonId, TrollResolvedButton>;
  for (const id of TROLL_TOUCH_BUTTON_IDS) {
    const baseSize = getTrollBaseButtonSize(id, sizeScale);
    const override = custom?.[id];
    if (override) {
      const clampedScale = Math.max(
        TROLL_MIN_BUTTON_SIZE_PX / baseSize,
        Math.max(MIN_CUSTOM_BUTTON_SCALE, Math.min(MAX_CUSTOM_BUTTON_SCALE, override.scale)),
      );
      const placed = clampButtonPlacement(
        { xRatio: override.xRatio, yRatio: override.yRatio, scale: clampedScale },
        baseSize,
        vw,
        vh,
        headerH,
      );
      const sizePx = Math.max(TROLL_MIN_BUTTON_SIZE_PX, Math.round(baseSize * placed.scale));
      buttons[id] = {
        id,
        centerX: placed.xRatio * vw,
        centerY: placed.yRatio * vh,
        sizePx,
        hitSizePx: sizePx + TROLL_HIT_PADDING_PX * 2,
        isCustom: true,
      };
    } else {
      buttons[id] = {
        id,
        centerX: defaultCenters[id].x,
        centerY: defaultCenters[id].y,
        sizePx: baseSize,
        hitSizePx: baseSize + TROLL_HIT_PADDING_PX * 2,
        isCustom: false,
      };
    }
  }

  return {
    mode,
    canvas,
    buttons,
    leftReservePx,
    rightReservePx,
    bottomReservePx,
  };
}

/**
 * Ensures a dragged/resized button stays inside viewport bounds AND never overlaps
 * another Troll button. Used by TrollTouchCustomizer for live collision-free editing.
 */
export function resolveNonOverlappingPlacement(
  movingId: TrollTouchButtonId,
  desiredX: number,
  desiredY: number,
  desiredScale: number,
  others: Record<TrollTouchButtonId, { centerX: number; centerY: number; sizePx: number }>,
  baseSizePx: number,
  viewportWidth: number,
  viewportHeight: number,
  headerHeightPx = TROLL_HEADER_HEIGHT_PX,
): TrollTouchButtonPlacement {
  const minScale = TROLL_MIN_BUTTON_SIZE_PX / baseSizePx;
  const clampedScale = Math.max(minScale, Math.min(MAX_CUSTOM_BUTTON_SCALE, desiredScale));
  const movingSize = Math.max(TROLL_MIN_BUTTON_SIZE_PX, baseSizePx * clampedScale);
  const movingR = movingSize / 2;

  let x = desiredX;
  let y = desiredY;

  // Iterative circle separation so buttons cannot sit on top of each other
  for (let pass = 0; pass < 4; pass++) {
    for (const otherId of TROLL_TOUCH_BUTTON_IDS) {
      if (otherId === movingId) continue;
      const other = others[otherId];
      const minDist = movingR + other.sizePx / 2 + TROLL_OVERLAP_BUFFER_PX;
      let dx = x - other.centerX;
      let dy = y - other.centerY;
      let dist = Math.hypot(dx, dy);
      if (dist < minDist) {
        if (dist < 0.01) {
          dx = 1;
          dy = 0;
          dist = 1;
        }
        const push = minDist - dist;
        x += (dx / dist) * push;
        y += (dy / dist) * push;
      }
    }
    const clamped = clampButtonPlacement(
      { xRatio: x / viewportWidth, yRatio: y / viewportHeight, scale: clampedScale },
      baseSizePx,
      viewportWidth,
      viewportHeight,
      headerHeightPx,
    );
    x = clamped.xRatio * viewportWidth;
    y = clamped.yRatio * viewportHeight;
  }

  return clampButtonPlacement(
    { xRatio: x / viewportWidth, yRatio: y / viewportHeight, scale: clampedScale },
    baseSizePx,
    viewportWidth,
    viewportHeight,
    headerHeightPx,
  );
}
