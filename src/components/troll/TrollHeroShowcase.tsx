import React from 'react';

/**
 * Full-screen graph-paper notebook background drawn purely in CSS & SVG.
 * Uses the Troll Mode palette: paper #dde8ef, grid #c2d1db, ink #1b2a49, highlight #f6c000.
 */
export const TrollNotebookBackdrop: React.FC = () => (
  <div
    className="absolute inset-0 overflow-hidden pointer-events-none select-none"
    style={{
      backgroundColor: '#dde8ef',
      backgroundImage:
        'linear-gradient(to right, #c2d1db 1px, transparent 1px), linear-gradient(to bottom, #c2d1db 1px, transparent 1px)',
      backgroundSize: '26px 26px',
    }}
    aria-hidden="true"
  >
    {/* Subtle soft paper vignette so the center hero stands out cleanly */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, rgba(247,251,253,0.48) 0%, rgba(221,232,239,0.12) 56%, rgba(27,42,73,0.18) 100%)',
      }}
    />

    {/* Classic notebook red vertical margin rule */}
    <div
      className="absolute top-0 bottom-0 w-[2px]"
      style={{ left: 'max(48px, 8%)', backgroundColor: 'rgba(224,36,94,0.28)' }}
    />

    {/* Subtle notebook punch holes along far left edge */}
    <div
      className="hidden sm:flex absolute left-3 top-0 bottom-0 flex-col justify-evenly pointer-events-none"
      aria-hidden="true"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-4 h-4 rounded-full border border-[#1b2a49]/20 bg-[#1b2a49]/10 shadow-inner"
        />
      ))}
    </div>

    {/* Subtle hand-drawn floor ledge & distant doodle props along the bottom horizon */}
    <svg
      viewBox="0 0 1200 180"
      preserveAspectRatio="none"
      className="absolute bottom-0 inset-x-0 w-full h-[22%] opacity-45"
      aria-hidden="true"
    >
      <path
        d="M0 108 L180 106 L340 109 L520 107 L760 109 L980 107 L1200 108 L1200 180 L0 180 Z"
        fill="#f7fbfd"
        stroke="#1b2a49"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <g stroke="rgba(27,42,73,0.14)" strokeWidth="2.5">
        {Array.from({ length: 42 }).map((_, idx) => (
          <line key={idx} x1={idx * 30 - 30} y1={180} x2={idx * 30 + 30} y2={112} />
        ))}
      </g>
    </svg>

    {/* Subtle distant danger spikes & shy green exit door silhouette far to the right */}
    <svg
      viewBox="0 0 160 110"
      className="hidden sm:block absolute right-[10%] bottom-[9%] w-[120px] h-auto opacity-30"
      aria-hidden="true"
    >
      <path
        d="M8 92 L18 68 L28 92 L38 68 L48 92"
        fill="#e0245e"
        stroke="#1b2a49"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M94 92 L94 42 Q115 16 136 42 L136 92 Z"
        fill="#2bb673"
        stroke="#1b2a49"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="127" cy="68" r="3.5" fill="#f6c000" stroke="#1b2a49" strokeWidth="1.8" />
    </svg>
  </div>
);

/**
 * Centered notebook-ink title logo matching MinimalTitleLogoSvg's exact 260x56 viewBox & rhythm.
 */
export const TrollTitleLogoSvg: React.FC<{ className?: string }> = ({ className }) => (
  <div className="inline-flex flex-col items-center select-none">
    <svg
      viewBox="0 0 300 56"
      className={className ? `${className} h-auto` : 'w-[190px] sm:w-[230px] h-auto'}
      role="img"
      aria-label="TROLL PLATFORMER"
    >
      <g transform="translate(150, 10)">
        <line x1="-68" y1="0" x2="-14" y2="0" stroke="rgba(27,42,73,0.38)" strokeWidth="1.5" />
        <line x1="14" y1="0" x2="68" y2="0" stroke="rgba(27,42,73,0.38)" strokeWidth="1.5" />
        <polygon points="0,-6 6,0 0,6 -6,0" fill="#e0245e" stroke="#1b2a49" strokeWidth="1.2" />
        <circle cx="0" cy="0" r="1.8" fill="#f6c000" />
      </g>
      <text
        x="150"
        y="41"
        textAnchor="middle"
        className="font-display"
        fontSize="22"
        fontWeight="800"
        letterSpacing="3.2"
        fill="#1b2a49"
      >
        TROLL PLATFORMER
      </text>
    </svg>
  </div>
);

