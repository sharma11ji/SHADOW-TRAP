import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, RotateCcw, Skull, Volume2, VolumeX } from 'lucide-react';
import type { SaveData } from '../../game/types';
import { trollAudio, vibrateLight } from '../../game/troll/audio';
import {
  advanceTrollAccumulator,
  createTrollInput,
  createTrollState,
  queueTrollJump,
  resetTrollLevelInPlace,
  stepTrollState,
} from '../../game/troll/engine';
import { TROLL_HEIGHT, TROLL_LEVELS, TROLL_WIDTH } from '../../game/troll/levels';
import { createDefaultTrollTouchSettings } from '../../game/troll/progression';
import { TrollRenderer } from '../../game/troll/renderer';
import type { TrollInputState, TrollRuntimeState } from '../../game/troll/types';
import { computeTrollStageLayout, TROLL_HEADER_HEIGHT_PX } from '../../services/trollTouchLayout';
import { TrollTouchControls } from './TrollTouchControls';

interface TrollGameViewProps {
  levelIndex: number; // 0-based
  runNonce: number; // bumped to force a fresh attempt (Restart / Replay / Next)
  paused: boolean;
  hideControls?: boolean;
  save: SaveData;
  onToggleMute: () => void;
  onPause: () => void;
  onBackToMenu: () => void;
  onDeath: () => void;
  onWin: (result: { elapsedSec: number; levelDeaths: number }) => void;
}

interface HudState {
  levelDeaths: number;
  totalDeaths: number;
  elapsedWholeSec: number;
}

