import React from 'react';
import { formatINR } from '../../game/realty/engine';
import type { Listing, Locality } from '../../game/realty/types';

interface SparkChartProps {
  title: string;
  latestLabel: string;
  values: number[];
  color: string;
  isCurrency?: boolean;
}

export const SparkChart: React.FC<SparkChartProps> = ({
  title,
  latestLabel,
  values,
  color,
  isCurrency = false,
}) => {
  const w = 360;
  const h = 96;
  const padX = 10;
  const padY = 12;
  const safeVals = values.length >= 2 ? values : [values[0] ?? 1, values[0] ?? 1];
  const min = Math.min(...safeVals);
  const max = Math.max(...safeVals);
  const span = Math.max(isCurrency ? 100000 : 0.05, max - min);

  const pts = safeVals.map((v, i) => {
    const x = padX + (i / (safeVals.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const firstX = padX;
  const lastX = w - padX;
  const areaPath = `M ${firstX},${h - padY} L ${pts.join(' L ')} L ${lastX},${h - padY} Z`;

  return (
    <div className="bg-white border border-[#d6dad4] rounded-xl p-3">
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className="text-[12px] font-semibold text-[#52606d]">{title}</span>
        <span className="text-[13px] font-bold tabular-nums" style={{ color }}>
          {latestLabel}
        </span>
      </div>
      <div className="rounded-lg bg-[#f8f9f7] border border-[#e6e9e3] overflow-hidden">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[88px] block" aria-label={title}>
          <path d={areaPath} fill={color} fillOpacity={0.12} />
          <polyline
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={pts.join(' ')}
          />
        </svg>
      </div>
      <div className="flex justify-between text-[11px] text-[#6b7783] mt-1 tabular-nums">
        <span>Min {isCurrency ? formatINR(min, true) : `${min.toFixed(2)}×`}</span>
        <span>Max {isCurrency ? formatINR(max, true) : `${max.toFixed(2)}×`}</span>
      </div>
    </div>
  );
};

interface CityMapProps {
  localities: Locality[];
  listings: Listing[];
  selectedId: string;
  onSelect: (locId: string) => void;
}

export const CityMapSvg: React.FC<CityMapProps> = ({
  localities,
  listings,
  selectedId,
  onSelect,
}) => {
  return (
    <div className="rounded-xl bg-[#e9f0ec] border border-[#cbd5cf] overflow-hidden">
      <svg
        viewBox="0 0 540 228"
        className="w-full h-auto block"
        role="img"
        aria-label="City locality map"
      >
        {/* Subtle river & arterial grid */}
        <path
          d="M 410,0 C 392,65 495,112 478,228 L 540,228 L 540,0 Z"
          fill="#cfe4ea"
        />
        <path
          d="M 0,132 Q 160,115 310,126 T 540,94"
          fill="none"
          stroke="#ffffff"
          strokeWidth={4}
          strokeOpacity={0.7}
        />
        <path
          d="M 185,0 Q 220,105 248,228"
          fill="none"
          stroke="#ffffff"
          strokeWidth={3.5}
          strokeOpacity={0.65}
        />
        <path
          d="M 32,208 L 285,180 L 460,55"
          fill="none"
          stroke="#b9c8bf"
          strokeWidth={2}
          strokeDasharray="6 5"
        />

        {localities.map((loc) => {
          const isSel = loc.id === selectedId;
          const deals = listings.filter((l) => l.localityId === loc.id).length;
          return (
            <g
              key={loc.id}
              transform={`translate(${loc.mapX}, ${loc.mapY})`}
              onClick={() => onSelect(loc.id)}
              className="cursor-pointer"
            >
              {loc.boomBoostMonths > 0 && (
                <circle r={30} fill="#15803d" fillOpacity={0.14} stroke="#15803d" strokeDasharray="3 3" />
              )}
              <rect
                x={-60}
                y={-22}
                width={120}
                height={44}
                rx={10}
                fill={isSel ? '#182026' : '#ffffff'}
                stroke={isSel ? '#0f766e' : loc.color}
                strokeWidth={isSel ? 2.5 : 1.75}
              />
              <circle cx={-46} cy={0} r={5} fill={loc.color} />
              <text
                x={-35}
                y={-2}
                fontSize={10.5}
                fontWeight={700}
                fill={isSel ? '#ffffff' : '#182026'}
              >
                {loc.name.length > 14 ? loc.name.slice(0, 13) + '…' : loc.name}
              </text>
              <text
                x={-35}
                y={12}
                fontSize={9.5}
                fill={isSel ? '#cbd5e1' : '#52606d'}
              >
                {deals} {deals === 1 ? 'deal' : 'deals'} · {Math.round(loc.demand * 100)}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
