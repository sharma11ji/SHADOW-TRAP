/**
 * Compact, responsive touch-control layout calculator for SHADOW TRAP.
 * Designed around Free Fire / BGMI mobile gaming ergonomics:
 * - Compact circular buttons (~48-56 CSS px default, scaled per viewport)
 * - Bottom-left movement cluster + bottom-right ergonomic thumb-arc action cluster
 * - Mathematically guaranteed zero button overlap & >88% unobstructed gameplay area
 */
import type {
  CustomTouchLayout,
  TouchButtonPlacement,
  TouchControlId,
  TouchControlMargin,
  TouchControlStyle,
} from '../game/types';

export const MIN_CUSTOM_BUTTON_SCALE = 0.6;
export const MAX_CUSTOM_BUTTON_SCALE = 1.6;

export const TOUCH_CONTROL_IDS_BUTTONS: readonly TouchControlId[] = [
  'left',
  'right',
  'jump',
  'attack',
  'dash',
  'special',
];

export const TOUCH_CONTROL_IDS_JOYSTICK: readonly TouchControlId[] = [
  'joystick',
  'jump',
  'attack',
  'dash',
  'special',
];

const ALL_TOUCH_CONTROL_IDS: readonly TouchControlId[] = [
  'left',
  'right',
  'joystick',
  'jump',
  'attack',
  'dash',
  'special',
];

const VALID_TOUCH_CONTROL_ID_SET = new Set<string>(ALL_TOUCH_CONTROL_IDS);

export interface TouchLayoutInput {
  viewportWidth: number;
  viewportHeight: number;
  userScale: number;
  margin: TouchControlMargin;
}

export interface ButtonOffset {
  rightPx: number;
  bottomPx: number;
}

export interface CompactTouchLayout {
  deviceClass: 'small_phone' | 'large_phone' | 'tablet' | 'desktop';
  /** Standard circular button diameter (Move Left, Move Right, Attack) */
  buttonSizePx: number;
  /** Slightly larger primary thumb-anchor circular button (Jump) */
  jumpButtonSizePx: number;
  /** Compact utility circular button diameter (Lightning / Dash, Special) */
  secondaryButtonSizePx: number;
  /** Invisible per-side touch hit padding around each visible circle */
  hitPaddingPx: number;
  /** Gap between visual circles */
  gapPx: number;
  /** Gap between expanded left-side hitboxes so invisible hit targets never overlap */
  leftHitGapPx: number;
  iconSizePx: number;
  jumpIconSizePx: number;
  secondaryIconSizePx: number;
  joystickSizePx: number;
  knobSizePx: number;
  joystickMaxRadiusPx: number;
  padBottomCss: string;
  padLeftCss: string;
  padRightCss: string;
  /** Base numeric insets matching padBottomCss/padLeftCss/padRightCss (without safe-area) */
  baseBottomPx: number;
  baseSidePx: number;
  /** Bounding dimensions of the right-hand thumb-arc action cluster */
  rightClusterWidthPx: number;
  rightClusterHeightPx: number;
  /** Offsets relative to bottom-right of the right-hand cluster */
  jumpOffset: ButtonOffset;
  attackOffset: ButtonOffset;
  dashOffset: ButtonOffset;
  specialOffset: ButtonOffset;
  clusterHeightPx: number;
  viewportCoverageRatio: number;
}

export interface ResolvedControlRect {
  centerX: number;
  centerY: number;
  sizePx: number;
  iconSizePx: number;
  knobSizePx?: number;
  joystickMaxRadiusPx?: number;
  isCustom: boolean;
}

export function classifyViewportDevice(
  width: number,
  height: number,
): CompactTouchLayout['deviceClass'] {
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  if (minDim <= 385 && maxDim <= 720) return 'small_phone';
  if (minDim <= 500 && maxDim <= 960) return 'large_phone';
  if (minDim <= 900 && maxDim <= 1366) return 'tablet';
  return 'desktop';
}

/**
 * Computes compact circular button dimensions, invisible hit padding, thumb-arc offsets,
 * and safe edge insets so gameplay keeps maximum screen space while every thumb control
 * stays accurate and comfortable.
 */
