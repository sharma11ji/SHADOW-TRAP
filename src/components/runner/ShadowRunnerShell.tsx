import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Footprints,
  Globe,
  KeyRound,
  Magnet,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../../game/audio';
import { SKINS, SKIN_BY_ID } from '../../game/constants';
import type { PlayerAccountProfile } from '../../game/onlineTypes';
import {
  createRunnerState,
  declineRunnerRevive,
  getRunnerHudSnapshot,
  queueRunnerAction,
  reviveRunnerRun,
  startRunnerRun,
  stepRunner,
  SUBWAY_ZONE_NAMES,
} from '../../game/runner/engine';
import {
  createDoubleTapDetector,
  createSwipeTracker,
  mapKeyToRunnerAction,
} from '../../game/runner/input';
import { HOVERBOARDS, sanitizeShadowRunnerSave } from '../../game/runner/progression';
import { ShadowRunnerRenderer } from '../../game/runner/renderer';
import type {
  HoverboardId,
  RunnerAction,
  RunnerHudSnapshot,
  RunnerRunSummary,
  RunnerState,
} from '../../game/runner/types';
import type { SaveData, SkinId } from '../../game/types';
import { CoinIcon, SkinPortrait } from '../GameIcons';
import type { OnlineHubTab } from '../OnlineHubModal';
import { UI } from '../uiTokens';

interface ShadowRunnerShellProps {
  save: SaveData;
  autostart?: boolean;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
  onlineAccount?: PlayerAccountProfile | null;
  isOnline?: boolean;
  cloudOnline?: boolean;
  onlineCount?: number;
  onOpenOnlineHub?: (tab?: OnlineHubTab) => void;
  onToggleMute: () => void;
  onSelectOrBuySkin: (skinId: SkinId) => void;
  onSelectOrBuyBoard?: (boardId: HoverboardId) => void;
  onBuyHoverboardCharge?: () => void;
  onSpendRevive?: (method: 'key' | 'coins', cost: number) => void;
  onRunFinished: (summary: RunnerRunSummary) => void;
  onExit: () => void;
}

function formatDeathReason(reason: RunnerRunSummary['deathReason'], hi: boolean): string {
  switch (reason) {
    case 'barrier':
      return hi ? 'रेलवे बैरियर से टकराए' : 'Hit a Railway Barrier';
    case 'arch':
      return hi ? 'ओवरहेड सिग्नल से टकराए' : 'Hit an Overhead Signal Sign';
    case 'monolith':
      return hi ? 'खड़ी मेट्रो ट्रेन से टकराए' : 'Crashed into a Parked Train';
    case 'train':
      return hi ? 'सामने आती एक्सप्रेस ट्रेन से टकराए' : 'Struck by an Express Train';
    case 'gap':
      return hi ? 'टूटी पटरी की खाई में गिरे' : 'Fell into a Track Gap';
    case 'saw':
      return hi ? 'ट्रैक ग्राइंडर से टकराए' : 'Hit a Track Hazard';
    case 'shadow':
      return hi ? 'इंस्पेक्टर और डॉग ने पकड़ लिया' : 'Caught by the Inspector & Dog';
  }
}

