import React, { useState } from 'react';
import { Grid, Play, RotateCw, Settings, ShoppingBag, User } from 'lucide-react';
import { SKIN_BY_ID, TITLE_BG_IMAGE } from '../game/constants';
import type { SaveData } from '../game/types';
import { WEAPON_BY_ID } from '../game/v3data';
import { AnimatedHeroShowcase, MinimalTitleLogoSvg } from './GameIcons';
import { UI } from './uiTokens';

interface TitleScreenProps {
  save: SaveData;
  onPlay: () => void;
  onContinue: () => void;
  onOpenModes: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenShop: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  onPlay,
  onContinue,
  onOpenModes,
  onOpenSettings,
  onOpenProfile,
  onOpenShop,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hi = save.language === 'hi';
  const skin = SKIN_BY_ID[save.selectedSkin];
  const weapon = WEAPON_BY_ID[save.equippedWeapon];

  return (
    <main
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#09090F] text-[#F8FAFC] flex flex-col justify-between safe-area-inset"
      aria-label="SHADOW TRAP Main Menu"
    >
      {/* Atmospheric Dark Fantasy Backdrop */}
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

      {/* Clean Vignette Scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(12,12,22,0.34) 0%, rgba(9,9,15,0.78) 68%, rgba(7,7,12,0.96) 100%)',
        }}
      />

      {/* TOP BAR: Logo + Profile & Shop icon buttons */}
      <header className="relative z-10 w-full flex items-center justify-between sm:justify-center pt-0.5 sm:pt-1.5 min-h-[40px] sm:min-h-[48px]">
        <MinimalTitleLogoSvg className="w-[136px] sm:w-[192px] shrink-0" />

        <div className="sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="open-profile-btn"
            onClick={onOpenProfile}
            aria-label={hi ? 'प्रोफ़ाइल' : 'Profile'}
            title={hi ? 'प्रोफ़ाइल' : 'Profile'}
            className={UI.btnIcon}
          >
            <User className="w-4 h-4 sm:w-5 sm:h-5 text-[#E2E8F0]" />
          </button>

          <button
            type="button"
            data-testid="open-shop-btn"
            onClick={onOpenShop}
            aria-label={hi ? 'शॉप' : 'Shop'}
            title={hi ? 'शॉप' : 'Shop'}
            className={UI.btnIcon}
          >
            <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-[#38BDF8]" />
          </button>
        </div>
      </header>

      {/* CENTER STAGE: Animated Character (scales cleanly on compact mobile landscape) */}
      <section className="relative z-10 flex-1 flex items-center justify-center min-h-0 overflow-hidden">
        <div className="scale-[0.70] [@media(min-height:460px)]:scale-90 [@media(min-height:620px)]:scale-100 transition-transform">
          <AnimatedHeroShowcase
            skin={skin}
            bladeColor={weapon.bladeColor}
            bladeGlow={weapon.bladeGlow}
            hiltColor={weapon.hiltColor}
          />
        </div>
      </section>

      {/* BOTTOM ACTION BAR: PLAY · CONTINUE · MODES · SETTINGS */}
      <nav
        aria-label="Main Menu Actions"
        className="relative z-10 w-full max-w-lg mx-auto pb-1 sm:pb-3 grid grid-cols-4 gap-1.5 sm:gap-2.5 px-1"
      >
        <button
          type="button"
          data-testid="menu-play-btn"
          onClick={onPlay}
          className={`${UI.btnPrimary} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
        >
          <Play className="w-3.5 h-3.5 fill-current shrink-0" />
          <span className="truncate">{hi ? 'खेलें' : 'PLAY'}</span>
        </button>

        <button
          type="button"
          data-start="true"
          data-testid="menu-continue-btn"
          onClick={onContinue}
          className={`${UI.btnSecondary} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
        >
          <RotateCw className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
          <span className="truncate">{hi ? 'जारी रखें' : 'RESUME'}</span>
        </button>

        <button
          type="button"
          data-testid="menu-modes-btn"
          onClick={onOpenModes}
          className={`${UI.btnSecondary} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
        >
          <Grid className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
          <span className="truncate">{hi ? 'मोड्स' : 'MODES'}</span>
        </button>

        <button
          type="button"
          data-testid="menu-settings-btn"
          onClick={onOpenSettings}
          className={`${UI.btnSecondary} w-full px-1.5 sm:px-3 text-xs sm:text-sm`}
        >
          <Settings className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
          <span className="truncate">{hi ? 'सेटिंग्स' : 'SETTINGS'}</span>
        </button>
      </nav>
    </main>
  );
};