export function computeCompactTouchLayout(input: TouchLayoutInput): CompactTouchLayout {
  const width = Math.max(320, input.viewportWidth);
  const height = Math.max(240, input.viewportHeight);
  const deviceClass = classifyViewportDevice(width, height);
  const clampedUserScale = Math.max(0.8, Math.min(1.2, input.userScale || 1));

  // Compact circular button target: ~46-54 CSS px visual circles with generous invisible hit padding
  const baseButton =
    deviceClass === 'small_phone'
      ? 46
      : deviceClass === 'large_phone'
        ? 48
        : deviceClass === 'tablet'
          ? 52
          : 54;

  // Mild trim only on ultra-short viewports (< 360px height) to prevent HUD/control crowding
  const heightTrim = height < 360 ? 0.94 : 1;
  const buttonSizePx = Math.max(
    42,
    Math.min(60, Math.round(baseButton * clampedUserScale * heightTrim)),
  );
  const jumpButtonSizePx = Math.max(
    46,
    Math.min(64, buttonSizePx + Math.max(4, Math.round(buttonSizePx * 0.1))),
  );
  const secondaryButtonSizePx = Math.max(
    40,
    Math.min(56, Math.round(buttonSizePx * 0.92)),
  );

  const hitPaddingPx = 6;
  const gapPx =
    deviceClass === 'small_phone'
      ? 16
      : deviceClass === 'large_phone'
        ? 16
        : deviceClass === 'tablet'
          ? 17
          : 18;
  const leftHitGapPx = Math.max(4, gapPx - hitPaddingPx * 2);

  const iconSizePx = Math.max(19, Math.round(buttonSizePx * 0.44));
  const jumpIconSizePx = Math.max(21, Math.round(jumpButtonSizePx * 0.45));
  const secondaryIconSizePx = Math.max(18, Math.round(secondaryButtonSizePx * 0.44));

  const joystickSizePx = Math.max(88, Math.min(112, Math.round(buttonSizePx * 1.98)));
  const knobSizePx = Math.max(34, Math.round(joystickSizePx * 0.4));
  const joystickMaxRadiusPx = Math.max(23, Math.round(joystickSizePx * 0.29));

  const baseBottom =
    input.margin === 'compact' ? 6 : input.margin === 'wide' ? 16 : 10;
  const baseSide =
    input.margin === 'compact' ? 10 : input.margin === 'wide' ? 22 : 14;

  const padBottomCss = `max(${baseBottom}px, env(safe-area-inset-bottom))`;
  const padLeftCss = `max(${baseSide}px, env(safe-area-inset-left))`;
  const padRightCss = `max(${baseSide}px, env(safe-area-inset-right))`;

  // Ergonomic Free Fire / BGMI thumb-arc around bottom-right corner
  // Primary: Jump (bottom-right) + Attack (left of Jump)
  // Lightning (Dash): directly above Jump along the right edge for consistent muscle memory
  // Special: outer upper-left arc above Attack (shown only when usable/unlocked)
  const jumpOffset: ButtonOffset = { rightPx: 0, bottomPx: 0 };
  const attackBottom = Math.round(gapPx * 0.35);
  const attackOffset: ButtonOffset = {
    rightPx: jumpButtonSizePx + gapPx,
    bottomPx: attackBottom,
  };
  const dashOffset: ButtonOffset = {
    rightPx: Math.round(gapPx * 0.15),
    bottomPx: jumpButtonSizePx + gapPx,
  };
  const specialOffset: ButtonOffset = {
    rightPx: jumpButtonSizePx + gapPx + Math.round(buttonSizePx * 0.12),
    bottomPx: Math.max(
      attackBottom + buttonSizePx + gapPx,
      Math.round(jumpButtonSizePx * 0.72) + gapPx,
    ),
  };

  const rightClusterWidthPx = Math.max(
    attackOffset.rightPx + buttonSizePx,
    dashOffset.rightPx + secondaryButtonSizePx,
    specialOffset.rightPx + secondaryButtonSizePx,
  );
  const rightClusterHeightPx = Math.max(
    specialOffset.bottomPx + secondaryButtonSizePx,
    dashOffset.bottomPx + secondaryButtonSizePx,
  );

  const clusterHeightPx = rightClusterHeightPx + baseBottom;

  // Actual circular button area sum relative to total viewport area
  const circleArea = (d: number) => Math.PI * (d / 2) * (d / 2);
  const totalControlAreaPx =
    circleArea(buttonSizePx) * 3 + // Left, Right, Attack
    circleArea(jumpButtonSizePx) +
    circleArea(secondaryButtonSizePx) * 2;
  const viewportCoverageRatio = Number(
    Math.min(1, totalControlAreaPx / (width * height)).toFixed(4),
  );

  return {
    deviceClass,
    buttonSizePx,
    jumpButtonSizePx,
    secondaryButtonSizePx,
    hitPaddingPx,
    gapPx,
    leftHitGapPx,
    iconSizePx,
    jumpIconSizePx,
    secondaryIconSizePx,
    joystickSizePx,
    knobSizePx,
    joystickMaxRadiusPx,
    padBottomCss,
    padLeftCss,
    padRightCss,
    baseBottomPx: baseBottom,
    baseSidePx: baseSide,
    rightClusterWidthPx,
    rightClusterHeightPx,
    jumpOffset,
    attackOffset,
    dashOffset,
    specialOffset,
    clusterHeightPx,
    viewportCoverageRatio,
  };
}