export const ShadowRunnerShell: React.FC<ShadowRunnerShellProps> = ({
  save,
  autostart = false,
  backHandlerRef,
  onlineAccount = null,
  isOnline = true,
  cloudOnline = false,
  onlineCount = 0,
  onOpenOnlineHub,
  onToggleMute,
  onSelectOrBuySkin,
  onSelectOrBuyBoard,
  onBuyHoverboardCharge,
  onSpendRevive,
  onRunFinished,
  onExit,
}) => {
  const hi = save.language === 'hi';
  const runnerSave = sanitizeShadowRunnerSave(save.shadowRunner);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ShadowRunnerRenderer | null>(null);

  const stateRef = useRef<RunnerState>(
    createRunnerState({
      skinId: save.selectedSkin,
      boardId: runnerSave.selectedBoard,
      bestScore: runnerSave.bestScore,
      bestDistanceM: runnerSave.bestDistanceM,
      hoverboardsLeft: runnerSave.hoverboards,
      availableKeys: runnerSave.keys,
      availableCoins: save.totalCoins,
      enableRevivePrompt: true,
      phase: autostart ? 'playing' : 'menu',
      reducedEffects: Boolean(save.reducedEffects),
    }),
  );

  const swipeRef = useRef(createSwipeTracker(save.touchSensitivity ?? 1.0));
  const doubleTapRef = useRef(createDoubleTapDetector());
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const summaryCommittedRef = useRef(false);
  const onRunFinishedRef = useRef(onRunFinished);
  onRunFinishedRef.current = onRunFinished;

  const [hud, setHud] = useState<RunnerHudSnapshot>(() => getRunnerHudSnapshot(stateRef.current));
  const [summary, setSummary] = useState<RunnerRunSummary | null>(null);
  const [garageTab, setGarageTab] = useState<'characters' | 'boards' | null>(null);

  // Sync skin, board, and accessibility settings without resetting run
  useEffect(() => {
    const rs = sanitizeShadowRunnerSave(save.shadowRunner);
    stateRef.current.skinId = save.selectedSkin;
    stateRef.current.player.boardId = rs.selectedBoard;
    stateRef.current.reducedEffects = Boolean(save.reducedEffects);
    stateRef.current.bestScore = Math.max(stateRef.current.bestScore, rs.bestScore);
    stateRef.current.bestDistanceM = Math.max(stateRef.current.bestDistanceM, rs.bestDistanceM);
    if (stateRef.current.phase === 'menu') {
      stateRef.current.hoverboardsLeft = rs.hoverboards;
      stateRef.current.availableKeys = rs.keys;
      stateRef.current.availableCoins = save.totalCoins;
    }
  }, [save.selectedSkin, save.reducedEffects, save.shadowRunner, save.totalCoins]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const mapped =
      hud.phase === 'menu'
        ? 'title'
        : hud.phase === 'playing' || hud.phase === 'revive'
          ? 'playing'
          : hud.phase === 'paused'
            ? 'paused'
            : 'gameover';
    document.body.dataset.state = mapped;
    return () => {
      document.body.dataset.state = 'title';
    };
  }, [hud.phase]);

  useEffect(() => {
    swipeRef.current = createSwipeTracker(save.touchSensitivity ?? 1.0);
  }, [save.touchSensitivity]);

  const beginRun = useCallback(() => {
    soundEngine.unlock();
    swipeRef.current.cancel();
    doubleTapRef.current.reset();
    summaryCommittedRef.current = false;
    setSummary(null);
    setGarageTab(null);
    const rs = sanitizeShadowRunnerSave(save.shadowRunner);
    startRunnerRun(stateRef.current, save.selectedSkin, {
      boardId: rs.selectedBoard,
      hoverboardsLeft: Math.max(1, rs.hoverboards),
      availableKeys: rs.keys,
      availableCoins: save.totalCoins,
      enableRevivePrompt: true,
    });
    setHud(getRunnerHudSnapshot(stateRef.current));
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [save.selectedSkin, save.shadowRunner, save.totalCoins]);

  const togglePause = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      swipeRef.current.cancel();
      setHud(getRunnerHudSnapshot(s));
    } else if (s.phase === 'paused') {
      s.phase = 'playing';
      swipeRef.current.cancel();
      setHud(getRunnerHudSnapshot(s));
    }
  }, []);

  const returnToMenu = useCallback(() => {
    const s = stateRef.current;
    swipeRef.current.cancel();
    doubleTapRef.current.reset();
    summaryCommittedRef.current = false;
    setSummary(null);
    setGarageTab(null);
    const rs = sanitizeShadowRunnerSave(save.shadowRunner);
    const menuState = createRunnerState({
      skinId: save.selectedSkin,
      boardId: rs.selectedBoard,
      bestScore: Math.max(s.bestScore, rs.bestScore),
      bestDistanceM: Math.max(s.bestDistanceM, rs.bestDistanceM),
      hoverboardsLeft: rs.hoverboards,
      availableKeys: rs.keys,
      availableCoins: save.totalCoins,
      enableRevivePrompt: true,
      phase: 'menu',
      reducedEffects: Boolean(save.reducedEffects),
    });
    Object.assign(s, menuState);
    setHud(getRunnerHudSnapshot(s));
  }, [save.selectedSkin, save.shadowRunner, save.totalCoins, save.reducedEffects]);

  const handleRevive = useCallback(
    (method: 'key' | 'coins') => {
      const s = stateRef.current;
      const cost = method === 'key' ? hud.reviveKeyCost : hud.reviveCoinCost;
      if (reviveRunnerRun(s, method)) {
        onSpendRevive?.(method, cost);
        setHud(getRunnerHudSnapshot(s));
      }
    },
    [hud.reviveKeyCost, hud.reviveCoinCost, onSpendRevive],
  );

  const handleSkipRevive = useCallback(() => {
    const s = stateRef.current;
    declineRunnerRevive(s);
    setHud(getRunnerHudSnapshot(s));
  }, []);

  // Android hardware back handler
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (garageTab !== null) {
        setGarageTab(null);
        return true;
      }
      if (stateRef.current.phase === 'playing') {
        togglePause();
        return true;
      }
      if (stateRef.current.phase === 'revive') {
        handleSkipRevive();
        return true;
      }
      if (stateRef.current.phase === 'paused' || stateRef.current.phase === 'gameover') {
        returnToMenu();
        return true;
      }
      onExit();
      return true;
    };
    return () => {
      if (backHandlerRef) backHandlerRef.current = null;
    };
  }, [backHandlerRef, garageTab, togglePause, handleSkipRevive, returnToMenu, onExit]);

  // Start immediately when autostart=1
  useEffect(() => {
    if (autostart) {
      summaryCommittedRef.current = false;
      const rs = sanitizeShadowRunnerSave(save.shadowRunner);
      startRunnerRun(stateRef.current, save.selectedSkin, {
        boardId: rs.selectedBoard,
        hoverboardsLeft: Math.max(1, rs.hoverboards),
        availableKeys: rs.keys,
        availableCoins: save.totalCoins,
        enableRevivePrompt: true,
      });
      setHud(getRunnerHudSnapshot(stateRef.current));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dedicated 60 FPS animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new ShadowRunnerRenderer();
    }
    const renderer = rendererRef.current;

    let width = 390;
    let height = 844;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      const maxDpr = stateRef.current.reducedEffects ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastMs = performance.now();
    let hudTimer = 0;
    let prevPhase = stateRef.current.phase;

    const frame = (nowMs: number) => {
      const rawDt = (nowMs - lastMs) / 1000;
      lastMs = nowMs;
      const dt = Math.max(0, Math.min(0.05, rawDt));
      const s = stateRef.current;

      stepRunner(s, dt);
      if (s.events.length > 0) {
        soundEngine.playEvents(s.events);
      }

      renderer.render(ctx, s, width, height, nowMs / 1000);

      if (s.phase === 'gameover' && s.frozenSummary && !summaryCommittedRef.current) {
        summaryCommittedRef.current = true;
        const frozen = { ...s.frozenSummary };
        setSummary(frozen);
        setHud(getRunnerHudSnapshot(s));
        onRunFinishedRef.current(frozen);
      }

      hudTimer += dt;
      if (s.phase !== prevPhase || hudTimer >= 0.08) {
        prevPhase = s.phase;
        hudTimer = 0;
        setHud(getRunnerHudSnapshot(s));
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const s = stateRef.current;
      if (s.phase === 'menu' && garageTab === null && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        beginRun();
        return;
      }

      const mapped = mapKeyToRunnerAction(e.key);
      if (!mapped) return;

      if (mapped === 'pause') {
        if (garageTab !== null) {
          e.preventDefault();
          setGarageTab(null);
          return;
        }
        if (s.phase === 'playing' || s.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (mapped === 'restart') {
        if (s.phase === 'playing' || s.phase === 'paused' || s.phase === 'gameover') {
          e.preventDefault();
          beginRun();
        }
        return;
      }

      if (s.phase === 'playing') {
        e.preventDefault();
        soundEngine.unlock();
        queueRunnerAction(s, mapped);
      }
    };

    const clearGestures = () => {
      swipeRef.current.cancel();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', clearGestures);
    document.addEventListener('visibilitychange', clearGestures);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', clearGestures);
      document.removeEventListener('visibilitychange', clearGestures);
    };
  }, [beginRun, togglePause, garageTab]);

  // Prevent accidental pull-to-refresh / pinch-zoom on mobile WebViews
  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const preventTouchMove = (e: TouchEvent) => {
      if (stateRef.current.phase === 'playing') {
        e.preventDefault();
      }
    };
    const preventGesture = (e: Event) => {
      if (stateRef.current.phase === 'playing') {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', preventTouchMove, { passive: false });
    el.addEventListener('gesturestart', preventGesture, { passive: false });
    el.addEventListener('gesturechange', preventGesture, { passive: false });
    return () => {
      el.removeEventListener('touchmove', preventTouchMove);
      el.removeEventListener('gesturestart', preventGesture);
      el.removeEventListener('gesturechange', preventGesture);
    };
  }, []);

  const handleAction = useCallback((action: RunnerAction) => {
    soundEngine.unlock();
    queueRunnerAction(stateRef.current, action);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;
    if (stateRef.current.phase === 'menu' && garageTab === null) {
      beginRun();
      return;
    }
    if (stateRef.current.phase !== 'playing') return;
    soundEngine.unlock();
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    swipeRef.current.onDown(e.pointerId, e.clientX, e.clientY, performance.now());
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stateRef.current.phase !== 'playing') return;
    const act = swipeRef.current.onMove(e.pointerId, e.clientX, e.clientY, performance.now());
    if (act) handleAction(act);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stateRef.current.phase !== 'playing') return;
    const act = swipeRef.current.onUp(e.pointerId, e.clientX, e.clientY, performance.now());
    if (act) {
      handleAction(act);
    } else if (pointerDownPosRef.current) {
      const dist = Math.hypot(
        e.clientX - pointerDownPosRef.current.x,
        e.clientY - pointerDownPosRef.current.y,
      );
      if (dist < 14 && doubleTapRef.current.onTap(e.clientX, e.clientY, performance.now())) {
        handleAction('hoverboard');
      }
    }
    pointerDownPosRef.current = null;
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = null;
    swipeRef.current.cancel(e.pointerId);
  };

  const selectedSkin = SKIN_BY_ID[save.selectedSkin];
  const zoneInfo = SUBWAY_ZONE_NAMES[hud.worldId] ?? SUBWAY_ZONE_NAMES.forest;
  const totalAvailableKeys = runnerSave.keys + hud.keysCollected;
  const totalAvailableCoins = save.totalCoins + hud.embers;

  return (
    <div
      ref={surfaceRef}
      data-testid="shadow-runner-shell"
      data-runner-phase={hud.phase}
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#0F172A] text-[#F8FAFC] gameplay-surface select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {/* Full-Screen 3D Subway Railway Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="shadow-runner-canvas"
        className="block w-full h-full"
      />

      {/* MENU OVERLAY (Live 3D Metro Tracks beneath) */}
      {hud.phase === 'menu' && garageTab === null && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-between safe-area-inset">
          {/* Top Utility Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                data-testid="runner-exit-btn"
                onClick={onExit}
                aria-label={hi ? '2D मोड्स पर जाएँ' : 'Switch to 2D Modes'}
                className="h-10 px-2.5 sm:px-3 rounded-[12px] bg-[#0F172A]/85 border border-white/20 text-[#F8FAFC] hover:bg-[#1E293B] active:scale-[0.96] transition-all flex items-center gap-1.5 text-[12px] sm:text-[13px] font-bold cursor-pointer shadow-md"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">{hi ? '2D मोड्स' : '2D Modes'}</span>
              </button>

              {onOpenOnlineHub && (
                <button
                  type="button"
                  data-testid="runner-online-btn"
                  onClick={() => onOpenOnlineHub(onlineAccount ? 'leaderboards' : 'account')}
                  aria-label={hi ? 'ऑनलाइन हब' : 'Online Hub'}
                  className="h-10 px-2.5 rounded-[12px] bg-[#0F172A]/85 border border-[#38BDF8]/40 text-[#E0F2FE] hover:bg-[#1E293B] active:scale-[0.96] transition-all flex items-center gap-1.5 text-[12px] font-extrabold cursor-pointer shadow-md"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      !isOnline
                        ? 'bg-[#EF4444]'
                        : cloudOnline
                          ? 'bg-[#4ADE80]'
                          : 'bg-[#FACC15]'
                    }`}
                  />
                  <Globe className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>
                    {!isOnline
                      ? hi
                        ? 'ऑफ़लाइन'
                        : 'Offline'
                      : cloudOnline
                        ? onlineCount > 0
                          ? `${hi ? 'ऑनलाइन' : 'Online'} · ${onlineCount}`
                          : hi
                            ? 'ऑनलाइन'
                            : 'Online'
                        : hi
                          ? 'साइन इन'
                          : 'Online'}
                  </span>
                </button>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              {onOpenOnlineHub && (
                <button
                  type="button"
                  data-testid="runner-leaderboard-btn"
                  onClick={() => onOpenOnlineHub('leaderboards')}
                  aria-label={hi ? 'ऑनलाइन रैंकिंग' : 'Global Leaderboard'}
                  title={hi ? 'ऑनलाइन रैंकिंग' : 'Global Leaderboard'}
                  className="w-10 h-10 rounded-[12px] bg-[#0F172A]/85 border border-[#FACC15]/45 text-[#FACC15] hover:bg-[#1E293B] active:scale-[0.96] transition-all flex items-center justify-center cursor-pointer shadow-md"
                >
                  <Trophy className="w-4 h-4" />
                </button>
              )}
              <div
                data-testid="runner-menu-keys"
                className="flex items-center gap-1 px-2 h-10 rounded-[12px] bg-[#0F172A]/85 border border-[#22D3EE]/40 text-[13px] font-extrabold tabular-nums text-[#67E8F9] shadow-md"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{runnerSave.keys}</span>
              </div>
              <div className="flex items-center gap-1 px-2 h-10 rounded-[12px] bg-[#0F172A]/85 border border-[#FACC15]/40 text-[13px] font-extrabold tabular-nums text-[#FDE047] shadow-md">
                <CoinIcon />
                <span>{save.totalCoins}</span>
              </div>
              <button
                type="button"
                data-testid="runner-mute-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={save.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className="w-10 h-10 rounded-[12px] bg-[#0F172A]/85 border border-white/20 text-[#F8FAFC] hover:bg-[#1E293B] active:scale-[0.96] transition-all flex items-center justify-center cursor-pointer shadow-md"
              >
                {save.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#94A3B8]" />}
              </button>
            </div>
          </div>

          {/* Center-Upper Vibrant Subway Graffiti Emblem */}
          <div className="flex flex-col items-center text-center mt-2 mb-auto pt-3">
            <svg
              viewBox="0 0 380 104"
              className="w-[300px] sm:w-[360px] max-w-[92vw] drop-shadow-[0_8px_22px_rgba(0,0,0,0.85)]"
              role="img"
              aria-label="SHADOW SURFERS"
            >
              <defs>
                <linearGradient id="subTitleGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="50%" stopColor="#FACC15" />
                  <stop offset="100%" stopColor="#EA580C" />
                </linearGradient>
              </defs>
              <rect x="64" y="8" width="252" height="22" rx="11" fill="#0F172A" stroke="#22D3EE" strokeWidth="2.5" />
              <text
                x="190"
                y="23"
                textAnchor="middle"
                fill="#67E8F9"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="900"
                fontSize="11"
                letterSpacing="3.5"
              >
                {hi ? 'मेट्रो रेल एडवेंचर' : 'METRO RAIL ENDLESS RUN'}
              </text>
              <text
                x="190"
                y="68"
                textAnchor="middle"
                fill="url(#subTitleGrad)"
                fontFamily="Cinzel, Impact, sans-serif"
                fontWeight="900"
                fontSize="36"
                letterSpacing="2.5"
                stroke="#0F172A"
                strokeWidth="7"
                paintOrder="stroke fill"
              >
                SHADOW SURFERS
              </text>
              <text
                x="190"
                y="92"
                textAnchor="middle"
                fill="#FFFFFF"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="800"
                fontSize="12"
                letterSpacing="3"
                stroke="#0F172A"
                strokeWidth="4"
                paintOrder="stroke fill"
              >
                {hi ? 'ट्रेन की छत पर दौड़ें · होवरबोर्ड चलाएँ' : 'TRAIN ROOFS · HOVERBOARDS · JETPACKS'}
              </text>
            </svg>

            {runnerSave.bestScore > 0 && (
              <div className="mt-1.5 px-3.5 py-1 rounded-full bg-[#0F172A]/80 border border-[#FACC15]/40 flex items-center gap-3 text-[13px] font-extrabold text-[#FEF08A] tabular-nums shadow-md">
                <span>
                  {hi ? 'हाई स्कोर' : 'TOP SCORE'} {runnerSave.bestScore.toLocaleString()}
                </span>
                <span aria-hidden="true" className="text-white/45">·</span>
                <span className="text-[#38BDF8]">{runnerSave.bestDistanceM} m</span>
              </div>
            )}
          </div>

          {/* Bottom Subway Surfers Action Dock */}
          <div className="pointer-events-auto flex flex-col items-center gap-2.5 pb-4 w-full max-w-[360px] mx-auto px-2">
            <button
              type="button"
              data-start="true"
              data-testid="runner-start-btn"
              onClick={beginRun}
              className="w-full h-14 rounded-[16px] bg-gradient-to-b from-[#22C55E] to-[#15803D] hover:brightness-110 active:scale-[0.97] border-2 border-[#FEF08A] shadow-[0_6px_0_#0F172A,0_12px_28px_rgba(34,197,94,0.45)] text-white font-display font-black text-[20px] tracking-wider flex items-center justify-center gap-2.5 cursor-pointer transition-all"
            >
              <Play className="w-6 h-6 fill-white" />
              <span>{hi ? 'दौड़ शुरू करें!' : 'TAP TO RUN!'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2 w-full">
              <button
                type="button"
                data-testid="runner-characters-btn"
                onClick={() => setGarageTab('characters')}
                className="h-11 px-2.5 rounded-[12px] bg-[#0F172A]/90 hover:bg-[#1E293B] active:scale-[0.97] border border-white/20 text-[#F8FAFC] font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
              >
                <Users className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="truncate">{hi ? selectedSkin.hindiName : selectedSkin.name}</span>
              </button>

              <button
                type="button"
                data-testid="runner-boards-btn"
                onClick={() => setGarageTab('boards')}
                className="h-11 px-2.5 rounded-[12px] bg-[#0F172A]/90 hover:bg-[#1E293B] active:scale-[0.97] border border-[#22D3EE]/45 text-[#67E8F9] font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
              >
                <Zap className="w-4 h-4 text-[#FACC15] shrink-0" />
                <span className="truncate">
                  {hi ? 'होवरबोर्ड' : 'Boards'} ({runnerSave.hoverboards})
                </span>
              </button>
            </div>

            <div className="text-[12px] font-bold text-white/95 tracking-wide hud-text-stroke pt-0.5 text-center">
              {hi
                ? 'स्वाइप ← → लेन · ↑ कूद · ↓ रोल · डबल-टैप होवरबोर्ड'
                : 'Swipe ← → Lanes · ↑ Jump · ↓ Roll · Double-Tap Hoverboard'}
            </div>
          </div>
        </div>
      )}

      {/* GARAGE MODAL (Characters + Hoverboards) */}
      {hud.phase === 'menu' && garageTab !== null && (
        <div
          data-testid="runner-characters-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070B14]/85"
        >
          <div className="w-full max-w-[460px] max-h-[86dvh] rounded-[18px] bg-[#111827] border-2 border-[#38BDF8]/35 flex flex-col overflow-hidden shadow-[0_18px_48px_rgba(0,0,0,0.8)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0F172A]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGarageTab('characters')}
                  className={`px-3 py-1.5 rounded-[9px] text-[13px] font-extrabold cursor-pointer transition-colors ${
                    garageTab === 'characters'
                      ? 'bg-[#22C55E] text-white'
                      : 'bg-white/10 text-[#CBD5E1] hover:bg-white/15'
                  }`}
                >
                  {hi ? 'किरदार' : 'Runners'}
                </button>
                <button
                  type="button"
                  onClick={() => setGarageTab('boards')}
                  className={`px-3 py-1.5 rounded-[9px] text-[13px] font-extrabold cursor-pointer transition-colors ${
                    garageTab === 'boards'
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-white/10 text-[#CBD5E1] hover:bg-white/15'
                  }`}
                >
                  {hi ? 'होवरबोर्ड' : 'Boards'}
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1 text-[13px] font-bold text-[#FDE047] tabular-nums">
                  <CoinIcon />
                  <span>{save.totalCoins}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGarageTab(null)}
                  aria-label="Close garage"
                  className="h-8 px-3 rounded-[8px] bg-white/15 hover:bg-white/25 text-[12px] font-bold text-white cursor-pointer"
                >
                  {hi ? 'बंद' : 'Done'}
                </button>
              </div>
            </div>

            {garageTab === 'characters' ? (
              <div className="p-3 overflow-y-auto grid grid-cols-2 gap-2.5">
                {SKINS.map((skin) => {
                  const owned = save.ownedSkins.includes(skin.id);
                  const equipped = save.selectedSkin === skin.id;
                  const canAfford = !skin.isSecret && save.totalCoins >= skin.cost;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      data-testid={`runner-skin-${skin.id}`}
                      disabled={!owned && !canAfford}
                      onClick={() => onSelectOrBuySkin(skin.id)}
                      className={`p-2.5 rounded-[12px] border text-left flex flex-col items-center gap-1.5 transition-all ${
                        equipped
                          ? 'bg-[#1E293B] border-[#22C55E] shadow-[0_0_0_1px_rgba(34,197,94,0.45)] cursor-pointer'
                          : owned
                            ? 'bg-[#161F30] border-white/10 hover:border-white/35 cursor-pointer'
                            : canAfford
                              ? 'bg-[#161F30] border-[#FACC15]/50 hover:border-[#FACC15] cursor-pointer'
                              : 'bg-[#0F172A] border-white/5 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <SkinPortrait skin={skin} size={62} />
                      <div className="w-full text-center">
                        <div className="font-display text-[13px] font-bold text-[#F8FAFC] truncate">
                          {hi ? skin.hindiName : skin.name}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                          {hi ? skin.perkLabelHi : skin.perkLabel}
                        </div>
                        <div className="mt-1.5 text-[12px] font-bold tabular-nums">
                          {equipped ? (
                            <span className="text-[#4ADE80]">{hi ? 'चयनित' : 'Equipped'}</span>
                          ) : owned ? (
                            <span className="text-[#38BDF8]">{hi ? 'चुनें' : 'Select'}</span>
                          ) : skin.isSecret ? (
                            <span className="text-[#64748B]">{hi ? 'विशेष अनलॉक' : 'Secret Unlock'}</span>
                          ) : (
                            <span className={canAfford ? 'text-[#FDE047]' : 'text-[#64748B]'}>
                              {skin.cost} {hi ? 'सिक्के' : 'Coins'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 overflow-y-auto flex flex-col gap-3">
                {/* Buy Extra Hoverboard Charge */}
                {onBuyHoverboardCharge && (
                  <div className="p-3 rounded-[12px] bg-[#0F172A] border border-[#22D3EE]/35 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-extrabold text-[#67E8F9]">
                        {hi ? `होवरबोर्ड स्टॉक: ${runnerSave.hoverboards}` : `Hoverboard Stock: ${runnerSave.hoverboards}`}
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        {hi ? 'दौड़ में डबल-टैप से 1 टकराव से बचें' : 'Double-tap mid-run to survive 1 crash'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={save.totalCoins < 60}
                      onClick={onBuyHoverboardCharge}
                      className={`px-3 py-2 rounded-[10px] text-[12px] font-extrabold tabular-nums transition-all ${
                        save.totalCoins >= 60
                          ? 'bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] cursor-pointer active:scale-95'
                          : 'bg-white/10 text-[#64748B] cursor-not-allowed'
                      }`}
                    >
                      +1 · 60 {hi ? 'सिक्के' : 'Coins'}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {HOVERBOARDS.map((board) => {
                    const owned = runnerSave.unlockedBoards.includes(board.id);
                    const equipped = runnerSave.selectedBoard === board.id;
                    const canAfford = save.totalCoins >= board.cost;
                    return (
                      <button
                        key={board.id}
                        type="button"
                        data-testid={`runner-board-${board.id}`}
                        disabled={!owned && !canAfford}
                        onClick={() => onSelectOrBuyBoard?.(board.id)}
                        className={`p-3 rounded-[12px] border text-center flex flex-col items-center gap-2 transition-all ${
                          equipped
                            ? 'bg-[#1E293B] border-[#22D3EE] shadow-[0_0_0_1px_rgba(34,211,238,0.45)] cursor-pointer'
                            : owned
                              ? 'bg-[#161F30] border-white/10 hover:border-white/35 cursor-pointer'
                              : canAfford
                                ? 'bg-[#161F30] border-[#FACC15]/50 hover:border-[#FACC15] cursor-pointer'
                                : 'bg-[#0F172A] border-white/5 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <div
                          className="w-20 h-6 rounded-full border-2 shadow-md"
                          style={{
                            backgroundColor: board.deckColor,
                            borderColor: board.trimColor,
                            boxShadow: `0 0 12px ${board.glowColor}66`,
                          }}
                        />
                        <div>
                          <div className="font-display text-[13px] font-bold text-[#F8FAFC]">
                            {hi ? board.hindiName : board.name}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] mt-0.5">
                            {hi ? board.perkHi : board.perkEn}
                          </div>
                          <div className="mt-1.5 text-[12px] font-bold tabular-nums">
                            {equipped ? (
                              <span className="text-[#22D3EE]">{hi ? 'चयनित' : 'Equipped'}</span>
                            ) : owned ? (
                              <span className="text-[#38BDF8]">{hi ? 'चुनें' : 'Select'}</span>
                            ) : (
                              <span className={canAfford ? 'text-[#FDE047]' : 'text-[#64748B]'}>
                                {board.cost} {hi ? 'सिक्के' : 'Coins'}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (Subway Surfers Perimeter Layout) */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-between safe-area-inset">
          {/* Top Row: Pause/Zone on Left, Score + Multiplier + Coins + Keys on Right */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                data-testid="runner-pause-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                aria-label={hi ? 'रोकें' : 'Pause'}
                className="pointer-events-auto w-10 h-10 rounded-[11px] bg-[#0F172A]/80 border border-white/20 text-[#F8FAFC] flex items-center justify-center cursor-pointer active:scale-95 shadow"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="runner-hud-mute-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={save.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className="pointer-events-auto w-10 h-10 rounded-[11px] bg-[#0F172A]/80 border border-white/20 text-[#F8FAFC] flex items-center justify-center cursor-pointer active:scale-95 shadow"
              >
                {save.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#94A3B8]" />}
              </button>
              <div className="hidden sm:flex flex-col leading-tight pl-1">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#67E8F9] hud-text-stroke">
                  {hi ? zoneInfo.hi : zoneInfo.en}
                </span>
                <span data-testid="runner-distance" className="text-[12px] font-bold text-white/90 tabular-nums hud-text-stroke">
                  {hud.distanceM} m
                </span>
              </div>
            </div>

            {/* Top-Right Score, Multiplier Badge & Coins */}
            <div className="flex flex-col items-end leading-none">
              <div className="flex items-center gap-1.5">
                {hud.multiplier > 1 && (
                  <span className="px-2 py-0.5 rounded-[7px] bg-[#EC4899] border border-white/40 text-[13px] font-black text-white tabular-nums shadow">
                    ×{hud.multiplier}
                  </span>
                )}
                <span
                  data-testid="runner-score"
                  className="font-display text-[28px] sm:text-[32px] font-black text-[#FFFFFF] tabular-nums hud-text-stroke"
                >
                  {hud.score.toLocaleString()}
                </span>
              </div>

              <div className="flex items-center gap-2.5 mt-1">
                <span className="sm:hidden text-[12px] font-bold text-white/90 tabular-nums hud-text-stroke">
                  {hud.distanceM} m
                </span>
                <div className="flex items-center gap-1 text-[15px] font-black text-[#FDE047] tabular-nums hud-text-stroke">
                  <CoinIcon />
                  <span data-testid="runner-embers">{hud.embers}</span>
                </div>
                {hud.keysCollected > 0 && (
                  <div className="flex items-center gap-0.5 text-[13px] font-black text-[#67E8F9] tabular-nums hud-text-stroke">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>+{hud.keysCollected}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Active Power-Up Bars (Left Edge) */}
          <div className="flex flex-col items-start gap-1.5 mb-auto mt-3 w-32">
            {hud.hoverboardRatio > 0 && (
              <PowerupBar
                icon={<Zap className="w-3.5 h-3.5" />}
                label={hi ? 'होवरबोर्ड' : 'Hoverboard'}
                color="#22D3EE"
                ratio={hud.hoverboardRatio}
              />
            )}
            {hud.jetpackRatio > 0 && (
              <PowerupBar
                icon={<Rocket className="w-3.5 h-3.5" />}
                label={hi ? 'जेटपैक' : 'Jetpack'}
                color="#F97316"
                ratio={hud.jetpackRatio}
              />
            )}
            {hud.sneakersRatio > 0 && (
              <PowerupBar
                icon={<Footprints className="w-3.5 h-3.5" />}
                label={hi ? 'सुपर शूज़' : 'Sneakers'}
                color="#22C55E"
                ratio={hud.sneakersRatio}
              />
            )}
            {hud.magnetRatio > 0 && (
              <PowerupBar
                icon={<Magnet className="w-3.5 h-3.5" />}
                label={hi ? 'चुंबक' : 'Magnet'}
                color="#EF4444"
                ratio={hud.magnetRatio}
              />
            )}
            {hud.score2xRatio > 0 && (
              <PowerupBar
                icon={<Sparkles className="w-3.5 h-3.5" />}
                label="2X Score"
                color="#EC4899"
                ratio={hud.score2xRatio}
              />
            )}
            {hud.shieldActive && (
              <div className="flex items-center gap-1 text-[11px] font-extrabold text-[#FDE047] hud-text-stroke">
                <Shield className="w-3.5 h-3.5 fill-[#F59E0B]/30" />
                <span>{hi ? 'शील्ड' : 'Shield'}</span>
              </div>
            )}
          </div>

          {/* Bottom Bar: Opening Tip + Hoverboard Quick Trigger */}
          <div className="flex items-end justify-between gap-2 pb-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="runner-hoverboard-btn"
              disabled={hud.hoverboardsLeft <= 0 || hud.hoverboardRatio > 0 || hud.jetpackRatio > 0}
              onClick={(e) => {
                e.currentTarget.blur();
                handleAction('hoverboard');
              }}
              aria-label={hi ? 'होवरबोर्ड चलाएँ' : 'Activate Hoverboard'}
              className={`pointer-events-auto h-11 px-3 rounded-[12px] border-2 font-extrabold text-[12px] flex items-center gap-1.5 shadow-lg transition-all ${
                hud.hoverboardRatio > 0
                  ? 'bg-[#0284C7] border-[#67E8F9] text-white'
                  : hud.hoverboardsLeft > 0
                    ? 'bg-[#0F172A]/85 hover:bg-[#1E293B] border-[#22D3EE]/75 text-[#67E8F9] active:scale-95 cursor-pointer'
                    : 'bg-[#0F172A]/55 border-white/15 text-[#64748B] cursor-not-allowed'
              }`}
            >
              <Zap className="w-4 h-4 text-[#FACC15]" />
              <span>{hud.hoverboardsLeft}</span>
            </button>

            {hud.elapsedSec < 3 && (
              <div className="text-center pb-1 text-[12px] font-bold text-white/95 hud-text-stroke">
                {hi
                  ? 'स्वाइप ← → · ↑ कूद · ↓ रोल · डबल-टैप बोर्ड'
                  : 'Swipe ← → · ↑ Jump · ↓ Roll · Double-Tap Board'}
              </div>
            )}

            <div className="w-12" />
          </div>
        </div>
      )}

      {/* SAVE ME! REVIVE OVERLAY */}
      {hud.phase === 'revive' && (
        <div
          data-testid="runner-revive-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070B14]/80"
        >
          <div className="w-full max-w-[340px] rounded-[18px] bg-[#111827] border-2 border-[#22D3EE]/60 p-5 flex flex-col gap-3.5 shadow-[0_20px_54px_rgba(0,0,0,0.85)] text-center">
            <h2 className="font-display text-[26px] font-black text-[#FACC15] tracking-wide">
              {hi ? 'बचाओ! (SAVE ME)' : 'SAVE ME!'}
            </h2>
            <p className="text-[12px] font-semibold text-[#CBD5E1]">
              {hi ? 'अपनी दौड़ जारी रखें!' : 'Keep your score & multiplier going!'}
            </p>

            {/* Countdown bar */}
            <div className="h-2 w-full rounded-full bg-black/60 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#22D3EE] to-[#22C55E] transition-[width] duration-75"
                style={{ width: `${Math.max(0, Math.min(100, (hud.reviveTimer / 4.5) * 100))}%` }}
              />
            </div>

            {totalAvailableKeys >= hud.reviveKeyCost && (
              <button
                type="button"
                data-testid="runner-revive-key-btn"
                onClick={() => handleRevive('key')}
                className="h-12 rounded-[12px] bg-gradient-to-b from-[#06B6D4] to-[#0284C7] hover:brightness-110 active:scale-[0.97] border border-[#A5F3FC] text-white font-display font-black text-[16px] flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              >
                <KeyRound className="w-5 h-5" />
                <span>
                  {hi ? `चाबी इस्तेमाल करें (${hud.reviveKeyCost})` : `Use ${hud.reviveKeyCost} Key`}
                </span>
              </button>
            )}

            {totalAvailableCoins >= hud.reviveCoinCost && (
              <button
                type="button"
                data-testid="runner-revive-coins-btn"
                onClick={() => handleRevive('coins')}
                className="h-11 rounded-[12px] bg-[#FACC15] hover:bg-[#EAB308] active:scale-[0.97] text-[#0F172A] font-display font-black text-[15px] flex items-center justify-center gap-2 cursor-pointer shadow"
              >
                <CoinIcon />
                <span>
                  {hi ? `${hud.reviveCoinCost} सिक्कों से जारी रखें` : `Continue (${hud.reviveCoinCost} Coins)`}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="runner-revive-skip-btn"
              onClick={handleSkipRevive}
              className="h-9 rounded-[10px] text-[#94A3B8] hover:text-white text-[13px] font-bold cursor-pointer"
            >
              {hi ? 'नहीं, समाप्त करें' : 'No Thanks'}
            </button>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div
          data-testid="runner-pause-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070B14]/75"
        >
          <div className="w-full max-w-[320px] rounded-[18px] bg-[#111827] border-2 border-white/15 p-5 flex flex-col gap-3 shadow-[0_18px_48px_rgba(0,0,0,0.8)]">
            <h2 className="font-display text-[22px] font-black text-center text-[#F8FAFC]">
              {hi ? 'रुका हुआ' : 'Paused'}
            </h2>
            <div className="flex items-center justify-center gap-3 text-[13px] font-bold text-[#CBD5E1] tabular-nums pb-1">
              <span>{hud.score.toLocaleString()} pts</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>{hud.distanceM} m</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span className="text-[#FDE047]">{hud.embers} coins</span>
            </div>
            <button
              type="button"
              data-testid="runner-resume-btn"
              onClick={togglePause}
              className="h-12 rounded-[12px] bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{hi ? 'जारी रखें' : 'Resume'}</span>
            </button>
            <button
              type="button"
              data-testid="runner-restart-btn"
              onClick={beginRun}
              className={`${UI.btnSecondary} h-11 justify-center`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>{hi ? 'फिर शुरू करें' : 'Restart'}</span>
            </button>
            <button
              type="button"
              data-testid="runner-menu-btn"
              onClick={returnToMenu}
              className="h-10 rounded-[10px] text-[#94A3B8] hover:text-white text-[13px] font-semibold cursor-pointer"
            >
              {hi ? 'मेन्यू' : 'Home Menu'}
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER SUMMARY MODAL */}
      {hud.phase === 'gameover' && summary && (
        <div
          data-testid="runner-gameover-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070B14]/82"
        >
          <div className="w-full max-w-[355px] rounded-[18px] bg-[#111827] border-2 border-[#FACC15]/35 p-5 flex flex-col gap-3.5 shadow-[0_20px_54px_rgba(0,0,0,0.85)]">
            <div className="text-center">
              <h2 className="font-display text-[24px] font-black text-[#F8FAFC]">
                {hi ? 'दौड़ समाप्त' : 'Run Over'}
              </h2>
              <p className="text-[12px] text-[#FB7185] font-bold mt-0.5">
                {formatDeathReason(summary.deathReason, hi)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center py-2.5 border-y border-white/10">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  {hi ? 'स्कोर' : 'Score'}
                </div>
                <div
                  data-testid="runner-summary-score"
                  className="font-display text-[19px] font-black text-[#F8FAFC] tabular-nums mt-0.5"
                >
                  {summary.score.toLocaleString()}
                </div>
                {summary.isNewBestScore && (
                  <div className="text-[11px] font-extrabold text-[#FACC15]">
                    {hi ? 'नया रिकॉर्ड!' : 'NEW BEST!'}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  {hi ? 'दूरी' : 'Distance'}
                </div>
                <div
                  data-testid="runner-summary-distance"
                  className="font-display text-[19px] font-black text-[#38BDF8] tabular-nums mt-0.5"
                >
                  {summary.distanceM} m
                </div>
                <div className="text-[11px] text-[#94A3B8] tabular-nums">
                  {hi ? 'बेस्ट' : 'Best'} {summary.bestDistanceM} m
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  {hi ? 'सिक्के' : 'Coins'}
                </div>
                <div className="font-display text-[19px] font-black text-[#FDE047] tabular-nums mt-0.5">
                  {summary.embersCollected}
                </div>
                <div className="text-[11px] text-[#4ADE80] font-bold tabular-nums">
                  +{summary.coinsEarned} {hi ? 'बैंक' : 'banked'}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 text-[12px] font-semibold text-[#CBD5E1] tabular-nums">
              <span>{SUBWAY_ZONE_NAMES[summary.realmReached]?.en ?? 'Metro Central'}</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>
                {hi ? 'अधिकतम गुणक' : 'Max'} ×{summary.maxMultiplier}
              </span>
              {(summary.keysCollected ?? 0) > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-[#67E8F9]">+{summary.keysCollected} Keys</span>
                </>
              )}
            </div>

            <button
              type="button"
              data-start="true"
              data-testid="runner-play-again-btn"
              onClick={beginRun}
              className="h-12 rounded-[14px] bg-gradient-to-b from-[#22C55E] to-[#15803D] hover:brightness-110 text-white font-display font-black text-[17px] tracking-wide flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] shadow-lg"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{hi ? 'फिर दौड़ें!' : 'Run Again!'}</span>
            </button>

            <div className={`grid gap-2 ${onOpenOnlineHub ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <button
                type="button"
                onClick={() => {
                  returnToMenu();
                  setGarageTab('boards');
                }}
                className="h-10 rounded-[10px] bg-white/10 hover:bg-white/15 border border-white/10 text-[12px] sm:text-[13px] font-bold text-[#67E8F9] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>{hi ? 'बोर्ड्स' : 'Boards'}</span>
              </button>
              {onOpenOnlineHub && (
                <button
                  type="button"
                  data-testid="runner-summary-ranks-btn"
                  onClick={() => onOpenOnlineHub('leaderboards')}
                  className="h-10 rounded-[10px] bg-white/10 hover:bg-white/15 border border-[#FACC15]/30 text-[12px] sm:text-[13px] font-bold text-[#FDE047] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{hi ? 'रैंक' : 'Ranks'}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="runner-summary-menu-btn"
                onClick={returnToMenu}
                className="h-10 rounded-[10px] bg-white/10 hover:bg-white/15 border border-white/10 text-[12px] sm:text-[13px] font-bold text-[#CBD5E1] cursor-pointer"
              >
                {hi ? 'मेन्यू' : 'Menu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const PowerupBar: React.FC<{
  icon: React.ReactNode;
  label: string;
  color: string;
  ratio: number;
}> = ({ icon, label, color, ratio }) => (
  <div className="w-full bg-[#0F172A]/75 px-2 py-1 rounded-[8px] border border-white/15">
    <div className="flex items-center gap-1 text-[11px] font-extrabold hud-text-stroke mb-0.5" style={{ color }}>
      {icon}
      <span>{label}</span>
    </div>
    <div className="h-1.5 w-full rounded-full bg-black/60 overflow-hidden">
      <div
        className="h-full transition-[width] duration-75"
        style={{ width: `${Math.round(ratio * 100)}%`, backgroundColor: color }}
      />
    </div>
  </div>
);
