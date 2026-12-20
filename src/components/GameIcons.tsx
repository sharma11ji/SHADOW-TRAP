import React from 'react';
import type { SkinDef } from '../game/types';

export function HeartIcon({ full }: { full: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path
        d="M12 21.2C11.5 21.2 3.2 15.6 3.2 8.9C3.2 5.7 5.6 3.4 8.5 3.4C10.2 3.4 11.4 4.3 12 5.5C12.6 4.3 13.8 3.4 15.5 3.4C18.4 3.4 20.8 5.7 20.8 8.9C20.8 15.6 12.5 21.2 12 21.2Z"
        fill={full ? '#E11D48' : '#131C24'}
        stroke="#070B10"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {full ? (
        <path
          d="M7.6 6.4C6.5 6.8 5.8 7.8 5.8 9"
          stroke="#FDA4AF"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <path
          d="M9 10L12 13L15 9.5"
          stroke="#334155"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )}
    </svg>
  );
}

export function KeyIcon({ collected }: { collected: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <circle
        cx="7.5"
        cy="12"
        r="4.5"
        fill={collected ? '#FACC15' : '#131C24'}
        stroke="#070B10"
        strokeWidth="2"
      />
      <circle cx="7.5" cy="12" r="1.6" fill="#070B10" />
      <path
        d="M12 12H21M17.5 12V16M20.5 12V15"
        stroke={collected ? '#FACC15' : '#475569'}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CoinIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#F59E0B" stroke="#070B10" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="6" fill="#FBBF24" />
      <path d="M9.5 8.5C10.5 7.7 12.2 7.6 13.5 8.2" stroke="#FEF3C7" strokeWidth="1.7" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function GemIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
      <polygon
        points="12,2.5 20,9.5 12,21.5 4,9.5"
        fill="#38BDF8"
        stroke="#070B10"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <polygon points="12,5 16.5,9.5 12,13 7.5,9.5" fill="#E0F2FE" />
    </svg>
  );
}

export function StarIcon({ filled, className = 'w-4 h-4' }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
      <path
        d="M12 2.6L14.9 8.5L21.4 9.4L16.7 14L17.8 20.5L12 17.4L6.2 20.5L7.3 14L2.6 9.4L9.1 8.5L12 2.6Z"
        fill={filled ? '#FACC15' : '#13202B'}
        stroke={filled ? '#070B10' : '#334E60'}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShadowEyeIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        d="M2.5 12C5 7.5 8.2 5.5 12 5.5C15.8 5.5 19 7.5 21.5 12C19 16.5 15.8 18.5 12 18.5C8.2 18.5 5 16.5 2.5 12Z"
        fill={active ? '#190814' : '#111A22'}
        stroke={active ? '#FB7185' : '#64748B'}
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="3.4" fill={active ? '#F43F5E' : '#475569'} />
      {active && <circle cx="13" cy="11" r="1.1" fill="#FFFFFF" />}
    </svg>
  );
}