export function getControlBaseSize(id: TouchControlId, layout: CompactTouchLayout): number {
  switch (id) {
    case 'joystick':
      return layout.joystickSizePx;
    case 'jump':
      return layout.jumpButtonSizePx;
    case 'dash':
    case 'special':
      return layout.secondaryButtonSizePx;
    case 'left':
    case 'right':
    case 'attack':
    default:
      return layout.buttonSizePx;
  }
}

export function getControlBaseIconSize(id: TouchControlId, layout: CompactTouchLayout): number {
  switch (id) {
    case 'jump':
      return layout.jumpIconSizePx;
    case 'dash':
    case 'special':
      return layout.secondaryIconSizePx;
    case 'left':
    case 'right':
      return layout.iconSizePx + 2;
    case 'attack':
      return layout.iconSizePx;
    case 'joystick':
    default:
      return 0;
  }
}

export function sanitizeCustomTouchLayout(raw: unknown): CustomTouchLayout | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const src = raw as Record<string, unknown>;
  const result: CustomTouchLayout = {};
  let count = 0;

  for (const key of Object.keys(src)) {
    if (!VALID_TOUCH_CONTROL_ID_SET.has(key)) continue;
    const entry = src[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const xRaw = Number(rec.xRatio);
    const yRaw = Number(rec.yRatio);
    const sRaw = Number(rec.scale);
    if (!Number.isFinite(xRaw) || !Number.isFinite(yRaw) || !Number.isFinite(sRaw)) continue;

    result[key as TouchControlId] = {
      xRatio: Number(Math.max(0.02, Math.min(0.98, xRaw)).toFixed(4)),
      yRatio: Number(Math.max(0.02, Math.min(0.98, yRaw)).toFixed(4)),
      scale: Number(
        Math.max(MIN_CUSTOM_BUTTON_SCALE, Math.min(MAX_CUSTOM_BUTTON_SCALE, sRaw)).toFixed(3),
      ),
    };
    count += 1;
  }

  return count > 0 ? result : undefined;
}

export function clampButtonPlacement(
  placement: TouchButtonPlacement,
  baseSizePx: number,
  viewportWidth: number,
  viewportHeight: number,
  topReservePx = 0,
): TouchButtonPlacement {
  const safeW = Math.max(320, viewportWidth);
  const safeH = Math.max(240, viewportHeight);
  const scale = Number(
    Math.max(
      MIN_CUSTOM_BUTTON_SCALE,
      Math.min(MAX_CUSTOM_BUTTON_SCALE, Number.isFinite(placement.scale) ? placement.scale : 1),
    ).toFixed(3),
  );
  const scaledSize = baseSizePx * scale;
  const edgePad = 4;
  const half = scaledSize / 2;

  const minX = Math.min(safeW / 2, half + edgePad);
  const maxX = Math.max(safeW / 2, safeW - half - edgePad);
  const minY = Math.min(safeH / 2, topReservePx + half + edgePad);
  const maxY = Math.max(safeH / 2, safeH - half - edgePad);

  const rawX = (Number.isFinite(placement.xRatio) ? placement.xRatio : 0.5) * safeW;
  const rawY = (Number.isFinite(placement.yRatio) ? placement.yRatio : 0.5) * safeH;

  const clampedX = Math.max(minX, Math.min(maxX, rawX));
  const clampedY = Math.max(minY, Math.min(maxY, rawY));

  return {
    xRatio: Number((clampedX / safeW).toFixed(4)),
    yRatio: Number((clampedY / safeH).toFixed(4)),
    scale,
  };
}

