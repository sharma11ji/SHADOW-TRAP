import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Gift } from 'lucide-react';
import { SKIN_BY_ID, TITLE_BG_IMAGE } from '../game/constants';
import { evaluateLoginStreak } from '../game/loginStreak';
import { HOVERBOARD_BY_ID, sanitizeShadowRunnerSave } from '../game/runner/progression';
import type { SaveData } from '../game/types';
import { WEAPON_BY_ID } from '../game/v3data';
import { GameHomeLayout } from './GameHomeLayout';
import { AnimatedHeroShowcase, MinimalTitleLogoSvg } from './GameIcons';
import {
  TrollHeroShowcase,
  TrollNotebookBackdrop,
  TrollTitleLogoSvg,
} from './troll/TrollHeroShowcase';
import { UI } from './uiTokens';

export type HomeGameId = 'runner' | 'shadow' | 'troll';

const HOME_ORDER: readonly HomeGameId[] = ['runner', 'shadow', 'troll'] as const;

interface TitleScreenProps {
  save: SaveData;
  selectedGame: HomeGameId;
  switcherEnabled?: boolean;
  onSelectGame: (game: HomeGameId) => void;
  // Shadow Surfers (Page 1 — Subway Surfers style)
  onRunnerPlay: () => void;
  onRunnerMenu: () => void;
  // Shadow Trap (Page 2)
  onPlay: () => void;
  onContinue: () => void;
  onOpenModes: () => void;
  // Troll Platformer (Page 3)
  onTrollPlay: () => void;
  onTrollResume: () => void;
  onTrollLevels: () => void;
  // Shared
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenShop: () => void;
  onOpenLoginStreak?: () => void;
}

const SWIPE_THRESHOLD_PX = 42;
const TAP_SUPPRESS_PX = 14;

const SubwayHomeBackdrop: React.FC = () => (
  <div
    className="absolute inset-0 pointer-events-none overflow-hidden"
    style={{
      background: 'linear-gradient(180deg, #1D4ED8 0%, #0EA5E9 45%, #FDBA74 72%, #1E293B 100%)',
    }}
  >
    <svg
      viewBox="0 0 800 600"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full opacity-90"
      aria-hidden="true"
    >
      {/* Sun & Stylized Clouds */}
      <circle cx="620" cy="120" r="56" fill="#FEF08A" opacity="0.85" />
      <g fill="#FFFFFF" opacity="0.82">
        <circle cx="150" cy="100" r="28" />
        <circle cx="182" cy="92" r="24" />
        <circle cx="210" cy="104" r="20" />
        <circle cx="430" cy="78" r="22" />
        <circle cx="458" cy="74" r="26" />
        <circle cx="488" cy="82" r="18" />
      </g>
      {/* City Skyline Silhouette */}
      <path
        d="M0 340 L0 210 L60 210 L60 250 L110 250 L110 170 L185 170 L185 245 L240 245 L240 190 L315 190 L315 260 L375 260 L375 160 L455 160 L455 245 L515 245 L515 195 L590 195 L590 255 L660 255 L660 175 L735 175 L735 240 L800 240 L800 340 Z"
        fill="#1E3A8A"
        opacity="0.7"
      />
      {/* Perspective 3 Railway Tracks */}
      <polygon points="340,335 460,335 790,600 10,600" fill="#334155" />
      <line x1="365" y1="335" x2="180" y2="600" stroke="#FACC15" strokeWidth="4" opacity="0.7" />
      <line x1="435" y1="335" x2="620" y2="600" stroke="#FACC15" strokeWidth="4" opacity="0.7" />
      <line x1="382" y1="335" x2="290" y2="600" stroke="#E2E8F0" strokeWidth="3" opacity="0.85" />
      <line x1="418" y1="335" x2="510" y2="600" stroke="#E2E8F0" strokeWidth="3" opacity="0.85" />
      <line x1="352" y1="335" x2="90" y2="600" stroke="#E2E8F0" strokeWidth="3" opacity="0.8" />
      <line x1="448" y1="335" x2="710" y2="600" stroke="#E2E8F0" strokeWidth="3" opacity="0.8" />
    </svg>
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(15,23,42,0.12) 0%, rgba(15,23,42,0.58) 80%, rgba(9,13,26,0.88) 100%)',
      }}
    />
  </div>
);

const SubwayTitleLogoSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 360 76"
    className={className}
    role="img"
    aria-label="SHADOW SURFERS"
  >
    <defs>
      <linearGradient id="homeSubGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="55%" stopColor="#FACC15" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>
    <text
      x="180"
      y="44"
      textAnchor="middle"
      fill="url(#homeSubGrad)"
      fontFamily="Cinzel, Impact, sans-serif"
      fontWeight="900"
      fontSize="33"
      letterSpacing="2"
      stroke="#0F172A"
      strokeWidth="6"
      paintOrder="stroke fill"
    >
      SHADOW SURFERS
    </text>
    <text
      x="180"
      y="64"
      textAnchor="middle"
      fill="#67E8F9"
      fontFamily="Plus Jakarta Sans, sans-serif"
      fontWeight="800"
      fontSize="11"
      letterSpacing="4"
      stroke="#0F172A"
      strokeWidth="3"
      paintOrder="stroke fill"
    >
      SUBWAY ENDLESS RUNNER
    </text>
  </svg>
);

const SubwayHeroShowcase: React.FC<{
  skinColor: string;
  scarfColor: string;
  boardDeck: string;
  boardTrim: string;
  bestScore: number;
  hi: boolean;
}> = ({ skinColor, scarfColor, boardDeck, boardTrim, bestScore, hi }) => (
  <div className="flex flex-col items-center gap-2 select-none">
    <svg
      viewBox="0 0 220 210"
      className="w-[180px] sm:w-[215px] drop-shadow-[0_14px_26px_rgba(0,0,0,0.65)] animate-[bounce_2.4s_ease-in-out_infinite]"
      role="img"
      aria-label="Subway Surfer Hero on Hoverboard"
    >
      {/* Floating Coins */}
      <circle cx="38" cy="64" r="13" fill="#FACC15" stroke="#0F172A" strokeWidth="3" />
      <circle cx="38" cy="64" r="7" fill="#FEF08A" />
      <circle cx="182" cy="52" r="13" fill="#FACC15" stroke="#0F172A" strokeWidth="3" />
      <circle cx="182" cy="52" r="7" fill="#FEF08A" />

      {/* Hoverboard Glow + Deck */}
      <ellipse cx="110" cy="178" rx="76" ry="16" fill="rgba(34,211,238,0.28)" />
      <g transform="translate(110 170) rotate(-6)">
        <rect x="-66" y="-12" width="132" height="24" rx="12" fill={boardDeck} stroke={boardTrim} strokeWidth="4" />
        <rect x="-44" y="-4" width="88" height="8" rx="4" fill="#FFFFFF" opacity="0.55" />
      </g>

      {/* Runner Legs */}
      <rect x="82" y="122" width="18" height="38" rx="6" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
      <rect x="118" y="118" width="18" height="40" rx="6" fill="#1E293B" stroke="#0F172A" strokeWidth="3" />
      {/* Sneakers */}
      <rect x="74" y="150" width="28" height="14" rx="6" fill="#22C55E" stroke="#0F172A" strokeWidth="3" />
      <rect x="114" y="148" width="28" height="14" rx="6" fill="#22C55E" stroke="#0F172A" strokeWidth="3" />

      {/* Jacket / Hoodie */}
      <path
        d="M78 72 L142 72 L148 128 L72 128 Z"
        fill={skinColor}
        stroke="#0F172A"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {/* Flowing Scarf */}
      <path
        d="M92 74 Q138 78 164 96 Q142 108 110 92 Z"
        fill={scarfColor}
        stroke="#0F172A"
        strokeWidth="3"
      />
      {/* Head + Cap */}
      <circle cx="110" cy="48" r="22" fill="#FDBA74" stroke="#0F172A" strokeWidth="4" />
      <path
        d="M86 45 A24 22 0 0 1 134 45 Z"
        fill={scarfColor}
        stroke="#0F172A"
        strokeWidth="3.5"
      />
      <rect x="86" y="42" width="56" height="8" rx="4" fill={scarfColor} stroke="#0F172A" strokeWidth="3" />
    </svg>
    {bestScore > 0 && (
      <div className="px-3 py-1 rounded-full bg-[#0F172A]/80 border border-[#FACC15]/50 text-[12px] font-extrabold text-[#FEF08A] tabular-nums shadow">
        {hi ? 'बेस्ट' : 'BEST'} {bestScore.toLocaleString()} pts
      </div>
    )}
  </div>
);

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  selectedGame,
  switcherEnabled = true,
  onSelectGame,
  onRunnerPlay,
  onRunnerMenu,
  onPlay,
  onContinue,
  onOpenModes,
  onTrollPlay,
  onTrollResume,
  onTrollLevels,
  onOpenSettings,
  onOpenProfile,
  onOpenShop,
  onOpenLoginStreak,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const suppressClickRef = useRef(false);

  const hi = save.language === 'hi';
  const skin = SKIN_BY_ID[save.selectedSkin];
  const weapon = WEAPON_BY_ID[save.equippedWeapon];
  const runnerSave = sanitizeShadowRunnerSave(save.shadowRunner);
  const board = HOVERBOARD_BY_ID[runnerSave.selectedBoard] ?? HOVERBOARD_BY_ID.classic;
  const isTroll = selectedGame === 'troll';
  const activeIndex = HOME_ORDER.indexOf(selectedGame);
  const safeIndex = activeIndex >= 0 ? activeIndex : 0;
  const loginStreakEval = evaluateLoginStreak(save.loginStreak);

  const switchTo = useCallback(
    (next: HomeGameId) => {
      if (next !== selectedGame) onSelectGame(next);
    },
    [selectedGame, onSelectGame],
  );

  // Keyboard left/right arrow switching across all 3 pages
  useEffect(() => {
    if (!switcherEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' && safeIndex < HOME_ORDER.length - 1) {
        e.preventDefault();
        switchTo(HOME_ORDER[safeIndex + 1]);
      } else if (e.key === 'ArrowLeft' && safeIndex > 0) {
        e.preventDefault();
        switchTo(HOME_ORDER[safeIndex - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [switcherEnabled, safeIndex, switchTo]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!switcherEnabled) return;
    suppressClickRef.current = false;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > TAP_SUPPRESS_PX && Math.abs(dx) > Math.abs(dy)) {
      suppressClickRef.current = true;
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    swipeStartRef.current = null;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      suppressClickRef.current = true;
      if (dx < 0 && safeIndex < HOME_ORDER.length - 1) {
        switchTo(HOME_ORDER[safeIndex + 1]);
      } else if (dx > 0 && safeIndex > 0) {
        switchTo(HOME_ORDER[safeIndex - 1]);
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);
    } else if (suppressClickRef.current) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const pageDots = (
    <div
      data-testid="home-page-dots"
      className="flex items-center gap-1.5"
      role="tablist"
      aria-label={hi ? 'गेम चुनें' : 'Select game'}
    >
      <button
        type="button"
        role="tab"
        aria-selected={selectedGame === 'runner'}
        aria-label="SHADOW SURFERS"
        data-testid="home-dot-runner"
        onClick={() => switchTo('runner')}
        className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
          selectedGame === 'runner'
            ? 'w-5 bg-[#FACC15]'
            : isTroll
              ? 'w-2 bg-[#1b2a49]/35 hover:bg-[#1b2a49]/60'
              : 'w-2 bg-white/35 hover:bg-white/60'
        }`}
      />
      <button
        type="button"
        role="tab"
        aria-selected={selectedGame === 'shadow'}
        aria-label="SHADOW TRAP"
        data-testid="home-dot-shadow"
        onClick={() => switchTo('shadow')}
        className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
          selectedGame === 'shadow'
            ? isTroll
              ? 'w-5 bg-[#1b2a49]'
              : 'w-5 bg-[#F8FAFC]'
            : isTroll
              ? 'w-2 bg-[#1b2a49]/35 hover:bg-[#1b2a49]/60'
              : 'w-2 bg-white/35 hover:bg-white/60'
        }`}
      />
      <button
        type="button"
        role="tab"
        aria-selected={selectedGame === 'troll'}
        aria-label="TROLL PLATFORMER"
        data-testid="home-dot-troll"
        onClick={() => switchTo('troll')}
        className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
          selectedGame === 'troll'
            ? 'w-5 bg-[#e0245e]'
            : isTroll
              ? 'w-2 bg-[#1b2a49]/35 hover:bg-[#1b2a49]/60'
              : 'w-2 bg-white/35 hover:bg-white/60'
        }`}
      />
    </div>
  );

  const arrowBtnClass = isTroll
    ? 'bg-[#1b2a49]/22 hover:bg-[#1b2a49]/40 border-[#1b2a49]/45 text-[#1b2a49]'
    : 'bg-white/15 hover:bg-white/28 border-white/30 text-[#F8FAFC]';

  const loginStreakAction = onOpenLoginStreak ? (
    <button
      type="button"
      data-testid="title-login-streak-btn"
      onClick={onOpenLoginStreak}
      aria-label={hi ? 'दैनिक लॉगिन इनाम' : 'Daily Login Rewards'}
      title={hi ? 'दैनिक लॉगिन इनाम' : 'Daily Login Rewards'}
      className={`${UI.btnIcon} relative`}
    >
      <Gift className="w-4 h-4 sm:w-5 sm:h-5 text-[#FB923C]" />
      {loginStreakEval.canClaim && (
        <span
          data-testid="login-streak-dot"
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#FBBF24] border border-[#09090F]"
        />
      )}
    </button>
  ) : undefined;

  return (
    <div
      data-testid="home-game-switcher"
      data-active-game={selectedGame}
      className="fixed inset-0 w-full h-full overflow-hidden touch-pan-y select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClickCapture={handleClickCapture}
    >
      {/* Three-page sliding track (250ms smooth slide) */}
      <div
        className="flex w-[300%] h-full transition-transform duration-[250ms] ease-out will-change-transform"
        style={{
          transform: `translateX(-${(safeIndex * 100) / 3}%)`,
        }}
      >
        {/* PAGE 1: SHADOW SURFERS (Subway Surfers Style) */}
        <div className="w-1/3 h-full shrink-0">
          <GameHomeLayout
            theme={{
              id: 'runner',
              ariaLabel: 'SHADOW SURFERS Main Menu',
              rootClassName: 'bg-[#0F172A] text-[#F8FAFC]',
              backdrop: <SubwayHomeBackdrop />,
              title: <SubwayTitleLogoSvg className="w-[180px] sm:w-[240px] shrink-0" />,
              dots: pageDots,
              character: (
                <SubwayHeroShowcase
                  skinColor={skin.cloakColor}
                  scarfColor={skin.scarfColor}
                  boardDeck={board.deckColor}
                  boardTrim={board.trimColor}
                  bestScore={runnerSave.bestScore}
                  hi={hi}
                />
              ),
              iconBtnClassName: UI.btnIcon,
              profileIconClassName: 'text-[#E2E8F0]',
              shopIconClassName: 'text-[#FACC15]',
              primaryBtnClassName:
                'h-10 px-[14px] rounded-[10px] bg-gradient-to-b from-[#22C55E] to-[#15803D] hover:brightness-110 active:scale-[0.97] border-2 border-[#FEF08A] text-white font-extrabold text-[13px] tracking-wide shadow-[0_2px_0_#0F172A] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0',
              secondaryBtnClassName: UI.btnSecondary,
              resumeIconClassName: 'text-[#22D3EE]',
              thirdIconClassName: 'text-[#FACC15]',
              settingsIconClassName: 'text-[#94A3B8]',
              labels: {
                profile: hi ? 'प्रोफ़ाइल' : 'Profile',
                shop: hi ? 'शॉप' : 'Shop',
                play: hi ? 'दौड़ें' : 'PLAY',
                resume: hi ? 'गैराज' : 'BOARDS',
                third: hi ? 'मोड्स' : 'MODES',
                settings: hi ? 'सेटिंग्स' : 'SETTINGS',
              },
              testIds: {
                profile: 'runner-home-profile-btn',
                shop: 'runner-home-shop-btn',
                play: 'runner-home-play-btn',
                resume: 'runner-home-lobby-btn',
                third: 'runner-home-modes-btn',
                settings: 'runner-home-settings-btn',
              },
            }}
            onPlay={onRunnerPlay}
            onResume={onRunnerMenu}
            onThird={onOpenModes}
            onSettings={onOpenSettings}
            onProfile={onOpenProfile}
            onShop={onOpenShop}
            extraTopActions={loginStreakAction}
          />
        </div>

        {/* PAGE 2: SHADOW TRAP (original visual identity preserved) */}
        <div className="w-1/3 h-full shrink-0">
          <GameHomeLayout
            theme={{
              id: 'shadow',
              ariaLabel: 'SHADOW TRAP Main Menu',
              rootClassName: 'bg-[#09090F] text-[#F8FAFC]',
              backdrop: (
                <>
                  {!imgFailed ? (
                    <img
                      src={TITLE_BG_IMAGE}
                      alt="Moonlit dark fantasy shadow forest atmosphere"
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
                    />
                  ) : (
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle at 50% 42%, #1C1A32 0%, #0E0F1A 52%, #09090F 100%)',
                      }}
                    />
                  )}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 45%, rgba(12,12,22,0.34) 0%, rgba(9,9,15,0.78) 68%, rgba(7,7,12,0.96) 100%)',
                    }}
                  />
                </>
              ),
              title: <MinimalTitleLogoSvg className="w-[136px] sm:w-[192px] shrink-0" />,
              dots: pageDots,
              character: (
                <AnimatedHeroShowcase
                  skin={skin}
                  bladeColor={weapon.bladeColor}
                  bladeGlow={weapon.bladeGlow}
                  hiltColor={weapon.hiltColor}
                />
              ),
              iconBtnClassName: UI.btnIcon,
              profileIconClassName: 'text-[#E2E8F0]',
              shopIconClassName: 'text-[#38BDF8]',
              primaryBtnClassName: UI.btnPrimary,
              secondaryBtnClassName: UI.btnSecondary,
              resumeIconClassName: 'text-[#38BDF8]',
              thirdIconClassName: 'text-[#A78BFA]',
              settingsIconClassName: 'text-[#94A3B8]',
              labels: {
                profile: hi ? 'प्रोफ़ाइल' : 'Profile',
                shop: hi ? 'शॉप' : 'Shop',
                play: hi ? 'खेलें' : 'PLAY',
                resume: hi ? 'जारी रखें' : 'RESUME',
                third: hi ? 'मोड्स' : 'MODES',
                settings: hi ? 'सेटिंग्स' : 'SETTINGS',
              },
              testIds: {
                profile: 'open-profile-btn',
                shop: 'open-shop-btn',
                play: 'menu-play-btn',
                resume: 'menu-continue-btn',
                third: 'menu-modes-btn',
                settings: 'menu-settings-btn',
              },
            }}
            onPlay={onPlay}
            onResume={onContinue}
            onThird={onOpenModes}
            onSettings={onOpenSettings}
            onProfile={onOpenProfile}
            onShop={onOpenShop}
            extraTopActions={loginStreakAction}
          />
        </div>

        {/* PAGE 3: TROLL PLATFORMER */}
        <div className="w-1/3 h-full shrink-0">
          <GameHomeLayout
            theme={{
              id: 'troll',
              ariaLabel: 'TROLL PLATFORMER Main Menu',
              rootClassName: 'bg-[#dde8ef] text-[#1b2a49]',
              backdrop: <TrollNotebookBackdrop />,
              title: <TrollTitleLogoSvg className="w-[152px] sm:w-[216px] shrink-0" />,
              dots: pageDots,
              character: <TrollHeroShowcase />,
              iconBtnClassName:
                'w-8 h-8 rounded-[8px] bg-[#f7fbfd]/85 hover:bg-[#f7fbfd] active:scale-[0.96] border-[1.8px] border-[#1b2a49] text-[#1b2a49] flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 shadow-[0_2px_0_rgba(27,42,73,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0245e]',
              profileIconClassName: 'text-[#1b2a49]',
              shopIconClassName: 'text-[#e0245e]',
              primaryBtnClassName:
                'h-10 px-[14px] rounded-[8px] bg-[#2bb673] hover:bg-[#24a266] active:scale-[0.97] border-[2px] border-[#1b2a49] text-[#f7fbfd] font-bold text-[13px] tracking-wide shadow-[0_2px_0_#1b2a49] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b2a49]',
              secondaryBtnClassName:
                'h-9 px-3 rounded-[8px] bg-[#f7fbfd]/92 hover:bg-[#ffffff] active:scale-[0.97] border-[2px] border-[#1b2a49] text-[#1b2a49] font-bold text-[13px] tracking-wide shadow-[0_2px_0_rgba(27,42,73,0.55)] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1b2a49]',
              resumeIconClassName: 'text-[#2bb673]',
              thirdIconClassName: 'text-[#e0245e]',
              settingsIconClassName: 'text-[#1b2a49]',
              labels: {
                profile: hi ? 'प्रोफ़ाइल' : 'Profile',
                shop: hi ? 'शॉप' : 'Shop',
                play: hi ? 'खेलें' : 'PLAY',
                resume: hi ? 'जारी रखें' : 'RESUME',
                third: hi ? 'लेवल्स' : 'LEVELS',
                settings: hi ? 'सेटिंग्स' : 'SETTINGS',
              },
              testIds: {
                profile: 'troll-open-profile-btn',
                shop: 'troll-open-shop-btn',
                play: 'troll-menu-play-btn',
                resume: 'troll-menu-resume-btn',
                third: 'troll-menu-levels-btn',
                settings: 'troll-menu-settings-btn',
              },
            }}
            onPlay={onTrollPlay}
            onResume={onTrollResume}
            onThird={onTrollLevels}
            onSettings={onOpenSettings}
            onProfile={onOpenProfile}
            onShop={onOpenShop}
          />
        </div>
      </div>

      {/* Round 44x44 Semi-Transparent Side Arrow Buttons */}
      <button
        type="button"
        data-testid="home-switch-prev"
        aria-label={hi ? 'पिछला गेम' : 'Previous game'}
        disabled={safeIndex === 0}
        onClick={() => {
          if (safeIndex > 0) switchTo(HOME_ORDER[safeIndex - 1]);
        }}
        style={{ left: 'max(10px, env(safe-area-inset-left))' }}
        className={`fixed top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full border backdrop-blur-[2px] flex items-center justify-center transition-all duration-150 ${arrowBtnClass} ${
          safeIndex === 0
            ? 'opacity-20 cursor-default pointer-events-none'
            : 'opacity-85 hover:opacity-100 active:scale-95 cursor-pointer'
        }`}
      >
        <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
      </button>

      <button
        type="button"
        data-testid="home-switch-next"
        aria-label={hi ? 'अगला गेम' : 'Next game'}
        disabled={safeIndex === HOME_ORDER.length - 1}
        onClick={() => {
          if (safeIndex < HOME_ORDER.length - 1) switchTo(HOME_ORDER[safeIndex + 1]);
        }}
        style={{ right: 'max(10px, env(safe-area-inset-right))' }}
        className={`fixed top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full border backdrop-blur-[2px] flex items-center justify-center transition-all duration-150 ${arrowBtnClass} ${
          safeIndex === HOME_ORDER.length - 1
            ? 'opacity-20 cursor-default pointer-events-none'
            : 'opacity-85 hover:opacity-100 active:scale-95 cursor-pointer'
        }`}
      >
        <ChevronRight className="w-6 h-6 stroke-[2.5]" />
      </button>
    </div>
  );
};
