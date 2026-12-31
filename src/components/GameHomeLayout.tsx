import React from 'react';
import { Grid, Play, RotateCw, Settings, ShoppingBag, User } from 'lucide-react';

export interface GameHomeLayoutTheme {
  id: 'runner' | 'shadow' | 'troll';
  ariaLabel: string;
  rootClassName: string;
  backdrop: React.ReactNode;
  title: React.ReactNode;
  dots?: React.ReactNode;
  character: React.ReactNode;
  iconBtnClassName: string;
  profileIconClassName: string;
  shopIconClassName: string;
  primaryBtnClassName: string;
  secondaryBtnClassName: string;
  resumeIconClassName: string;
  thirdIconClassName: string;
  settingsIconClassName: string;
  labels: {
    profile: string;
    shop: string;
    play: string;
    resume: string;
    third: string;
    settings: string;
  };
  testIds: {
    profile: string;
    shop: string;
    play: string;
    resume: string;
    third: string;
    settings: string;
  };
}

interface GameHomeLayoutProps {
  theme: GameHomeLayoutTheme;
  onPlay: () => void;
  onResume: () => void;
  onThird: () => void;
  onSettings: () => void;
  onProfile: () => void;
  onShop: () => void;
  extraTopActions?: React.ReactNode;
}

/**
 * Single shared home layout used by BOTH Shadow Trap (page 1) and Troll Platformer (page 2).
 * Guarantees identical header, centered character stage, and bottom 4-button row across themes.
 */
export const GameHomeLayout: React.FC<GameHomeLayoutProps> = ({
  theme,
  onPlay,
  onResume,
  onThird,
  onSettings,
  onProfile,
  onShop,
  extraTopActions,
}) => (
  <main
    data-testid={`home-page-${theme.id}`}
    className={`relative w-full h-full overflow-hidden flex flex-col justify-between safe-area-inset ${theme.rootClassName}`}
    aria-label={theme.ariaLabel}
  >
    {/* Full-screen background artwork */}
    {theme.backdrop}

    {/* TOP BAR: Centered Title + Top-Right Profile & Shop icons + Page Dots */}
    <header className="relative z-10 w-full flex flex-col items-center shrink-0">
      <div className="relative w-full flex items-center justify-between sm:justify-center pt-0.5 sm:pt-1.5 min-h-[40px] sm:min-h-[48px]">
        <div className="shrink-0">{theme.title}</div>

        <div className="sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2 flex items-center gap-1.5 sm:gap-2 shrink-0">
          {extraTopActions}
          <button
            type="button"
            data-testid={theme.testIds.profile}
            onClick={onProfile}
            aria-label={theme.labels.profile}
            title={theme.labels.profile}
            className={theme.iconBtnClassName}
          >
            <User className={`w-4 h-4 sm:w-5 sm:h-5 ${theme.profileIconClassName}`} />
          </button>

          <button
            type="button"
            data-testid={theme.testIds.shop}
            onClick={onShop}
            aria-label={theme.labels.shop}
            title={theme.labels.shop}
            className={theme.iconBtnClassName}
          >
            <ShoppingBag className={`w-4 h-4 sm:w-5 sm:h-5 ${theme.shopIconClassName}`} />
          </button>
        </div>
      </div>

      {theme.dots && <div className="mt-0.5 flex items-center justify-center">{theme.dots}</div>}
    </header>

    {/* CENTER STAGE: Animated Character (exact same scaling rhythm for both games) */}
    <section className="relative z-10 flex-1 flex items-center justify-center min-h-0 overflow-hidden px-12">
      <div className="scale-[0.70] [@media(min-height:460px)]:scale-90 [@media(min-height:620px)]:scale-100 transition-transform">
        {theme.character}
      </div>
    </section>

    {/* BOTTOM ACTION BAR: PLAY · RESUME · MODES/LEVELS · SETTINGS */}
    <nav
      aria-label={`${theme.ariaLabel} Actions`}
      className="relative z-10 w-full max-w-lg mx-auto pb-1 sm:pb-3 grid grid-cols-4 gap-1.5 sm:gap-2.5 px-1"
    >
      <button
        type="button"
        data-testid={theme.testIds.play}
        onClick={onPlay}
        className={`${theme.primaryBtnClassName} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
      >
        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
        <span className="truncate">{theme.labels.play}</span>
      </button>

      <button
        type="button"
        data-start={theme.id === 'shadow' ? 'true' : undefined}
        data-testid={theme.testIds.resume}
        onClick={onResume}
        className={`${theme.secondaryBtnClassName} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
      >
        <RotateCw className={`w-3.5 h-3.5 shrink-0 ${theme.resumeIconClassName}`} />
        <span className="truncate">{theme.labels.resume}</span>
      </button>

      <button
        type="button"
        data-testid={theme.testIds.third}
        onClick={onThird}
        className={`${theme.secondaryBtnClassName} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
      >
        <Grid className={`w-3.5 h-3.5 shrink-0 ${theme.thirdIconClassName}`} />
        <span className="truncate">{theme.labels.third}</span>
      </button>

      <button
        type="button"
        data-testid={theme.testIds.settings}
        onClick={onSettings}
        className={`${theme.secondaryBtnClassName} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
      >
        <Settings className={`w-3.5 h-3.5 shrink-0 ${theme.settingsIconClassName}`} />
        <span className="truncate">{theme.labels.settings}</span>
      </button>
    </nav>
  </main>
);
