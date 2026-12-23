import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { queueTrollJump } from '../../game/troll/engine';
import type { TrollInputState, TrollTouchButtonId } from '../../game/troll/types';
import type { TrollStageLayout } from '../../services/trollTouchLayout';
import { triggerHaptic } from '../../services/haptics';

interface TrollTouchControlsProps {
  inputRef: React.MutableRefObject<TrollInputState>;
  stageLayout: TrollStageLayout;
  idleOpacity: number; // ~0.35 default
  hapticsEnabled?: boolean;
  onUserInteract?: () => void;
}

/**
 * Round, semi-transparent, ink-bordered Troll Mode touch controls.
 * Uses invisible padded hit targets, true multi-touch (run + jump together),
 * and seamless Left↔Right thumb sliding without lifting.
 */
export const TrollTouchControls: React.FC<TrollTouchControlsProps> = ({
  inputRef,
  stageLayout,
  idleOpacity,
  hapticsEnabled = true,
  onUserInteract,
}) => {
  const [active, setActive] = useState<{ left: boolean; right: boolean; jump: boolean }>({
    left: false,
    right: false,
    jump: false,
  });

  const leftPointersRef = useRef<Map<number, 'left' | 'right'>>(new Map());
  const jumpPointersRef = useRef<Set<number>>(new Set());
  const buttonsRef = useRef(stageLayout.buttons);
  buttonsRef.current = stageLayout.buttons;

  const syncInputState = useCallback(() => {
    let hasLeft = false;
    let hasRight = false;
    for (const dir of leftPointersRef.current.values()) {
      if (dir === 'left') hasLeft = true;
      if (dir === 'right') hasRight = true;
    }
    const hasJump = jumpPointersRef.current.size > 0;

    inputRef.current.left = hasLeft;
    inputRef.current.right = hasRight;
    inputRef.current.jump = hasJump;

    setActive((prev) =>
      prev.left === hasLeft && prev.right === hasRight && prev.jump === hasJump
        ? prev
        : { left: hasLeft, right: hasRight, jump: hasJump },
    );
  }, [inputRef]);

  const releaseAll = useCallback(() => {
    leftPointersRef.current.clear();
    jumpPointersRef.current.clear();
    inputRef.current.left = false;
    inputRef.current.right = false;
    inputRef.current.jump = false;
    setActive({ left: false, right: false, jump: false });
  }, [inputRef]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) releaseAll();
    };
    const onGlobalEnd = (e: PointerEvent) => {
      let changed = false;
      if (leftPointersRef.current.delete(e.pointerId)) changed = true;
      if (jumpPointersRef.current.delete(e.pointerId)) changed = true;
      if (changed) syncInputState();
    };
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pagehide', releaseAll);
    window.addEventListener('pointerup', onGlobalEnd, true);
    window.addEventListener('pointercancel', onGlobalEnd, true);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pagehide', releaseAll);
      window.removeEventListener('pointerup', onGlobalEnd, true);
      window.removeEventListener('pointercancel', onGlobalEnd, true);
      document.removeEventListener('visibilitychange', onVis);
      releaseAll();
    };
  }, [releaseAll, syncInputState]);

  const hitTestDir = (clientX: number, fallback: 'left' | 'right'): 'left' | 'right' => {
    const lb = buttonsRef.current.left;
    const rb = buttonsRef.current.right;
    const midX = (lb.centerX + rb.centerX) / 2;
    if (Math.abs(lb.centerX - rb.centerX) < 1) return fallback;
    return clientX <= midX ? 'left' : 'right';
  };

  const handleDirDown = (dir: 'left' | 'right') => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onUserInteract?.();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    leftPointersRef.current.set(e.pointerId, dir);
    triggerHaptic(hapticsEnabled, 'tap');
    syncInputState();
  };

  const handleDirMove = (dir: 'left' | 'right') => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!leftPointersRef.current.has(e.pointerId)) return;
    const nextDir = hitTestDir(e.clientX, dir);
    if (leftPointersRef.current.get(e.pointerId) !== nextDir) {
      leftPointersRef.current.set(e.pointerId, nextDir);
      triggerHaptic(hapticsEnabled, 'tap');
      syncInputState();
    }
  };

  const handleDirUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (leftPointersRef.current.delete(e.pointerId)) {
      syncInputState();
    }
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onUserInteract?.();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    const wasDown = jumpPointersRef.current.size > 0;
    jumpPointersRef.current.add(e.pointerId);
    if (!wasDown) {
      queueTrollJump(inputRef.current);
      triggerHaptic(hapticsEnabled, 'action');
    }
    syncInputState();
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (jumpPointersRef.current.delete(e.pointerId)) {
      syncInputState();
    }
  };

  const safeIdle = Math.max(0.15, Math.min(0.85, idleOpacity));
  const pressedOpacity = Math.min(0.95, Math.max(0.7, safeIdle + 0.35));

  const renderCircleButton = (id: TrollTouchButtonId) => {
    const spec = stageLayout.buttons[id];
    const isJump = id === 'jump';
    const isPressed = active[id];
    const iconPx = Math.max(22, Math.round(spec.sizePx * 0.44));

    return (
      <button
        key={id}
        type="button"
        tabIndex={-1}
        data-testid={`troll-touch-${id}`}
        data-pressed={isPressed ? 'true' : 'false'}
        data-visual-size={spec.sizePx}
        aria-label={id === 'left' ? 'Move Left' : id === 'right' ? 'Move Right' : 'Jump'}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={isJump ? handleJumpDown : handleDirDown(id)}
        onPointerMove={isJump ? undefined : handleDirMove(id)}
        onPointerUp={isJump ? handleJumpUp : handleDirUp}
        onPointerCancel={isJump ? handleJumpUp : handleDirUp}
        onLostPointerCapture={isJump ? handleJumpUp : handleDirUp}
        className="fixed z-30 pointer-events-auto rounded-full bg-transparent border-0 p-0 flex items-center justify-center touch-none select-none cursor-pointer focus:outline-none"
        style={{
          left: `${spec.centerX - spec.hitSizePx / 2}px`,
          top: `${spec.centerY - spec.hitSizePx / 2}px`,
          width: `${spec.hitSizePx}px`,
          height: `${spec.hitSizePx}px`,
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        <span
          className={`rounded-full flex items-center justify-center pointer-events-none ${
            isJump
              ? 'bg-[#2bb673] border-[2px] border-[#0b1220] text-[#ffffff]'
              : 'bg-[#edf3f8] border-[2px] border-[#0b1220] text-[#0b1220]'
          }`}
          style={{
            width: `${spec.sizePx}px`,
            height: `${spec.sizePx}px`,
            opacity: isPressed ? pressedOpacity : safeIdle,
            transform: isPressed ? 'scale(0.88)' : 'scale(1)',
            transition: isPressed
              ? 'transform 60ms ease-out, opacity 60ms ease-out'
              : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease',
            boxShadow: isPressed ? '0 0 0 2px rgba(246,192,0,0.68)' : '0 2px 8px rgba(0,0,0,0.34)',
          }}
        >
          {id === 'left' && <ChevronLeft strokeWidth={2.6} style={{ width: iconPx, height: iconPx }} />}
          {id === 'right' && <ChevronRight strokeWidth={2.6} style={{ width: iconPx, height: iconPx }} />}
          {id === 'jump' && <ArrowUp strokeWidth={2.8} style={{ width: iconPx, height: iconPx }} />}
        </span>
      </button>
    );
  };

  return (
    <div
      data-testid="troll-touch-controls"
      data-placement-mode={stageLayout.mode}
      className="fixed inset-0 z-30 pointer-events-none select-none touch-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {renderCircleButton('left')}
      {renderCircleButton('right')}
      {renderCircleButton('jump')}
    </div>
  );
};