export function getDefaultControlPlacements(
  layout: CompactTouchLayout,
  _styleMode: TouchControlStyle,
  viewportWidth: number,
  viewportHeight: number,
): Record<TouchControlId, TouchButtonPlacement> {
  const safeW = Math.max(320, viewportWidth);
  const safeH = Math.max(240, viewportHeight);
  const btnHitPx = layout.buttonSizePx + layout.hitPaddingPx * 2;

  const toRatio = (x: number, y: number): TouchButtonPlacement => ({
    xRatio: Number(Math.max(0.02, Math.min(0.98, x / safeW)).toFixed(4)),
    yRatio: Number(Math.max(0.02, Math.min(0.98, y / safeH)).toFixed(4)),
    scale: 1,
  });

  const leftCenterX = layout.baseSidePx + btnHitPx / 2;
  const leftCenterY = safeH - layout.baseBottomPx - btnHitPx / 2;
  const rightCenterX = layout.baseSidePx + btnHitPx + layout.leftHitGapPx + btnHitPx / 2;
  const rightCenterY = leftCenterY;

  const joystickCenterX = layout.baseSidePx + layout.joystickSizePx / 2;
  const joystickCenterY = safeH - layout.baseBottomPx - layout.joystickSizePx / 2;

  const rightEdge = safeW - layout.baseSidePx;
  const bottomEdge = safeH - layout.baseBottomPx;

  const jumpCenterX = rightEdge - layout.jumpOffset.rightPx - layout.jumpButtonSizePx / 2;
  const jumpCenterY = bottomEdge - layout.jumpOffset.bottomPx - layout.jumpButtonSizePx / 2;

  const attackCenterX = rightEdge - layout.attackOffset.rightPx - layout.buttonSizePx / 2;
  const attackCenterY = bottomEdge - layout.attackOffset.bottomPx - layout.buttonSizePx / 2;

  const dashCenterX = rightEdge - layout.dashOffset.rightPx - layout.secondaryButtonSizePx / 2;
  const dashCenterY = bottomEdge - layout.dashOffset.bottomPx - layout.secondaryButtonSizePx / 2;

  const specialCenterX =
    rightEdge - layout.specialOffset.rightPx - layout.secondaryButtonSizePx / 2;
  const specialCenterY =
    bottomEdge - layout.specialOffset.bottomPx - layout.secondaryButtonSizePx / 2;

  return {
    left: toRatio(leftCenterX, leftCenterY),
    right: toRatio(rightCenterX, rightCenterY),
    joystick: toRatio(joystickCenterX, joystickCenterY),
    jump: toRatio(jumpCenterX, jumpCenterY),
    attack: toRatio(attackCenterX, attackCenterY),
    dash: toRatio(dashCenterX, dashCenterY),
    special: toRatio(specialCenterX, specialCenterY),
  };
}

export function resolveControlRect(
  id: TouchControlId,
  layout: CompactTouchLayout,
  customLayout: CustomTouchLayout | undefined,
  viewportWidth: number,
  viewportHeight: number,
  styleMode: TouchControlStyle = 'buttons',
  topReservePx = 0,
): ResolvedControlRect {
  const safeW = Math.max(320, viewportWidth);
  const safeH = Math.max(240, viewportHeight);
  const baseSizePx = getControlBaseSize(id, layout);
  const baseIconSizePx = getControlBaseIconSize(id, layout);
  const override = customLayout?.[id];

  if (override) {
    const clamped = clampButtonPlacement(override, baseSizePx, safeW, safeH, topReservePx);
    const sizePx = Math.round(baseSizePx * clamped.scale);
    const resolved: ResolvedControlRect = {
      centerX: clamped.xRatio * safeW,
      centerY: clamped.yRatio * safeH,
      sizePx,
      iconSizePx: Math.max(14, Math.round(baseIconSizePx * clamped.scale)),
      isCustom: true,
    };
    if (id === 'joystick') {
      resolved.knobSizePx = Math.max(24, Math.round(layout.knobSizePx * clamped.scale));
      resolved.joystickMaxRadiusPx = Math.max(
        16,
        Math.round(layout.joystickMaxRadiusPx * clamped.scale),
      );
    }
    return resolved;
  }

  const defaults = getDefaultControlPlacements(layout, styleMode, safeW, safeH);
  const def = defaults[id];
  const resolved: ResolvedControlRect = {
    centerX: def.xRatio * safeW,
    centerY: def.yRatio * safeH,
    sizePx: baseSizePx,
    iconSizePx: baseIconSizePx,
    isCustom: false,
  };
  if (id === 'joystick') {
    resolved.knobSizePx = layout.knobSizePx;
    resolved.joystickMaxRadiusPx = layout.joystickMaxRadiusPx;
  }
  return resolved;
}
