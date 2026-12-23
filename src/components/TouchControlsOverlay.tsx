import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, Sparkles, Sword, Zap } from 'lucide-react';
import type {
  CustomTouchLayout,
  TouchControlMargin,
  TouchControlStyle,
} from '../game/types';
import { soundEngine } from '../game/audio';
import { computeJoystickDeadzoneRatio, triggerHaptic } from '../services/haptics';
import { computeCompactTouchLayout, resolveControlRect } from '../services/touchLayout';

export interface TouchControlCallbacks {
  onMoveLeft: (active: boolean) => void;
  onMoveRight: (active: boolean) => void;
  onJump: (active: boolean) => void;
  onAttack: (active: boolean) => void;
  onDash: () => void;
  onSpecial: () => void;
}

interface TouchControlsOverlayProps {
  styleMode: TouchControlStyle;
  scale: number;
  opacity: number;
  margin: TouchControlMargin;
  dashCooldown?: number;
  dashEnabled?: boolean;
  specialCooldown?: number;
  specialEnabled?: boolean;
  specialHighlight?: boolean;
  customLayout?: CustomTouchLayout;
  joystickSensitivity?: number;
  hapticsEnabled?: boolean;
  callbacks: TouchControlCallbacks;
}

const CIRCLE_IDLE =
  'relative rounded-full bg-[#090B12]/38 border border-white/18 text-white/95 flex items-center justify-center pointer-events-none';

const JUMP_IDLE =
  'relative rounded-full bg-[#090B12]/42 border border-white/28 text-white flex items-center justify-center pointer-events-none';

const CIRCLE_ACTIVE =
  'relative rounded-full bg-[#7C3AED]/52 border border-[#A78BFA] text-white shadow-[0_0_12px_rgba(124,58,237,0.45)] flex items-center justify-center pointer-events-none';

const SPECIAL_READY =
  'relative rounded-full bg-[#7C3AED]/28 border border-[#38BDF8]/80 text-white flex items-center justify-center pointer-events-none';

const CIRCLE_COOLDOWN =
  'relative rounded-full bg-[#090B12]/28 border border-white/10 text-white/40 flex items-center justify-center pointer-events-none';

function springButtonStyle(pressed: boolean): React.CSSProperties {
  return {
    transform: pressed ? 'scale(0.88)' : 'scale(1)',
    transition: pressed
      ? 'transform 60ms ease-out, background-color 60ms ease-out, border-color 60ms ease-out'
      : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 140ms ease, border-color 140ms ease',
  };
}

const PressRipple: React.FC<{ pulseKey: number; sizePx: number }> = ({ pulseKey, sizePx }) =>
  pulseKey > 0 ? (
    <span
      key={pulseKey}
      aria-hidden="true"
      className="absolute rounded-full border border-[#A78BFA]/70 pointer-events-none animate-ping opacity-0"
      style={{
        width: `${sizePx}px`,
        height: `${sizePx}px`,
        animationDuration: '260ms',
        animationIterationCount: 1,
      }}
    />
  ) : null;

const CooldownRing: React.FC<{ progress: number }> = ({ progress }) => {
  const r = 46;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <svg
      className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke="rgba(167,139,250,0.75)"
        strokeWidth="5"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - clamped)}
        strokeLinecap="round"
      />
    </svg>
  );
};

const HIT_WRAPPER =
  'bg-transparent border-0 p-0 rounded-full flex items-center justify-center touch-none select-none cursor-pointer focus:outline-none';