interface ToastState {
  text: string;
  tone: 'death' | 'shy';
  id: number;
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    navigator.maxTouchPoints > 0 ||
    'ontouchstart' in window ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

export const TrollGameView: React.FC<TrollGameViewProps> = ({
  levelIndex,
  runNonce,
  paused,
  hideControls = false,
  save,
  onToggleMute,
  onPause,
  onBackToMenu,
  onDeath,
  onWin,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<TrollRuntimeState>(createTrollState(levelIndex));
  const inputRef = useRef<TrollInputState>(createTrollInput());
  const rendererRef = useRef<TrollRenderer | null>(null);
  const accRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const animTimeRef = useRef<number>(0);
  const toastIdRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const pausedRef = useRef<boolean>(paused);
  const reducedMotionRef = useRef<boolean>(save.reducedShake || getPrefersReducedMotion());
  const soundEnabledRef = useRef<boolean>(save.soundEnabled);
  const hapticsEnabledRef = useRef<boolean>(save.hapticsEnabled !== false);
  const totalDeathsRef = useRef<number>(save.trollMode?.totalDeaths ?? 0);
  const onDeathRef = useRef(onDeath);
  const onWinRef = useRef(onWin);
  const onPauseRef = useRef(onPause);
  const onToggleMuteRef = useRef(onToggleMute);
  const hudSnapshotRef = useRef<HudState>({
    levelDeaths: 0,
    totalDeaths: save.trollMode?.totalDeaths ?? 0,
    elapsedWholeSec: 0,
  });

  const [hud, setHud] = useState<HudState>(() => ({
    levelDeaths: 0,
    totalDeaths: save.trollMode?.totalDeaths ?? 0,
    elapsedWholeSec: 0,
  }));
  const [toast, setToast] = useState<ToastState | null>(null);
  const [narrowHintVisible, setNarrowHintVisible] = useState<boolean>(true);
  const [hintNonce, setHintNonce] = useState<number>(0);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 800,
    h: typeof window !== 'undefined' ? window.innerHeight : 360,
  }));
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchDevice());

  const levelDef = TROLL_LEVELS[Math.max(0, Math.min(TROLL_LEVELS.length - 1, levelIndex))];
  const touchSettings = save.trollMode?.touchSettings ?? createDefaultTrollTouchSettings();
  const shouldShowControls =
    save.touchControlsMode === 'on' || (save.touchControlsMode === 'auto' && isTouchDevice);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setIsTouchDevice(detectTouchDevice());
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const stageLayout = useMemo(
    () =>
      computeTrollStageLayout({
        viewportWidth: viewport.w,
        viewportHeight: viewport.h,
        showControls: shouldShowControls,
        headerHeightPx: TROLL_HEADER_HEIGHT_PX,
        touchSettings,
      }),
    [viewport.w, viewport.h, shouldShowControls, touchSettings],
  );

  // Narrow screen hint auto-fades after 3 seconds at level start
  useEffect(() => {
    setNarrowHintVisible(true);
    const t = window.setTimeout(() => {
      setNarrowHintVisible(false);
    }, 3000);
    return () => window.clearTimeout(t);
  }, [levelIndex, runNonce, hintNonce]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    reducedMotionRef.current = save.reducedShake || getPrefersReducedMotion();
  }, [save.reducedShake]);

  useEffect(() => {
    soundEnabledRef.current = save.soundEnabled;
    trollAudio.configure(save.soundEnabled, save.sfxVolume);
  }, [save.soundEnabled, save.sfxVolume]);

  useEffect(() => {
    hapticsEnabledRef.current = save.hapticsEnabled !== false;
  }, [save.hapticsEnabled]);

  useEffect(() => {
    totalDeathsRef.current = save.trollMode?.totalDeaths ?? 0;
    setHud((prev) =>
      prev.totalDeaths === totalDeathsRef.current
        ? prev
        : { ...prev, totalDeaths: totalDeathsRef.current },
    );
  }, [save.trollMode?.totalDeaths]);

  useEffect(() => {
    onDeathRef.current = onDeath;
    onWinRef.current = onWin;
    onPauseRef.current = onPause;
    onToggleMuteRef.current = onToggleMute;
  }, [onDeath, onWin, onPause, onToggleMute]);

  const showToast = useCallback((text: string, tone: 'death' | 'shy', durationMs = 1500) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = ++toastIdRef.current;
    setToast({ text, tone, id });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const clearInputs = useCallback(() => {
    inputRef.current.left = false;
    inputRef.current.right = false;
    inputRef.current.jump = false;
    inputRef.current.jumpBuffered = 0;
  }, []);

  useEffect(() => {
    stateRef.current = createTrollState(levelIndex);
    clearInputs();
    accRef.current = 0;
    lastTsRef.current = 0;
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
    const snap: HudState = {
      levelDeaths: 0,
      totalDeaths: totalDeathsRef.current,
      elapsedWholeSec: 0,
    };
    hudSnapshotRef.current = snap;
    setHud(snap);
  }, [levelIndex, runNonce, clearInputs]);

  useEffect(() => {
    if (paused) {
      clearInputs();
      lastTsRef.current = 0;
    }
  }, [paused, clearInputs]);

  const handleRestartAttempt = useCallback(() => {
    trollAudio.unlock();
    resetTrollLevelInPlace(stateRef.current);
    accRef.current = 0;
    clearInputs();
    setToast(null);
    setHintNonce((n) => n + 1);
  }, [clearInputs]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      if (code === 'KeyM' && !e.repeat) {
        onToggleMuteRef.current();
        return;
      }
      if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
        onPauseRef.current();
        return;
      }
      if (pausedRef.current) return;
      if (code === 'KeyR' && !e.repeat) {
        handleRestartAttempt();
        return;
      }
      trollAudio.unlock();
      if (code === 'ArrowLeft' || code === 'KeyA') inputRef.current.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') inputRef.current.right = true;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        if (!e.repeat) queueTrollJump(inputRef.current);
        inputRef.current.jump = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') inputRef.current.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') inputRef.current.right = false;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        inputRef.current.jump = false;
      }
    };

    const onBlur = () => {
      clearInputs();
      if (!pausedRef.current && !stateRef.current.won) {
        onPauseRef.current();
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        clearInputs();
        if (!pausedRef.current && !stateRef.current.won) {
          onPauseRef.current();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [clearInputs, handleRestartAttempt]);

  useEffect(() => {
    const renderer = new TrollRenderer();
    rendererRef.current = renderer;
    let rafId = 0;
    let cancelled = false;
    let renderedFrozen = false;

    const frame = (ts: number) => {
      if (cancelled) return;
      if (lastTsRef.current === 0) lastTsRef.current = ts;
      const rawDt = Math.max(0, (ts - lastTsRef.current) / 1000);
      lastTsRef.current = ts;

      const state = stateRef.current;
      const isFrozen = pausedRef.current || state.won;

      if (!isFrozen) {
        renderedFrozen = false;
        animTimeRef.current += Math.min(0.05, rawDt);
        accRef.current = advanceTrollAccumulator(accRef.current, rawDt, (fixedDt) => {
          stepTrollState(state, inputRef.current, fixedDt, {
            reducedMotion: reducedMotionRef.current,
          });
          for (const ev of state.events) {
            if (ev.type === 'jump') {
              trollAudio.playJump();
            } else if (ev.type === 'trap_crack') {
              trollAudio.playTrapCrack();
            } else if (ev.type === 'trap_popup') {
              trollAudio.playTrapSnap();
            } else if (ev.type === 'trap_ceiling') {
              trollAudio.playCeilingFall();
            } else if (ev.type === 'ceiling_land') {
              trollAudio.playCeilingThud();
            } else if (ev.type === 'door_shy') {
              trollAudio.playDoorShy();
              showToast(ev.toast, 'shy', 1650);
            } else if (ev.type === 'death') {
              trollAudio.playDeath();
              vibrateLight(hapticsEnabledRef.current && !reducedMotionRef.current, 55);
              showToast(ev.toast, 'death', 1350);
              onDeathRef.current();
            } else if (ev.type === 'win') {
              trollAudio.playWin();
              vibrateLight(hapticsEnabledRef.current && !reducedMotionRef.current, [30, 30, 50]);
              onWinRef.current({
                elapsedSec: state.elapsedSec,
                levelDeaths: state.levelDeaths,
              });
            }
          }
        });

        const nextWholeSec = Math.floor(state.elapsedSec);
        if (
          state.levelDeaths !== hudSnapshotRef.current.levelDeaths ||
          nextWholeSec !== hudSnapshotRef.current.elapsedWholeSec
        ) {
          hudSnapshotRef.current = {
            levelDeaths: state.levelDeaths,
            totalDeaths: totalDeathsRef.current,
            elapsedWholeSec: nextWholeSec,
          };
          setHud(hudSnapshotRef.current);
        }
      }

      if (!isFrozen || !renderedFrozen) {
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderer.render(ctx, state, animTimeRef.current, {
              reducedMotion: reducedMotionRef.current,
            });
            if (isFrozen) renderedFrozen = true;
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      trollAudio.stop();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [showToast]);

  const handleUnlockAudio = useCallback(() => {
    trollAudio.unlock();
  }, []);

  const isNarrow = viewport.w < 720;

  return (
    <div
      data-testid="troll-game-view"
      className="fixed inset-0 z-20 bg-[#14203a] select-none touch-none overflow-hidden"
    >
      {/* SINGLE SLIM 36px TOP BAR: Back · Level Name · Hint · Deaths · Time · Restart · Mute · Pause */}
      <header
        data-testid="troll-hud"
        className="fixed inset-x-0 top-0 z-30 h-[36px] flex items-center justify-between gap-1.5 px-2 bg-[#0f182c] border-b border-white/10 text-[#f7fbfd]"
        style={{
          paddingLeft: 'max(8px, env(safe-area-inset-left))',
          paddingRight: 'max(8px, env(safe-area-inset-right))',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            data-testid="troll-hud-back"
            aria-label="Back to Troll Mode menu"
            onClick={onBackToMenu}
            className="w-7 h-7 rounded-[7px] bg-[#1b2a49] hover:bg-[#263b66] border border-white/15 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            data-testid="troll-hud-title"
            className="font-display text-[12px] sm:text-[13px] font-bold tracking-wide text-[#f6c000] whitespace-nowrap shrink-0"
          >
            L{levelDef.id} · {levelDef.name}
          </span>
          {!isNarrow && (
            <span className="text-[12px] text-[#c2d1db] truncate border-l border-white/15 pl-2 min-w-0">
              {levelDef.hint}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span
            data-testid="troll-hud-deaths"
            className="h-6 px-1.5 sm:px-2 rounded-full bg-[#e0245e]/20 border border-[#e0245e]/50 inline-flex items-center gap-1 text-[12px] font-bold tabular-nums text-[#ffd6e2] whitespace-nowrap"
            title={`Total Troll Deaths: ${hud.totalDeaths}`}
          >
            <Skull className="w-3.5 h-3.5 text-[#ff5a8b]" />
            <span>{hud.levelDeaths}</span>
          </span>

          <span
            data-testid="troll-hud-time"
            className="h-6 px-1.5 sm:px-2 rounded-full bg-white/10 border border-white/15 inline-flex items-center text-[12px] font-semibold tabular-nums text-[#dde8ef] whitespace-nowrap"
          >
            {hud.elapsedWholeSec}s
          </span>

          <button
            type="button"
            data-testid="troll-hud-restart"
            aria-label="Restart level"
            onClick={handleRestartAttempt}
            className="w-7 h-7 rounded-[7px] bg-[#1b2a49] hover:bg-[#263b66] border border-white/15 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="troll-hud-mute"
            aria-label={save.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            onClick={onToggleMute}
            className="w-7 h-7 rounded-[7px] bg-[#1b2a49] hover:bg-[#263b66] border border-white/15 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            {save.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#ff5a8b]" />
            )}
          </button>

          <button
            type="button"
            data-testid="troll-hud-pause"
            aria-label="Pause game"
            onClick={onPause}
            className="w-7 h-7 rounded-[7px] bg-[#1b2a49] hover:bg-[#263b66] border border-white/15 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Maximized 16:9 Canvas strictly positioned in non-overlapping space */}
      <canvas
        ref={canvasRef}
        width={TROLL_WIDTH}
        height={TROLL_HEIGHT}
        data-testid="troll-canvas"
        style={{
          position: 'fixed',
          left: `${stageLayout.canvas.left}px`,
          top: `${stageLayout.canvas.top}px`,
          width: `${stageLayout.canvas.width}px`,
          height: `${stageLayout.canvas.height}px`,
        }}
        className="rounded-[4px] shadow-[0_8px_28px_rgba(0,0,0,0.5)] border border-[#1b2a49] bg-[#dde8ef]"
      />

      {/* Narrow-screen fading hint pill (shows for 3s at level start then fades away) */}
      {isNarrow && !paused && !toast && (
        <div
          aria-live="polite"
          className={`pointer-events-none fixed z-30 px-2.5 py-1 rounded-full border border-[#f6c000]/55 text-[11px] font-semibold text-[#f8fafc] shadow-[0_3px_10px_rgba(0,0,0,0.35)] whitespace-nowrap truncate transition-opacity duration-500 ${
            narrowHintVisible ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            left: `${stageLayout.canvas.left + 8}px`,
            top: `${stageLayout.canvas.top + 6}px`,
            maxWidth: `${Math.max(150, stageLayout.canvas.width - 16)}px`,
            backgroundColor: 'rgba(15, 24, 44, 0.92)',
          }}
        >
          {levelDef.hint}
        </div>
      )}

      {/* Funny Hinglish death line / Shy door toast positioned below canvas or bottom-center */}
      {toast && (
        <div
          data-testid="troll-toast"
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-[10px] border-[2px] border-[#1b2a49] shadow-[0_3px_0_#1b2a49] font-display text-[12px] sm:text-[13px] font-bold tracking-wide text-center max-w-[86vw] ${
            toast.tone === 'shy'
              ? 'bg-[#f6c000] text-[#1b2a49]'
              : 'bg-[#e0245e] text-[#f7fbfd]'
          }`}
          style={{
            bottom:
              stageLayout.mode === 'bottom-strip'
                ? `${stageLayout.bottomReservePx + 6}px`
                : '12px',
          }}
        >
          {toast.text}
        </div>
      )}

      {/* Semi-transparent round touch controls placed strictly outside canvas by default */}
      {shouldShowControls && !paused && !hideControls && (
        <TrollTouchControls
          inputRef={inputRef}
          stageLayout={stageLayout}
          idleOpacity={touchSettings.opacity}
          hapticsEnabled={save.hapticsEnabled !== false && !save.reducedShake}
          onUserInteract={handleUnlockAudio}
        />
      )}
    </div>
  );
};