export function SkinPortrait({ skin, size = 76 }: { skin: SkinDef; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true" className="shrink-0">
      <defs>
        <radialGradient id={`glow-${skin.id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.lanternColor} stopOpacity="0.32" />
          <stop offset="100%" stopColor={skin.lanternColor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="44" cy="42" r="34" fill={`url(#glow-${skin.id})`} />
      {/* Flowing scarf */}
      <path
        d="M36 40 C24 41 18 45 11 49"
        stroke="#070B10"
        strokeWidth="8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M36 40 C24 41 18 45 11 49"
        stroke={skin.scarfColor}
        strokeWidth="4.6"
        strokeLinecap="round"
        fill="none"
      />
      {/* Boots */}
      <path d="M34 58 L31 70 M45 58 L48 70" stroke="#070B10" strokeWidth="6" strokeLinecap="round" />
      {/* Cloak torso */}
      <path
        d="M25 60 L29 36 L50 36 L54 60 Q40 65 25 60 Z"
        fill={skin.cloakColor}
        stroke="#070B10"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M27 58 L31 38 L39 38 L36 59 Z" fill={skin.cloakShade} />
      {/* Hood */}
      <path
        d="M27 38 Q24 14 41 13 Q56 16 53 38 Z"
        fill={skin.cloakColor}
        stroke="#070B10"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Shadow face & eyes */}
      <ellipse
        cx="44"
        cy="29"
        rx="7"
        ry="8"
        fill={skin.crestStyle === 'mask' ? '#EDE9FE' : '#0A1016'}
      />
      <circle
        cx="46.5"
        cy="28.5"
        r="2.5"
        fill={skin.crestStyle === 'mask' ? '#7E22CE' : skin.eyeGlow}
      />
      {/* Distinct Character Crest */}
      {skin.crestStyle === 'ronin_hat' && (
        <path
          d="M14 22 L40 6 L66 22 Q40 27 14 22 Z"
          fill="#B45309"
          stroke="#070B10"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
      )}
      {skin.crestStyle === 'horned_helm' && (
        <path
          d="M32 16 L22 5 M48 16 L58 5"
          stroke="#5EEAD4"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      )}
      {skin.crestStyle === 'halo_crown' && (
        <ellipse
          cx="40"
          cy="8"
          rx="14"
          ry="4.2"
          fill="none"
          stroke="#FDE047"
          strokeWidth="2.8"
        />
      )}
      {skin.crestStyle === 'void_crown' && (
        <path
          d="M27 17 L32 6 L40 13 L48 6 L53 17 Z"
          fill="#E879F9"
          stroke="#070B10"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {/* Held lantern */}
      <rect
        x="53"
        y="38"
        width="10"
        height="14"
        rx="2.5"
        fill={skin.lanternColor}
        stroke="#070B10"
        strokeWidth="2.4"
      />
      <rect x="56.5" y="42" width="3" height="6" rx="1" fill="#FFFFFF" />
    </svg>
  );
}

export function TitleCrestSvg({ subtitle }: { subtitle: string }) {
  return (
    <div className="flex flex-col items-start">
      <MinimalTitleLogoSvg />
      {subtitle ? (
        <p className="mt-1.5 text-sm text-[#94A3B8] max-w-sm leading-relaxed">{subtitle}</p>
      ) : null}
    </div>
  );
}

export function MinimalTitleLogoSvg({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className="inline-flex flex-col items-center select-none">
      <svg
        viewBox="0 0 260 56"
        className={
          className
            ? `${className} h-auto`
            : compact
              ? 'w-[170px] sm:w-[200px] h-auto'
              : 'w-[190px] sm:w-[230px] h-auto'
        }
        role="img"
        aria-label="SHADOW TRAP"
      >
        <g transform="translate(130, 10)">
          <line x1="-54" y1="0" x2="-12" y2="0" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
          <line x1="12" y1="0" x2="54" y2="0" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
          <polygon points="0,-6 6,0 0,6 -6,0" fill="#8B5CF6" />
          <circle cx="0" cy="0" r="1.8" fill="#38BDF8" />
        </g>
        <text
          x="130"
          y="42"
          textAnchor="middle"
          className="font-display"
          fontSize="24"
          fontWeight="700"
          letterSpacing="5.5"
          fill="#F8FAFC"
        >
          SHADOW TRAP
        </text>
      </svg>
    </div>
  );
}

export function WeaponBladeThumb({
  id,
  bladeColor,
  bladeGlow,
  hiltColor,
  className = 'w-24 h-10',
}: {
  id: string;
  bladeColor: string;
  bladeGlow: string;
  hiltColor: string;
  className?: string;
}) {
  const isScythe = id === 'void_reaper';
  const isKatana = id === 'eclipse_katana';
  const isGreatsword =
    id === 'flame_sword' || id === 'legendary_shadow_blade' || id === 'dawnbreaker';

  return (
    <svg viewBox="0 0 110 44" className={`${className} shrink-0`} aria-hidden="true">
      <defs>
        <linearGradient id={`shop-blade-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={bladeColor} />
          <stop offset="72%" stopColor={bladeGlow} />
          <stop offset="100%" stopColor="#F8FAFC" />
        </linearGradient>
      </defs>
      <rect x="7" y="19" width="15" height="6" rx="2" fill="#1E293B" stroke="#09090F" strokeWidth="1.5" />
      <circle cx="7" cy="22" r="3.4" fill={hiltColor} stroke="#09090F" strokeWidth="1.4" />
      <path
        d="M21 13 L27 16 L27 28 L21 31 L19 22 Z"
        fill={hiltColor}
        stroke="#09090F"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {isScythe ? (
        <path
          d="M26 20 L82 18 Q98 18 104 34 Q89 27 76 26 L26 25 Z"
          fill={`url(#shop-blade-${id})`}
          stroke="#09090F"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : isKatana ? (
        <path
          d="M26 20 Q68 18 104 14 L98 22 Q65 24 26 24 Z"
          fill={`url(#shop-blade-${id})`}
          stroke="#09090F"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      ) : isGreatsword ? (
        <path
          d="M26 15 L86 15 L104 22 L86 29 L26 29 Z"
          fill={`url(#shop-blade-${id})`}
          stroke="#09090F"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M26 17 L88 17 L103 22 L88 27 L26 27 Z"
          fill={`url(#shop-blade-${id})`}
          stroke="#09090F"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
      <line
        x1="31"
        y1="22"
        x2="80"
        y2="22"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AnimatedHeroShowcase({
  skin,
  bladeColor,
  bladeGlow,
  hiltColor,
}: {
  skin: SkinDef;
  bladeColor: string;
  bladeGlow: string;
  hiltColor: string;
}) {
  return (
    <div
      className="relative flex flex-col items-center justify-center pointer-events-none select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 220 220"
        className="w-[155px] h-[155px] sm:w-[215px] sm:h-[215px] md:w-[240px] md:h-[240px] overflow-visible"
      >
        <defs>
          <radialGradient id="hero-ambient-aura" cx="50%" cy="46%" r="48%">
            <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#09090F" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hero-lantern-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={skin.lanternColor} stopOpacity="0.48" />
            <stop offset="100%" stopColor={skin.lanternColor} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hero-blade-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={bladeColor} />
            <stop offset="75%" stopColor={bladeGlow} />
            <stop offset="100%" stopColor="#F8FAFC" />
          </linearGradient>
        </defs>

        {/* Ground Shadow Silhouette */}
        <ellipse cx="110" cy="192" rx="54" ry="10" fill="rgba(5,5,10,0.72)" />
        <ellipse cx="110" cy="192" rx="34" ry="5" fill="rgba(124,58,237,0.22)" />

        {/* Subtle Atmospheric Rim Aura */}
        <circle cx="110" cy="106" r="88" fill="url(#hero-ambient-aura)" />

        {/* Animated Floating Hero */}
        <g className="animate-hero-float">
          {/* Flowing Scarf */}
          <g className="animate-scarf-wave">
            <path
              d="M96 98 C70 99 54 110 34 118 C48 122 68 118 92 108 Z"
              fill={skin.scarfColor}
              stroke="#09090F"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <path
              d="M92 104 C70 112 56 124 42 132"
              stroke="#09090F"
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M92 104 C70 112 56 124 42 132"
              stroke={skin.scarfColor}
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* Equipped Sword angled behind back/shoulder */}
          <g transform="translate(110, 114) rotate(-32)">
            <rect x="-4" y="8" width="8" height="24" rx="2.5" fill="#1E293B" stroke="#09090F" strokeWidth="2.5" />
            <rect x="-13" y="4" width="26" height="6" rx="2.5" fill={hiltColor} stroke="#09090F" strokeWidth="2.2" />
            <path
              d="M-5 4 L-6 -64 L0 -80 L6 -64 L5 4 Z"
              fill="url(#hero-blade-grad)"
              stroke="#09090F"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <line x1="0" y1="-6" x2="0" y2="-64" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.6" />
          </g>

          {/* Legs & Boots */}
          <path d="M96 146 L90 178" stroke="#09090F" strokeWidth="12" strokeLinecap="round" />
          <path d="M122 146 L128 178" stroke="#09090F" strokeWidth="12" strokeLinecap="round" />
          <path d="M96 146 L90 176" stroke="#1E2235" strokeWidth="6" strokeLinecap="round" />
          <path d="M122 146 L128 176" stroke="#1E2235" strokeWidth="6" strokeLinecap="round" />

          {/* Tapered Dark-Fantasy Cloak */}
          <path
            d="M72 152 L84 90 L136 90 L148 152 Q110 164 72 152 Z"
            fill={skin.cloakColor}
            stroke="#09090F"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <path d="M77 149 L88 94 L109 94 L101 153 Z" fill={skin.cloakShade} />
          {/* Tunic Belt Accent */}
          <path d="M84 128 Q110 134 136 128" stroke={skin.scarfColor} strokeWidth="3.5" fill="none" />

          {/* Hood */}
          <path
            d="M80 94 Q75 40 112 38 Q146 43 139 94 Z"
            fill={skin.cloakColor}
            stroke="#09090F"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />

          {/* Shadow Face & Glowing Eyes */}
          <ellipse
            cx="116"
            cy="72"
            rx="15"
            ry="17"
            fill={skin.crestStyle === 'mask' ? '#EDE9FE' : '#09090F'}
          />
          <circle
            cx="112"
            cy="71"
            r="3.2"
            fill={skin.crestStyle === 'mask' ? '#7C3AED' : skin.eyeGlow}
          />
          <circle
            cx="124"
            cy="71"
            r="3.2"
            fill={skin.crestStyle === 'mask' ? '#7C3AED' : skin.eyeGlow}
          />

          {/* Hero Crest Details */}
          {skin.crestStyle === 'ronin_hat' && (
            <path
              d="M58 58 L110 26 L162 58 Q110 68 58 58 Z"
              fill="#92400E"
              stroke="#09090F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          )}
          {skin.crestStyle === 'horned_helm' && (
            <path
              d="M92 44 L72 22 M128 44 L148 22"
              stroke="#38BDF8"
              strokeWidth="5"
              strokeLinecap="round"
            />
          )}
          {skin.crestStyle === 'halo_crown' && (
            <ellipse
              cx="110"
              cy="28"
              rx="28"
              ry="7"
              fill="none"
              stroke="#C4B5FD"
              strokeWidth="3.5"
            />
          )}
          {skin.crestStyle === 'void_crown' && (
            <path
              d="M84 44 L94 22 L110 36 L126 22 L136 44 Z"
              fill="#A855F7"
              stroke="#09090F"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          )}

          {/* Subtle Glowing Lantern */}
          <circle cx="152" cy="118" r="28" fill="url(#hero-lantern-aura)" className="animate-lantern-pulse" />
          <rect
            x="143"
            y="104"
            width="18"
            height="25"
            rx="4.5"
            fill={skin.lanternColor}
            stroke="#09090F"
            strokeWidth="3.5"
          />
          <rect x="149" y="110" width="6" height="12" rx="2" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
}