function capturePointerSafe(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // ignore synthetic pointer events
  }
}

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  styleMode,
  scale,
  opacity,
  margin,
  dashCooldown = 0,
  dashEnabled = true,
  specialCooldown = 0,
  specialEnabled = true,
  specialHighlight = false,
  customLayout,
  joystickSensitivity = 1,
  hapticsEnabled = true,
  callbacks,
}) => {
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joystickActive, setJoystickActive] = useState(false);
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [attackPressed, setAttackPressed] = useState(false);
  const [dashPressed, setDashPressed] = useState(false);
  const [specialPressed, setSpecialPressed] = useState(false);
  const [jumpPulse, setJumpPulse] = useState(0);
  const [attackPulse, setAttackPulse] = useState(0);
  const [dashPulse, setDashPulse] = useState(0);
  const [specialPulse, setSpecialPulse] = useState(0);
  const [dashReadyFlash, setDashReadyFlash] = useState(false);
  const [specialReadyFlash, setSpecialReadyFlash] = useState(false);
  const prevDashCdRef = useRef(dashCooldown > 0.05);
  const prevSpecialCdRef = useRef(specialCooldown > 0.05);

  const callbacksRef = useRef<TouchControlCallbacks>(callbacks);
  callbacksRef.current = callbacks;

  const joystickPointerIdRef = useRef<number | null>(null);
  const joystickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const leftPointerIdRef = useRef<number | null>(null);
  const rightPointerIdRef = useRef<number | null>(null);
  const attackPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const dashPointerIdRef = useRef<number | null>(null);
  const specialPointerIdRef = useRef<number | null>(null);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 844, h: 390 },
  );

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

  const releaseAll = useCallback(() => {
    joystickPointerIdRef.current = null;
    leftPointerIdRef.current = null;
    rightPointerIdRef.current = null;
    attackPointerIdRef.current = null;
    jumpPointerIdRef.current = null;
    dashPointerIdRef.current = null;
    specialPointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    setJoystickActive(false);
    setLeftPressed(false);
    setRightPressed(false);
    setAttackPressed(false);
    setJumpPressed(false);
    setDashPressed(false);
    setSpecialPressed(false);
    callbacksRef.current.onMoveLeft(false);
    callbacksRef.current.onMoveRight(false);
    callbacksRef.current.onAttack(false);
    callbacksRef.current.onJump(false);
  }, []);

  const releaseJoystick = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      joystickPointerIdRef.current !== null &&
      joystickPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (joystickPointerIdRef.current === null && pointerId !== undefined) return;
    joystickPointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    setJoystickActive(false);
    setLeftPressed(false);
    setRightPressed(false);
    callbacksRef.current.onMoveLeft(false);
    callbacksRef.current.onMoveRight(false);
  }, []);

  const releaseLeft = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      leftPointerIdRef.current !== null &&
      leftPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (leftPointerIdRef.current === null && pointerId !== undefined) return;
    leftPointerIdRef.current = null;
    setLeftPressed(false);
    callbacksRef.current.onMoveLeft(false);
  }, []);

  const releaseRight = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      rightPointerIdRef.current !== null &&
      rightPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (rightPointerIdRef.current === null && pointerId !== undefined) return;
    rightPointerIdRef.current = null;
    setRightPressed(false);
    callbacksRef.current.onMoveRight(false);
  }, []);

  const releaseAttack = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      attackPointerIdRef.current !== null &&
      attackPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (attackPointerIdRef.current === null && pointerId !== undefined) return;
    attackPointerIdRef.current = null;
    setAttackPressed(false);
    callbacksRef.current.onAttack(false);
  }, []);

  const releaseJump = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      jumpPointerIdRef.current !== null &&
      jumpPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (jumpPointerIdRef.current === null && pointerId !== undefined) return;
    jumpPointerIdRef.current = null;
    setJumpPressed(false);
    callbacksRef.current.onJump(false);
  }, []);

  const releaseDash = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      dashPointerIdRef.current !== null &&
      dashPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (dashPointerIdRef.current === null && pointerId !== undefined) return;
    dashPointerIdRef.current = null;
    setDashPressed(false);
  }, []);

  const releaseSpecial = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      specialPointerIdRef.current !== null &&
      specialPointerIdRef.current !== pointerId
    ) {
      return;
    }
    if (specialPointerIdRef.current === null && pointerId !== undefined) return;
    specialPointerIdRef.current = null;
    setSpecialPressed(false);
  }, []);

  // Prevent stuck touch inputs across global pointer releases, blur, tab switch, or unmount
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };
    const onGlobalPointerEnd = (e: PointerEvent) => {
      const pid = e.pointerId;
      if (joystickPointerIdRef.current === pid) releaseJoystick(pid);
      if (leftPointerIdRef.current === pid) releaseLeft(pid);
      if (rightPointerIdRef.current === pid) releaseRight(pid);
      if (attackPointerIdRef.current === pid) releaseAttack(pid);
      if (jumpPointerIdRef.current === pid) releaseJump(pid);
      if (dashPointerIdRef.current === pid) releaseDash(pid);
      if (specialPointerIdRef.current === pid) releaseSpecial(pid);
    };
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pagehide', releaseAll);
    window.addEventListener('pointerup', onGlobalPointerEnd, true);
    window.addEventListener('pointercancel', onGlobalPointerEnd, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pagehide', releaseAll);
      window.removeEventListener('pointerup', onGlobalPointerEnd, true);
      window.removeEventListener('pointercancel', onGlobalPointerEnd, true);
      document.removeEventListener('visibilitychange', onVisibility);
      releaseAll();
    };
  }, [
    releaseAll,
    releaseJoystick,
    releaseLeft,
    releaseRight,
    releaseAttack,
    releaseJump,
    releaseDash,
    releaseSpecial,
  ]);

  // Ensure switching between button and joystick modes releases any held directional pointer
  useEffect(() => {
    releaseJoystick();
    releaseLeft();
    releaseRight();
  }, [styleMode, releaseJoystick, releaseLeft, releaseRight]);

  // Brief cyan ready flash when Dash finishes cooldown
  useEffect(() => {
    const onCd = dashCooldown > 0.05;
    if (prevDashCdRef.current && !onCd && dashEnabled) {
      setDashReadyFlash(true);
      const t = window.setTimeout(() => setDashReadyFlash(false), 380);
      prevDashCdRef.current = onCd;
      return () => window.clearTimeout(t);
    }
    prevDashCdRef.current = onCd;
  }, [dashCooldown, dashEnabled]);

  // Brief cyan ready flash when Special finishes cooldown
  useEffect(() => {
    const onCd = specialCooldown > 0.05;
    if (prevSpecialCdRef.current && !onCd && specialEnabled) {
      setSpecialReadyFlash(true);
      const t = window.setTimeout(() => setSpecialReadyFlash(false), 380);
      prevSpecialCdRef.current = onCd;
      return () => window.clearTimeout(t);
    }
    prevSpecialCdRef.current = onCd;
  }, [specialCooldown, specialEnabled]);

  const layout = computeCompactTouchLayout({
    viewportWidth: viewport.w,
    viewportHeight: viewport.h,
    userScale: scale,
    margin,
  });

  const clampedOpacity = Math.max(0.45, Math.min(1, opacity));
  const {
    buttonSizePx: btnPx,
    jumpButtonSizePx: jumpPx,
    secondaryButtonSizePx: secPx,
    hitPaddingPx: hitPad,
    leftHitGapPx,
    iconSizePx,
    jumpIconSizePx,
    secondaryIconSizePx,
    joystickSizePx: joySize,
    knobSizePx: knobSize,
    joystickMaxRadiusPx: maxRadius,
    rightClusterWidthPx,
    rightClusterHeightPx,
    jumpOffset,
    attackOffset,
    dashOffset,
    specialOffset,
  } = layout;

  const btnHitPx = btnPx + hitPad * 2;
  const jumpHitPx = jumpPx + hitPad * 2;
  const secHitPx = secPx + hitPad * 2;

  const hasCustomLeftOrRight = Boolean(customLayout?.left || customLayout?.right);
  const leftRect = resolveControlRect('left', layout, customLayout, viewport.w, viewport.h, styleMode);
  const rightRect = resolveControlRect('right', layout, customLayout, viewport.w, viewport.h, styleMode);
  const joyRect = resolveControlRect('joystick', layout, customLayout, viewport.w, viewport.h, styleMode);
  const jumpRect = resolveControlRect('jump', layout, customLayout, viewport.w, viewport.h, styleMode);
  const attackRect = resolveControlRect('attack', layout, customLayout, viewport.w, viewport.h, styleMode);
  const dashRect = resolveControlRect('dash', layout, customLayout, viewport.w, viewport.h, styleMode);
  const specialRect = resolveControlRect('special', layout, customLayout, viewport.w, viewport.h, styleMode);

  const effectiveJoySize = joyRect.isCustom ? joyRect.sizePx : joySize;
  const effectiveKnobSize = joyRect.isCustom ? (joyRect.knobSizePx ?? knobSize) : knobSize;
  const effectiveMaxRadius = joyRect.isCustom
    ? (joyRect.joystickMaxRadiusPx ?? maxRadius)
    : maxRadius;

  const leftHitPx = leftRect.isCustom ? leftRect.sizePx + hitPad * 2 : btnHitPx;
  const rightHitPx = rightRect.isCustom ? rightRect.sizePx + hitPad * 2 : btnHitPx;
  const effectiveJumpHitPx = jumpRect.isCustom ? jumpRect.sizePx + hitPad * 2 : jumpHitPx;
  const effectiveAttackHitPx = attackRect.isCustom ? attackRect.sizePx + hitPad * 2 : btnHitPx;
  const effectiveDashHitPx = dashRect.isCustom ? dashRect.sizePx + hitPad * 2 : secHitPx;
  const effectiveSpecialHitPx = specialRect.isCustom ? specialRect.sizePx + hitPad * 2 : secHitPx;

  const updateJoystickFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      const dx = clientX - joystickCenterRef.current.x;
      const dy = clientY - joystickCenterRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(effectiveMaxRadius, dist);
      const angle = Math.atan2(dy, dx);
      const nx = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
      const ny = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;
      setKnobOffset({ x: nx, y: ny });

      const deadzoneRatio = computeJoystickDeadzoneRatio(joystickSensitivity);
      const deadzone = effectiveMaxRadius * deadzoneRatio;
      const movingLeft = nx < -deadzone;
      const movingRight = nx > deadzone;
      setLeftPressed((prev) => {
        if (prev !== movingLeft && movingLeft) triggerHaptic(hapticsEnabled, 'tap');
        return movingLeft;
      });
      setRightPressed((prev) => {
        if (prev !== movingRight && movingRight) triggerHaptic(hapticsEnabled, 'tap');
        return movingRight;
      });
      callbacksRef.current.onMoveLeft(movingLeft);
      callbacksRef.current.onMoveRight(movingRight);
    },
    [effectiveMaxRadius, joystickSensitivity, hapticsEnabled],
  );

  // Seamless Left <-> Right thumb slide without lifting
  const handleDirectionSlide = useCallback(
    (pointerId: number, clientX: number) => {
      const isLeftOwner = leftPointerIdRef.current === pointerId;
      const isRightOwner = rightPointerIdRef.current === pointerId;
      if (!isLeftOwner && !isRightOwner) return;
      const midX = (leftRect.centerX + rightRect.centerX) / 2;
      if (Math.abs(leftRect.centerX - rightRect.centerX) < 1) return;
      const targetDir = clientX <= midX ? 'left' : 'right';
      if (targetDir === 'left' && isRightOwner) {
        rightPointerIdRef.current = null;
        leftPointerIdRef.current = pointerId;
        setRightPressed(false);
        setLeftPressed(true);
        triggerHaptic(hapticsEnabled, 'tap');
        callbacksRef.current.onMoveRight(false);
        callbacksRef.current.onMoveLeft(true);
      } else if (targetDir === 'right' && isLeftOwner) {
        leftPointerIdRef.current = null;
        rightPointerIdRef.current = pointerId;
        setLeftPressed(false);
        setRightPressed(true);
        triggerHaptic(hapticsEnabled, 'tap');
        callbacksRef.current.onMoveLeft(false);
        callbacksRef.current.onMoveRight(true);
      }
    },
    [leftRect.centerX, rightRect.centerX, hapticsEnabled],
  );

  const dashOnCooldown = dashCooldown > 0.05;
  const specialOnCooldown = specialCooldown > 0.05;

  return (
    <div
      data-testid="mobile-touch-controls"
      data-device-class={layout.deviceClass}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pointer-events-none gameplay-surface"
      style={{
        paddingBottom: layout.padBottomCss,
        paddingLeft: layout.padLeftCss,
        paddingRight: layout.padRightCss,
        opacity: clampedOpacity,
        WebkitTouchCallout: 'none',
      }}
    >
      {/* BOTTOM-LEFT: Compact Circular Movement Controls or Virtual Joystick */}
      <div
        className="pointer-events-auto flex items-center touch-none select-none"
        style={{ gap: styleMode === 'joystick' ? 0 : `${leftHitGapPx}px` }}
        role="group"
        aria-label="Movement Controls"
      >
        {styleMode === 'joystick' ? (
          <div
            data-testid="touch-joystick"
            data-custom-pos={joyRect.isCustom ? 'true' : 'false'}
            data-visual-size={effectiveJoySize}
            role="group"
            aria-label="Movement Joystick"
            onPointerDown={(e) => {
              e.preventDefault();
              soundEngine.unlock();
              capturePointerSafe(e.currentTarget, e.pointerId);
              joystickPointerIdRef.current = e.pointerId;
              setJoystickActive(true);
              const rect = e.currentTarget.getBoundingClientRect();
              joystickCenterRef.current = {
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              };
              updateJoystickFromPoint(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joystickPointerIdRef.current !== e.pointerId) return;
              e.preventDefault();
              updateJoystickFromPoint(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => releaseJoystick(e.pointerId)}
            onPointerCancel={(e) => releaseJoystick(e.pointerId)}
            onLostPointerCapture={() => releaseJoystick()}
            className={`${joyRect.isCustom ? 'fixed z-20 pointer-events-auto' : 'relative'} rounded-full bg-[#090B12]/44 border shadow-[0_2px_12px_rgba(0,0,0,0.48)] flex items-center justify-center touch-none transition-colors duration-75 ${
              joystickActive ? 'border-[#A78BFA]/75' : 'border-white/22'
            }`}
            style={{
              width: `${effectiveJoySize}px`,
              height: `${effectiveJoySize}px`,
              ...(joyRect.isCustom
                ? {
                    left: `${joyRect.centerX - effectiveJoySize / 2}px`,
                    top: `${joyRect.centerY - effectiveJoySize / 2}px`,
                  }
                : {}),
            }}
          >
            <div
              className="absolute rounded-full border border-white/10 pointer-events-none"
              style={{ inset: `${Math.max(4, Math.round(effectiveJoySize * 0.09))}px` }}
            />
            <div
              className={`rounded-full border shadow-[0_2px_8px_rgba(0,0,0,0.45)] pointer-events-none transition-transform duration-75 ${
                joystickActive
                  ? 'bg-[#7C3AED]/55 border-[#A78BFA]'
                  : 'bg-white/20 border-white/60'
              }`}
              style={{
                width: `${effectiveKnobSize}px`,
                height: `${effectiveKnobSize}px`,
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>
        ) : (
          <>
            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-move-left"
              data-pressed={leftPressed ? 'true' : 'false'}
              data-custom-pos={leftRect.isCustom ? 'true' : 'false'}
              data-visual-size={leftRect.isCustom ? leftRect.sizePx : btnPx}
              aria-label="Move Left"
              onPointerDown={(e) => {
                e.preventDefault();
                soundEngine.unlock();
                capturePointerSafe(e.currentTarget, e.pointerId);
                leftPointerIdRef.current = e.pointerId;
                if (rightPointerIdRef.current === e.pointerId) {
                  releaseRight(e.pointerId);
                }
                setLeftPressed(true);
                triggerHaptic(hapticsEnabled, 'tap');
                callbacksRef.current.onMoveLeft(true);
              }}
              onPointerMove={(e) => handleDirectionSlide(e.pointerId, e.clientX)}
              onPointerUp={(e) => releaseLeft(e.pointerId)}
              onPointerCancel={(e) => releaseLeft(e.pointerId)}
              onLostPointerCapture={() => releaseLeft()}
              className={`${hasCustomLeftOrRight ? 'fixed z-20 pointer-events-auto ' : ''}${HIT_WRAPPER}`}
              style={{
                width: `${leftHitPx}px`,
                height: `${leftHitPx}px`,
                WebkitTapHighlightColor: 'transparent',
                ...(hasCustomLeftOrRight
                  ? {
                      left: `${leftRect.centerX - leftHitPx / 2}px`,
                      top: `${leftRect.centerY - leftHitPx / 2}px`,
                    }
                  : {}),
              }}
            >
              <span
                className={leftPressed ? CIRCLE_ACTIVE : CIRCLE_IDLE}
                style={{
                  width: `${leftRect.isCustom ? leftRect.sizePx : btnPx}px`,
                  height: `${leftRect.isCustom ? leftRect.sizePx : btnPx}px`,
                  ...springButtonStyle(leftPressed),
                }}
              >
                <ChevronLeft
                  strokeWidth={2.4}
                  className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                  style={{
                    width: `${leftRect.isCustom ? leftRect.iconSizePx : iconSizePx + 2}px`,
                    height: `${leftRect.isCustom ? leftRect.iconSizePx : iconSizePx + 2}px`,
                  }}
                />
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-move-right"
              data-pressed={rightPressed ? 'true' : 'false'}
              data-custom-pos={rightRect.isCustom ? 'true' : 'false'}
              data-visual-size={rightRect.isCustom ? rightRect.sizePx : btnPx}
              aria-label="Move Right"
              onPointerDown={(e) => {
                e.preventDefault();
                soundEngine.unlock();
                capturePointerSafe(e.currentTarget, e.pointerId);
                rightPointerIdRef.current = e.pointerId;
                if (leftPointerIdRef.current === e.pointerId) {
                  releaseLeft(e.pointerId);
                }
                setRightPressed(true);
                triggerHaptic(hapticsEnabled, 'tap');
                callbacksRef.current.onMoveRight(true);
              }}
              onPointerMove={(e) => handleDirectionSlide(e.pointerId, e.clientX)}
              onPointerUp={(e) => releaseRight(e.pointerId)}
              onPointerCancel={(e) => releaseRight(e.pointerId)}
              onLostPointerCapture={() => releaseRight()}
              className={`${hasCustomLeftOrRight ? 'fixed z-20 pointer-events-auto ' : ''}${HIT_WRAPPER}`}
              style={{
                width: `${rightHitPx}px`,
                height: `${rightHitPx}px`,
                WebkitTapHighlightColor: 'transparent',
                ...(hasCustomLeftOrRight
                  ? {
                      left: `${rightRect.centerX - rightHitPx / 2}px`,
                      top: `${rightRect.centerY - rightHitPx / 2}px`,
                    }
                  : {}),
              }}
            >
              <span
                className={rightPressed ? CIRCLE_ACTIVE : CIRCLE_IDLE}
                style={{
                  width: `${rightRect.isCustom ? rightRect.sizePx : btnPx}px`,
                  height: `${rightRect.isCustom ? rightRect.sizePx : btnPx}px`,
                  ...springButtonStyle(rightPressed),
                }}
              >
                <ChevronRight
                  strokeWidth={2.4}
                  className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                  style={{
                    width: `${rightRect.isCustom ? rightRect.iconSizePx : iconSizePx + 2}px`,
                    height: `${rightRect.isCustom ? rightRect.iconSizePx : iconSizePx + 2}px`,
                  }}
                />
              </span>
            </button>
          </>
        )}
      </div>

      {/* BOTTOM-RIGHT: Ergonomic Thumb-Arc Action Cluster */}
      <div
        className="relative pointer-events-none touch-none select-none shrink-0"
        style={{
          width: `${rightClusterWidthPx}px`,
          height: `${rightClusterHeightPx}px`,
        }}
        role="group"
        aria-label="Action Controls"
      >
        {/* Primary Bottom-Right Anchor: Jump */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="touch-jump"
          data-pressed={jumpPressed ? 'true' : 'false'}
          data-custom-pos={jumpRect.isCustom ? 'true' : 'false'}
          data-visual-size={jumpRect.isCustom ? jumpRect.sizePx : jumpPx}
          aria-label="Jump"
          onPointerDown={(e) => {
            e.preventDefault();
            soundEngine.unlock();
            capturePointerSafe(e.currentTarget, e.pointerId);
            jumpPointerIdRef.current = e.pointerId;
            setJumpPressed(true);
            setJumpPulse((k) => k + 1);
            triggerHaptic(hapticsEnabled, 'action');
            callbacksRef.current.onJump(true);
          }}
          onPointerUp={(e) => releaseJump(e.pointerId)}
          onPointerCancel={(e) => releaseJump(e.pointerId)}
          onLostPointerCapture={() => releaseJump()}
          className={`pointer-events-auto ${jumpRect.isCustom ? 'fixed z-20' : 'absolute'} ${HIT_WRAPPER}`}
          style={{
            width: `${effectiveJumpHitPx}px`,
            height: `${effectiveJumpHitPx}px`,
            WebkitTapHighlightColor: 'transparent',
            ...(jumpRect.isCustom
              ? {
                  left: `${jumpRect.centerX - effectiveJumpHitPx / 2}px`,
                  top: `${jumpRect.centerY - effectiveJumpHitPx / 2}px`,
                }
              : {
                  right: `${jumpOffset.rightPx - hitPad}px`,
                  bottom: `${jumpOffset.bottomPx - hitPad}px`,
                }),
          }}
        >
          <PressRipple
            pulseKey={jumpPulse}
            sizePx={jumpRect.isCustom ? jumpRect.sizePx : jumpPx}
          />
          <span
            className={jumpPressed ? CIRCLE_ACTIVE : JUMP_IDLE}
            style={{
              width: `${jumpRect.isCustom ? jumpRect.sizePx : jumpPx}px`,
              height: `${jumpRect.isCustom ? jumpRect.sizePx : jumpPx}px`,
              ...springButtonStyle(jumpPressed),
            }}
          >
            <ArrowUp
              strokeWidth={2.5}
              className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
              style={{
                width: `${jumpRect.isCustom ? jumpRect.iconSizePx : jumpIconSizePx}px`,
                height: `${jumpRect.isCustom ? jumpRect.iconSizePx : jumpIconSizePx}px`,
              }}
            />
          </span>
        </button>

        {/* Left of Jump: Attack */}
        <button
          type="button"
          tabIndex={-1}
          data-testid="touch-attack"
          data-pressed={attackPressed ? 'true' : 'false'}
          data-custom-pos={attackRect.isCustom ? 'true' : 'false'}
          data-visual-size={attackRect.isCustom ? attackRect.sizePx : btnPx}
          aria-label="Attack"
          onPointerDown={(e) => {
            e.preventDefault();
            soundEngine.unlock();
            capturePointerSafe(e.currentTarget, e.pointerId);
            attackPointerIdRef.current = e.pointerId;
            setAttackPressed(true);
            setAttackPulse((k) => k + 1);
            triggerHaptic(hapticsEnabled, 'action');
            callbacksRef.current.onAttack(true);
          }}
          onPointerUp={(e) => releaseAttack(e.pointerId)}
          onPointerCancel={(e) => releaseAttack(e.pointerId)}
          onLostPointerCapture={() => releaseAttack()}
          className={`pointer-events-auto ${attackRect.isCustom ? 'fixed z-20' : 'absolute'} ${HIT_WRAPPER}`}
          style={{
            width: `${effectiveAttackHitPx}px`,
            height: `${effectiveAttackHitPx}px`,
            WebkitTapHighlightColor: 'transparent',
            ...(attackRect.isCustom
              ? {
                  left: `${attackRect.centerX - effectiveAttackHitPx / 2}px`,
                  top: `${attackRect.centerY - effectiveAttackHitPx / 2}px`,
                }
              : {
                  right: `${attackOffset.rightPx - hitPad}px`,
                  bottom: `${attackOffset.bottomPx - hitPad}px`,
                }),
          }}
        >
          <PressRipple
            pulseKey={attackPulse}
            sizePx={attackRect.isCustom ? attackRect.sizePx : btnPx}
          />
          <span
            className={attackPressed ? CIRCLE_ACTIVE : CIRCLE_IDLE}
            style={{
              width: `${attackRect.isCustom ? attackRect.sizePx : btnPx}px`,
              height: `${attackRect.isCustom ? attackRect.sizePx : btnPx}px`,
              ...springButtonStyle(attackPressed),
            }}
          >
            <Sword
              strokeWidth={2.2}
              className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
              style={{
                width: `${attackRect.isCustom ? attackRect.iconSizePx : iconSizePx}px`,
                height: `${attackRect.isCustom ? attackRect.iconSizePx : iconSizePx}px`,
              }}
            />
          </span>
        </button>

        {/* Upper-Right Arc: Lightning Ability / Shadow Dash (rendered only when unlocked/usable) */}
        {dashEnabled && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-dash"
            data-pressed={dashPressed ? 'true' : 'false'}
            data-custom-pos={dashRect.isCustom ? 'true' : 'false'}
            data-visual-size={dashRect.isCustom ? dashRect.sizePx : secPx}
            aria-label="Lightning Ability"
            disabled={dashOnCooldown}
            onPointerDown={(e) => {
              e.preventDefault();
              soundEngine.unlock();
              if (dashOnCooldown) return;
              capturePointerSafe(e.currentTarget, e.pointerId);
              dashPointerIdRef.current = e.pointerId;
              setDashPressed(true);
              setDashPulse((k) => k + 1);
              triggerHaptic(hapticsEnabled, 'action');
              callbacksRef.current.onDash();
            }}
            onPointerUp={(e) => releaseDash(e.pointerId)}
            onPointerCancel={(e) => releaseDash(e.pointerId)}
            onLostPointerCapture={() => releaseDash()}
            className={`pointer-events-auto ${dashRect.isCustom ? 'fixed z-20' : 'absolute'} ${HIT_WRAPPER} disabled:cursor-default`}
            style={{
              width: `${effectiveDashHitPx}px`,
              height: `${effectiveDashHitPx}px`,
              WebkitTapHighlightColor: 'transparent',
              ...(dashRect.isCustom
                ? {
                    left: `${dashRect.centerX - effectiveDashHitPx / 2}px`,
                    top: `${dashRect.centerY - effectiveDashHitPx / 2}px`,
                  }
                : {
                    right: `${dashOffset.rightPx - hitPad}px`,
                    bottom: `${dashOffset.bottomPx - hitPad}px`,
                  }),
            }}
          >
            <PressRipple
              pulseKey={dashPulse}
              sizePx={dashRect.isCustom ? dashRect.sizePx : secPx}
            />
            {dashReadyFlash && (
              <span
                aria-hidden="true"
                className="absolute rounded-full border-2 border-[#38BDF8] pointer-events-none animate-ping opacity-0"
                style={{
                  width: `${dashRect.isCustom ? dashRect.sizePx : secPx}px`,
                  height: `${dashRect.isCustom ? dashRect.sizePx : secPx}px`,
                  animationDuration: '360ms',
                  animationIterationCount: 1,
                }}
              />
            )}
            <span
              className={
                dashOnCooldown
                  ? CIRCLE_COOLDOWN
                  : dashPressed
                    ? CIRCLE_ACTIVE
                    : dashReadyFlash
                      ? SPECIAL_READY
                      : CIRCLE_IDLE
              }
              style={{
                width: `${dashRect.isCustom ? dashRect.sizePx : secPx}px`,
                height: `${dashRect.isCustom ? dashRect.sizePx : secPx}px`,
                ...springButtonStyle(dashPressed),
              }}
            >
              {dashOnCooldown && (
                <CooldownRing progress={1 - Math.min(1, dashCooldown / 1.55)} />
              )}
              <Zap
                strokeWidth={2.2}
                style={{
                  width: `${dashRect.isCustom ? dashRect.iconSizePx : secondaryIconSizePx}px`,
                  height: `${dashRect.isCustom ? dashRect.iconSizePx : secondaryIconSizePx}px`,
                }}
              />
            </span>
          </button>
        )}

        {/* Upper-Left Arc: Special Ability / Shadow Form (rendered only when unlocked/usable) */}
        {specialEnabled && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-special"
            data-pressed={specialPressed ? 'true' : 'false'}
            data-highlighted={specialHighlight ? 'true' : 'false'}
            data-custom-pos={specialRect.isCustom ? 'true' : 'false'}
            data-visual-size={specialRect.isCustom ? specialRect.sizePx : secPx}
            aria-label="Special Ability"
            disabled={specialOnCooldown}
            onPointerDown={(e) => {
              e.preventDefault();
              soundEngine.unlock();
              if (specialOnCooldown) return;
              capturePointerSafe(e.currentTarget, e.pointerId);
              specialPointerIdRef.current = e.pointerId;
              setSpecialPressed(true);
              setSpecialPulse((k) => k + 1);
              triggerHaptic(hapticsEnabled, 'action');
              callbacksRef.current.onSpecial();
            }}
            onPointerUp={(e) => releaseSpecial(e.pointerId)}
            onPointerCancel={(e) => releaseSpecial(e.pointerId)}
            onLostPointerCapture={() => releaseSpecial()}
            className={`pointer-events-auto ${specialRect.isCustom ? 'fixed z-20' : 'absolute'} ${HIT_WRAPPER} disabled:cursor-default`}
            style={{
              width: `${effectiveSpecialHitPx}px`,
              height: `${effectiveSpecialHitPx}px`,
              WebkitTapHighlightColor: 'transparent',
              ...(specialRect.isCustom
                ? {
                    left: `${specialRect.centerX - effectiveSpecialHitPx / 2}px`,
                    top: `${specialRect.centerY - effectiveSpecialHitPx / 2}px`,
                  }
                : {
                    right: `${specialOffset.rightPx - hitPad}px`,
                    bottom: `${specialOffset.bottomPx - hitPad}px`,
                  }),
            }}
          >
            <PressRipple
              pulseKey={specialPulse}
              sizePx={specialRect.isCustom ? specialRect.sizePx : secPx}
            />
            {specialReadyFlash && (
              <span
                aria-hidden="true"
                className="absolute rounded-full border-2 border-[#38BDF8] pointer-events-none animate-ping opacity-0"
                style={{
                  width: `${specialRect.isCustom ? specialRect.sizePx : secPx}px`,
                  height: `${specialRect.isCustom ? specialRect.sizePx : secPx}px`,
                  animationDuration: '360ms',
                  animationIterationCount: 1,
                }}
              />
            )}
            <span
              className={
                specialOnCooldown
                  ? CIRCLE_COOLDOWN
                  : specialPressed
                    ? CIRCLE_ACTIVE
                    : specialHighlight || specialReadyFlash
                      ? SPECIAL_READY
                      : CIRCLE_IDLE
              }
              style={{
                width: `${specialRect.isCustom ? specialRect.sizePx : secPx}px`,
                height: `${specialRect.isCustom ? specialRect.sizePx : secPx}px`,
                ...springButtonStyle(specialPressed),
              }}
            >
              {specialOnCooldown && (
                <CooldownRing progress={1 - Math.min(1, specialCooldown / 10)} />
              )}
              <Sparkles
                strokeWidth={2.2}
                style={{
                  width: `${specialRect.isCustom ? specialRect.iconSizePx : secondaryIconSizePx}px`,
                  height: `${specialRect.isCustom ? specialRect.iconSizePx : secondaryIconSizePx}px`,
                }}
              />
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
