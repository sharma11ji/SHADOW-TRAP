import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Gift } from 'lucide-react';
import { SKIN_BY_ID, TITLE_BG_IMAGE } from '../game/constants';
import { evaluateLoginStreak } from '../game/loginStreak';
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

export type HomeGameId = 'shadow' | 'troll';

interface TitleScreenProps {
  save: SaveData;
  selectedGame: HomeGameId;
  switcherEnabled?: boolean;
  onSelectGame: (game: HomeGameId) => void;
  // Shadow Trap (Page 1)
  onPlay: () => void;
  onContinue: () => void;
  onOpenModes: () => void;
  // Troll Platformer (Page 2)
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

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  selectedGame,
  switcherEnabled = true,
  onSelectGame,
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
  const isTroll = selectedGame === 'troll';
  const loginStreakEval = evaluateLoginStreak(save.loginStreak);

  const switchTo = useCallback(
    (next: HomeGameId) => {
      if (next !== selectedGame) onSelectGame(next);
    },
    [selectedGame, onSelectGame],
  );

  // Keyboard left/right arrow switching when no modal is open
  useEffect(() => {
    if (!switcherEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        switchTo('troll');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        switchTo('shadow');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [switcherEnabled, switchTo]);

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
      if (dx < 0 && selectedGame === 'shadow') {
        switchTo('troll');
      } else if (dx > 0 && selectedGame === 'troll') {
        switchTo('shadow');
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
      {/* Two-page sliding track (250ms smooth slide) */}
      <div
        className="flex w-[200%] h-full transition-transform duration-[250ms] ease-out will-change-transform"
        style={{
          transform: selectedGame === 'troll' ? 'translateX(-50%)' : 'translateX(0%)',
        }}
      >
        {/* PAGE 1: SHADOW TRAP (unchanged visual identity) */}
        <div className="w-1/2 h-full shrink-0">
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
            extraTopActions={
              onOpenLoginStreak ? (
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
              ) : undefined
            }
          />
        </div>

        {/* PAGE 2: TROLL PLATFORMER (identical layout, graph-paper notebook theme) */}
        <div className="w-1/2 h-full shrink-0">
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

      {/* Round 44x44 Semi-Transparent Side Arrow Buttons (centered vertically away from header & bottom bar) */}
      <button
        type="button"
        data-testid="home-switch-prev"
        aria-label={hi ? 'पिछला गेम (SHADOW TRAP)' : 'Previous game (SHADOW TRAP)'}
        disabled={selectedGame === 'shadow'}
        onClick={() => switchTo('shadow')}
        style={{ left: 'max(10px, env(safe-area-inset-left))' }}
        className={`fixed top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full border backdrop-blur-[2px] flex items-center justify-center transition-all duration-150 ${arrowBtnClass} ${
          selectedGame === 'shadow'
            ? 'opacity-20 cursor-default pointer-events-none'
            : 'opacity-85 hover:opacity-100 active:scale-95 cursor-pointer'
        }`}
      >
        <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
      </button>

      <button
        type="button"
        data-testid="home-switch-next"
        aria-label={hi ? 'अगला गेम (TROLL PLATFORMER)' : 'Next game (TROLL PLATFORMER)'}
        disabled={selectedGame === 'troll'}
        onClick={() => switchTo('troll')}
        style={{ right: 'max(10px, env(safe-area-inset-right))' }}
        className={`fixed top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full border backdrop-blur-[2px] flex items-center justify-center transition-all duration-150 ${arrowBtnClass} ${
          selectedGame === 'troll'
            ? 'opacity-20 cursor-default pointer-events-none'
            : 'opacity-85 hover:opacity-100 active:scale-95 cursor-pointer'
        }`}
      >
        <ChevronRight className="w-6 h-6 stroke-[2.5]" />
      </button>
    </div>
  );
};
