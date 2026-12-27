import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../../game/audio';
import { SKINS, SKIN_BY_ID, WORLD_BY_ID } from '../../game/constants';
import {
  createRunnerState,
  getRunnerHudSnapshot,
  queueRunnerAction,
  startRunnerRun,
  stepRunner,
} from '../../game/runner/engine';
import { createSwipeTracker, mapKeyToRunnerAction } from '../../game/runner/input';
import { ShadowRunnerRenderer } from '../../game/runner/renderer';
import type {
  RunnerAction,
  RunnerHudSnapshot,
  RunnerRunSummary,
  RunnerState,
} from '../../game/runner/types';
import type { SaveData, SkinId } from '../../game/types';
import { CoinIcon, SkinPortrait } from '../GameIcons';
import { UI } from '../uiTokens';

interface ShadowRunnerShellProps {
  save: SaveData;
  autostart?: boolean;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
  onToggleMute: () => void;
  onSelectOrBuySkin: (skinId: SkinId) => void;
  onRunFinished: (summary: RunnerRunSummary) => void;
  onExit: () => void;
}

function formatDeathReason(reason: RunnerRunSummary['deathReason'], hi: boolean): string {
  switch (reason) {
    case 'barrier':
      return hi ? 'छाया अवरोध से टकराए' : 'Hit a Shadow Barrier';
    case 'arch':
      return hi ? 'बर्छा मेहराब से टकराए' : 'Hit an Overhead Blade Arch';
    case 'monolith':
      return hi ? 'अभय स्तंभ से टकराए' : 'Struck a Cursed Monolith';
    case 'gap':
      return hi ? 'गहरी खाई में गिरे' : 'Fell into the Abyss';
    case 'saw':
      return hi ? 'शापित आरी की चपेट में' : 'Caught by a Wraith Saw';
    case 'shadow':
      return hi ? 'शैडो कॉपी ने पकड़ लिया' : 'Caught by your Shadow Copy';
  }
}