/**
 * Large, detailed showcase of the EXACT character controlled inside Troll Mode levels:
 * dark-ink rounded capsule body, bright expressive blinking eyes, yellow scarf stripe,
 * tiny ink feet, gentle float animation, and ground shadow — matching AnimatedHeroShowcase scale.
 */
export const TrollHeroShowcase: React.FC = () => (
  <div
    className="relative flex flex-col items-center justify-center pointer-events-none select-none"
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 220 220"
      className="w-[155px] h-[155px] sm:w-[215px] sm:h-[215px] md:w-[240px] md:h-[240px] overflow-visible"
    >
      <defs>
        <radialGradient id="troll-hero-paper-halo" cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor="#f6c000" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#2bb673" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#dde8ef" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="troll-body-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1b2a49" />
          <stop offset="55%" stopColor="#111b33" />
          <stop offset="100%" stopColor="#0a1122" />
        </linearGradient>
      </defs>

      {/* Ground Shadow matching Page 1 */}
      <ellipse cx="110" cy="192" rx="52" ry="10" fill="rgba(27,42,73,0.28)" />
      <ellipse cx="110" cy="192" rx="30" ry="4.5" fill="rgba(27,42,73,0.22)" />

      {/* Subtle warm paper highlight behind character */}
      <circle cx="110" cy="108" r="84" fill="url(#troll-hero-paper-halo)" />

      {/* Gentle Floating Character (same animate-hero-float as Page 1) */}
      <g className="animate-hero-float">
        {/* Little cheeky ink feet */}
        <circle cx="88" cy="168" r="11" fill="#0d1528" stroke="#080d1a" strokeWidth="3" />
        <circle cx="132" cy="168" r="11" fill="#0d1528" stroke="#080d1a" strokeWidth="3" />
        <ellipse cx="86" cy="164" rx="4" ry="2.2" fill="rgba(247,251,253,0.2)" />
        <ellipse cx="130" cy="164" rx="4" ry="2.2" fill="rgba(247,251,253,0.2)" />

        {/* Flowing yellow scarf tail waving behind */}
        <g className="animate-scarf-wave">
          <path
            d="M72 126 C50 128 38 136 28 144 C42 146 58 141 72 135 Z"
            fill="#f6c000"
            stroke="#0e172a"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M68 133 C52 139 43 148 36 155"
            stroke="#0e172a"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M68 133 C52 139 43 148 36 155"
            stroke="#f6c000"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* Main Troll Capsule Body (faithful oversized version of in-game 22x28 silhouette) */}
        <path
          d="M64 156 L64 98 Q64 46 110 46 Q156 46 156 98 L156 156 Q156 170 140 170 L80 170 Q64 170 64 156 Z"
          fill="url(#troll-body-grad)"
          stroke="#080d1a"
          strokeWidth="5"
          strokeLinejoin="round"
        />

        {/* Crisp inner rim highlight on top-left curve for hand-inked depth */}
        <path
          d="M76 98 Q76 58 110 56"
          stroke="rgba(247,251,253,0.22)"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />

        {/* Signature Yellow Scarf Band */}
        <rect
          x="65"
          y="128"
          width="90"
          height="13"
          rx="4"
          fill="#f6c000"
          stroke="#0e172a"
          strokeWidth="3.2"
        />
        <line
          x1="71"
          y1="132"
          x2="147"
          y2="132"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Small cheeky red stitch mark on upper right */}
        <path
          d="M132 68 L142 74 M140 66 L134 76"
          stroke="#e0245e"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Expressive Blinking Eyes looking slightly right */}
        <g className="animate-troll-blink" style={{ transformOrigin: '110px 92px' }}>
          {/* Left eye */}
          <circle cx="94" cy="92" r="16" fill="#f7fbfd" stroke="#080d1a" strokeWidth="3.5" />
          <circle cx="99" cy="93" r="7.2" fill="#0d1528" />
          <circle cx="101.5" cy="90" r="2.4" fill="#f7fbfd" />

          {/* Right eye */}
          <circle cx="129" cy="92" r="16" fill="#f7fbfd" stroke="#080d1a" strokeWidth="3.5" />
          <circle cx="134" cy="93" r="7.2" fill="#0d1528" />
          <circle cx="136.5" cy="90" r="2.4" fill="#f7fbfd" />
        </g>

        {/* Slight mischievous raised brow accent */}
        <path
          d="M80 73 Q92 67 104 71"
          stroke="#f6c000"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />
        <path
          d="M118 71 Q130 65 142 72"
          stroke="#f6c000"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />
      </g>
    </svg>
  </div>
);