export const ShadowRunnerShell: React.FC<ShadowRunnerShellProps> = ({
  save,
  autostart = false,
  backHandlerRef,
  onToggleMute,
  onSelectOrBuySkin,
  onRunFinished,
  onExit,
}) => {
  const hi = save.language === 'hi';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ShadowRunnerRenderer | null>(null);
  const stateRef = useRef<RunnerState>(
    createRunnerState({
      skinId: save.selectedSkin,
      bestScore: save.shadowRunner?.bestScore ?? 0,
      bestDistanceM: save.shadowRunner?.bestDistanceM ?? 0,
      phase: autostart ? 'playing' : 'menu',
      reducedEffects: Boolean(save.reducedEffects),
    }),
  );
  const swipeRef = useRef(createSwipeTracker(save.touchSensitivity ?? 1.0));
  const summaryCommittedRef = useRef(false);
  const onRunFinishedRef = useRef(onRunFinished);
  onRunFinishedRef.current = onRunFinished;

  const [hud, setHud] = useState<RunnerHudSnapshot>(() => getRunnerHudSnapshot(stateRef.current));
  const [summary, setSummary] = useState<RunnerRunSummary | null>(null);
  const [showCharacters, setShowCharacters] = useState(false);

  // Sync skin & accessibility settings into live simulation without resetting run
  useEffect(() => {
    stateRef.current.skinId = save.selectedSkin;
    stateRef.current.reducedEffects = Boolean(save.reducedEffects);
    stateRef.current.bestScore = Math.max(
      stateRef.current.bestScore,
      save.shadowRunner?.bestScore ?? 0,
    );
    stateRef.current.bestDistanceM = Math.max(
      stateRef.current.bestDistanceM,
      save.shadowRunner?.bestDistanceM ?? 0,
    );
  }, [save.selectedSkin, save.reducedEffects, save.shadowRunner]);

  // Mirror phase into document.body.dataset.state for shell consistency & testability
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const mapped =
      hud.phase === 'menu'
        ? 'title'
        : hud.phase === 'playing'
          ? 'playing'
          : hud.phase === 'paused'
            ? 'paused'
            : 'gameover';
    document.body.dataset.state = mapped;
    return () => {
      document.body.dataset.state = 'title';
    };
  }, [hud.phase]);

  // Ensure swipe sensitivity stays fresh
  useEffect(() => {
    swipeRef.current = createSwipeTracker(save.touchSensitivity ?? 1.0);
  }, [save.touchSensitivity]);

  const beginRun = useCallback(() => {
    soundEngine.unlock();
    swipeRef.current.cancel();
    summaryCommittedRef.current = false;
    setSummary(null);
    setShowCharacters(false);
    startRunnerRun(stateRef.current, save.selectedSkin);
    setHud(getRunnerHudSnapshot(stateRef.current));
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [save.selectedSkin]);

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
    summaryCommittedRef.current = false;
    setSummary(null);
    setShowCharacters(false);
    const menuState = createRunnerState({
      skinId: save.selectedSkin,
      bestScore: Math.max(s.bestScore, save.shadowRunner?.bestScore ?? 0),
      bestDistanceM: Math.max(s.bestDistanceM, save.shadowRunner?.bestDistanceM ?? 0),
      phase: 'menu',
      reducedEffects: Boolean(save.reducedEffects),
    });
    Object.assign(s, menuState);
    setHud(getRunnerHudSnapshot(s));
  }, [save.selectedSkin, save.shadowRunner, save.reducedEffects]);

  // Android hardware back handler
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (showCharacters) {
        setShowCharacters(false);
        return true;
      }
      if (stateRef.current.phase === 'playing') {
        togglePause();
        return true;
      }
      if (stateRef.current.phase === 'paused') {
        returnToMenu();
        return true;
      }
      if (stateRef.current.phase === 'gameover') {
        returnToMenu();
        return true;
      }
      onExit();
      return true;
    };
    return () => {
      if (backHandlerRef) backHandlerRef.current = null;
    };
  }, [backHandlerRef, showCharacters, togglePause, returnToMenu, onExit]);

  // Start immediately when autostart=1
  useEffect(() => {
    if (autostart) {
      summaryCommittedRef.current = false;
      startRunnerRun(stateRef.current, save.selectedSkin);
      setHud(getRunnerHudSnapshot(stateRef.current));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dedicated 60 FPS animation loop decoupled from React re-renders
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

      // Freeze run summary once when transitioning to gameover
      if (s.phase === 'gameover' && s.frozenSummary && !summaryCommittedRef.current) {
        summaryCommittedRef.current = true;
        const frozen = { ...s.frozenSummary };
        setSummary(frozen);
        setHud(getRunnerHudSnapshot(s));
        onRunFinishedRef.current(frozen);
      }

      hudTimer += dt;
      if (s.phase !== prevPhase || hudTimer >= 0.1) {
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

  // Keyboard bindings & zero-stuck-input hygiene on blur/visibilitychange
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const s = stateRef.current;
      if (s.phase === 'menu' && !showCharacters && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        beginRun();
        return;
      }

      const mapped = mapKeyToRunnerAction(e.key);
      if (!mapped) return;

      if (mapped === 'pause') {
        if (showCharacters) {
          e.preventDefault();
          setShowCharacters(false);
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
  }, [beginRun, togglePause, showCharacters]);

  // Prevent accidental pull-to-refresh / pinch-zoom on mobile WebViews during active gameplay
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
    if (stateRef.current.phase !== 'playing') return;
    // Ignore taps that originate on HUD buttons (Pause/Mute) so they don't trigger swipes
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;
    soundEngine.unlock();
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
    if (act) handleAction(act);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeRef.current.cancel(e.pointerId);
  };

  const selectedSkin = SKIN_BY_ID[save.selectedSkin];
  const worldTheme = WORLD_BY_ID[hud.worldId];

  return (
    <div
      ref={surfaceRef}
      data-testid="shadow-runner-shell"
      data-runner-phase={hud.phase}
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#09090F] text-[#F8FAFC] gameplay-surface select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {/* Dedicated Full-Screen Perspective Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="shadow-runner-canvas"
        className="block w-full h-full"
      />

      {/* MENU OVERLAY (Live 3D Track running beneath) */}
      {hud.phase === 'menu' && !showCharacters && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-between safe-area-inset">
          {/* Top Utility Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              data-testid="runner-exit-btn"
              onClick={onExit}
              aria-label={hi ? 'वापस जाएँ' : 'Back to Shadow Trap'}
              className="pointer-events-auto h-10 px-3 rounded-[10px] bg-[#0B0D18]/80 border border-white/15 text-[#E2E8F0] hover:bg-[#171B2E] active:scale-[0.96] transition-all flex items-center gap-1.5 text-[13px] font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{hi ? 'वापस' : 'Exit'}</span>
            </button>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-2.5 h-10 rounded-[10px] bg-[#0B0D18]/80 border border-white/10 text-[13px] font-bold tabular-nums text-[#FDE047]">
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
                className="w-10 h-10 rounded-[10px] bg-[#0B0D18]/80 border border-white/15 text-[#E2E8F0] hover:bg-[#171B2E] active:scale-[0.96] transition-all flex items-center justify-center cursor-pointer"
              >
                {save.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#94A3B8]" />}
              </button>
            </div>
          </div>

          {/* Center-Upper Custom SVG Title Lockup */}
          <div className="flex flex-col items-center text-center mt-2 mb-auto pt-4">
            <svg
              viewBox="0 0 360 88"
              className="w-[290px] sm:w-[340px] max-w-[90vw] drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
              role="img"
              aria-label="SHADOW TRAP RUNNER"
            >
              <path
                d="M180 6 L192 20 L180 34 L168 20 Z"
                fill="#7C3AED"
                stroke="#FDE68A"
                strokeWidth="2"
              />
              <circle cx="180" cy="20" r="4" fill="#FEF3C7" />
              <line x1="68" y1="20" x2="156" y2="20" stroke="rgba(244,185,66,0.6)" strokeWidth="1.5" />
              <line x1="204" y1="20" x2="292" y2="20" stroke="rgba(244,185,66,0.6)" strokeWidth="1.5" />
              <text
                x="180"
                y="62"
                textAnchor="middle"
                fill="#F8FAFC"
                fontFamily="Cinzel, Georgia, serif"
                fontWeight="800"
                fontSize="32"
                letterSpacing="4"
                stroke="#07070D"
                strokeWidth="5"
                paintOrder="stroke fill"
              >
                SHADOW RUN
              </text>
              <text
                x="180"
                y="82"
                textAnchor="middle"
                fill="#FBBF24"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="700"
                fontSize="11"
                letterSpacing="4.5"
              >
                {hi ? 'अनंत अंधकार दौड़' : 'ENDLESS SHADOW RUNNER'}
              </text>
            </svg>

            {(save.shadowRunner?.bestScore ?? 0) > 0 && (
              <div className="mt-2 flex items-center gap-3 text-[13px] font-semibold text-[#E2E8F0] tabular-nums hud-text-stroke">
                <span>
                  {hi ? 'सर्वश्रेष्ठ' : 'Best'} {(save.shadowRunner?.bestScore ?? 0).toLocaleString()}
                </span>
                <span aria-hidden="true" className="text-white/45">·</span>
                <span>{save.shadowRunner?.bestDistanceM ?? 0} m</span>
              </div>
            )}
          </div>

          {/* Bottom Primary Actions */}
          <div className="pointer-events-auto flex flex-col items-center gap-2.5 pb-4 w-full max-w-[340px] mx-auto">
            <button
              type="button"
              data-start="true"
              data-testid="runner-start-btn"
              onClick={beginRun}
              className="w-full h-14 rounded-[14px] bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.97] border border-[#A78BFA]/70 shadow-[0_6px_22px_rgba(124,58,237,0.45)] text-white font-display font-bold text-[18px] tracking-wider flex items-center justify-center gap-2.5 cursor-pointer transition-all"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>{hi ? 'दौड़ शुरू करें' : 'Start Run'}</span>
            </button>

            <button
              type="button"
              data-testid="runner-characters-btn"
              onClick={() => setShowCharacters(true)}
              className="w-full h-11 rounded-[12px] bg-[#0B0D18]/85 hover:bg-[#16192B] active:scale-[0.97] border border-white/15 text-[#F8FAFC] font-semibold text-[14px] flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Users className="w-4 h-4 text-[#38BDF8]" />
              <span>
                {hi ? 'किरदार' : 'Characters'} · {hi ? selectedSkin.hindiName : selectedSkin.name}
              </span>
            </button>

            <div className="text-[12px] text-[#CBD5E1]/85 tracking-wide hud-text-stroke pt-0.5">
              {hi
                ? 'स्वाइप ← → लेन बदलें · ↑ कूदें · ↓ फिसलें'
                : 'Swipe ← → Move · ↑ Jump · ↓ Slide'}
            </div>
          </div>
        </div>
      )}

      {/* CHARACTER SELECTION OVERLAY */}
      {hud.phase === 'menu' && showCharacters && (
        <div
          data-testid="runner-characters-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070D]/80"
        >
          <div className="w-full max-w-[440px] max-h-[85dvh] rounded-[16px] bg-[#111320] border border-white/15 flex flex-col overflow-hidden shadow-[0_18px_48px_rgba(0,0,0,0.7)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <h2 className="font-display text-[18px] font-bold text-[#F8FAFC]">
                {hi ? 'किरदार चुनें' : 'Select Runner'}
              </h2>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 text-[13px] font-bold text-[#FDE047] tabular-nums">
                  <CoinIcon />
                  <span>{save.totalCoins}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCharacters(false)}
                  aria-label="Close characters"
                  className="h-8 px-2.5 rounded-[8px] bg-white/10 hover:bg-white/20 text-[12px] font-semibold text-white cursor-pointer"
                >
                  {hi ? 'बंद' : 'Done'}
                </button>
              </div>
            </div>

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
                        ? 'bg-[#1F1B38] border-[#7C3AED] shadow-[0_0_0_1px_rgba(124,58,237,0.45)] cursor-pointer'
                        : owned
                          ? 'bg-[#16192B] border-white/10 hover:border-white/30 cursor-pointer'
                          : canAfford
                            ? 'bg-[#16192B] border-[#FBBF24]/50 hover:border-[#FBBF24] cursor-pointer'
                            : 'bg-[#0F111D] border-white/5 opacity-60 cursor-not-allowed'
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
                          <span className="text-[#A78BFA]">{hi ? 'चयनित' : 'Equipped'}</span>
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
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (minimal perimeter clusters, >= 85% clear viewport) */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-between safe-area-inset">
          <div className="flex items-start justify-between gap-2">
            {/* Top-left Score & Distance */}
            <div className="flex flex-col leading-none">
              <div className="flex items-baseline gap-2">
                <span
                  data-testid="runner-score"
                  className="font-display text-[28px] sm:text-[32px] font-extrabold text-[#F8FAFC] tabular-nums hud-text-stroke"
                >
                  {hud.score.toLocaleString()}
                </span>
                {hud.multiplier > 1 && (
                  <span className="text-[15px] font-extrabold text-[#FBBF24] tabular-nums hud-text-stroke">
                    ×{hud.multiplier}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[12px] font-bold text-[#CBD5E1] tabular-nums hud-text-stroke mt-1">
                <span data-testid="runner-distance">{hud.distanceM} m</span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <span style={{ color: worldTheme.accentColor }}>{hud.worldName}</span>
              </div>
            </div>

            {/* Top-right Embers + Mute + Pause */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 pr-1.5 text-[15px] font-extrabold text-[#FBBF24] tabular-nums hud-text-stroke">
                <Flame className="w-4 h-4 fill-[#F59E0B] text-[#FEF3C7]" />
                <span data-testid="runner-embers">{hud.embers}</span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="runner-hud-mute-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={save.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                className="pointer-events-auto w-9 h-9 rounded-[9px] bg-[#0B0D18]/72 border border-white/15 text-[#F8FAFC] flex items-center justify-center cursor-pointer active:scale-95"
              >
                {save.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#94A3B8]" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="runner-pause-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                aria-label={hi ? 'रोकें' : 'Pause'}
                className="pointer-events-auto w-9 h-9 rounded-[9px] bg-[#0B0D18]/72 border border-white/15 text-[#F8FAFC] flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Active Power-Up Meters */}
          {(hud.shieldActive || hud.magnetRatio > 0 || hud.dashRatio > 0) && (
            <div className="flex flex-col items-start gap-1.5 mb-auto mt-2.5 w-32">
              {hud.shieldActive && (
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#FBBF24] hud-text-stroke">
                  <Shield className="w-4 h-4 fill-[#F59E0B]/30" />
                  <span>{hi ? 'कवच सक्रिय' : 'Shield Ready'}</span>
                </div>
              )}
              {hud.magnetRatio > 0 && (
                <div className="w-full">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#FB923C] hud-text-stroke mb-0.5">
                    <Magnet className="w-3.5 h-3.5" />
                    <span>{hi ? 'चुंबक' : 'Magnet'}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-black/60 overflow-hidden">
                    <div
                      className="h-full bg-[#FB923C]"
                      style={{ width: `${Math.round(hud.magnetRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.dashRatio > 0 && (
                <div className="w-full">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#38BDF8] hud-text-stroke mb-0.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>{hi ? 'शैडो डैश' : 'Shadow Dash'}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-black/60 overflow-hidden">
                    <div
                      className="h-full bg-[#38BDF8]"
                      style={{ width: `${Math.round(hud.dashRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Opening 3-second swipe reminder */}
          {hud.elapsedSec < 3 && (
            <div className="text-center pb-3 text-[13px] font-semibold text-[#F8FAFC]/85 hud-text-stroke transition-opacity">
              {hi
                ? 'स्वाइप करें: ← → · ↑ कूद · ↓ फिसल'
                : 'Swipe ← → Lanes · ↑ Jump · ↓ Slide'}
            </div>
          )}
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div
          data-testid="runner-pause-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070D]/75"
        >
          <div className="w-full max-w-[320px] rounded-[16px] bg-[#111320] border border-white/15 p-5 flex flex-col gap-3 shadow-[0_18px_48px_rgba(0,0,0,0.75)]">
            <h2 className="font-display text-[22px] font-bold text-center text-[#F8FAFC]">
              {hi ? 'रुका हुआ' : 'Paused'}
            </h2>
            <div className="flex items-center justify-center gap-3 text-[13px] text-[#CBD5E1] tabular-nums pb-1">
              <span>{hud.score.toLocaleString()} pts</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>{hud.distanceM} m</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>{hud.embers} {hi ? 'चिंगारी' : 'embers'}</span>
            </div>
            <button
              type="button"
              data-testid="runner-resume-btn"
              onClick={togglePause}
              className="h-12 rounded-[12px] bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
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
              {hi ? 'मेन्यू' : 'Menu'}
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER SUMMARY MODAL */}
      {hud.phase === 'gameover' && summary && (
        <div
          data-testid="runner-gameover-modal"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07070D]/80"
        >
          <div className="w-full max-w-[350px] rounded-[16px] bg-[#111320] border border-white/15 p-5 flex flex-col gap-3.5 shadow-[0_20px_54px_rgba(0,0,0,0.8)]">
            <div className="text-center">
              <h2 className="font-display text-[24px] font-extrabold text-[#F8FAFC]">
                {hi ? 'दौड़ समाप्त' : 'Run Over'}
              </h2>
              <p className="text-[12px] text-[#FB7185] font-semibold mt-0.5">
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
                  className="font-display text-[19px] font-extrabold text-[#F8FAFC] tabular-nums mt-0.5"
                >
                  {summary.score.toLocaleString()}
                </div>
                {summary.isNewBestScore && (
                  <div className="text-[11px] font-bold text-[#FBBF24]">
                    {hi ? 'नया रिकॉर्ड' : 'New Best'}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  {hi ? 'दूरी' : 'Distance'}
                </div>
                <div
                  data-testid="runner-summary-distance"
                  className="font-display text-[19px] font-extrabold text-[#38BDF8] tabular-nums mt-0.5"
                >
                  {summary.distanceM} m
                </div>
                <div className="text-[11px] text-[#94A3B8] tabular-nums">
                  {hi ? 'बेस्ट' : 'Best'} {summary.bestDistanceM} m
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  {hi ? 'चिंगारी' : 'Embers'}
                </div>
                <div className="font-display text-[19px] font-extrabold text-[#FBBF24] tabular-nums mt-0.5">
                  {summary.embersCollected}
                </div>
                <div className="text-[11px] text-[#CBD5E1] tabular-nums">
                  +{summary.coinsEarned} {hi ? 'सिक्के' : 'Coins'}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 text-[12px] text-[#CBD5E1] tabular-nums">
              <span>{WORLD_BY_ID[summary.realmReached].realmName}</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>
                {hi ? 'अधिकतम गुणक' : 'Max'} ×{summary.maxMultiplier}
              </span>
            </div>

            <button
              type="button"
              data-start="true"
              data-testid="runner-play-again-btn"
              onClick={beginRun}
              className="h-12 rounded-[12px] bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-display font-bold text-[16px] tracking-wide flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{hi ? 'फिर दौड़ें' : 'Run Again'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  returnToMenu();
                  setShowCharacters(true);
                }}
                className="h-10 rounded-[10px] bg-white/8 hover:bg-white/14 border border-white/10 text-[13px] font-semibold text-[#F8FAFC] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{hi ? 'किरदार' : 'Characters'}</span>
              </button>
              <button
                type="button"
                data-testid="runner-summary-menu-btn"
                onClick={returnToMenu}
                className="h-10 rounded-[10px] bg-white/8 hover:bg-white/14 border border-white/10 text-[13px] font-semibold text-[#CBD5E1] cursor-pointer"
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
