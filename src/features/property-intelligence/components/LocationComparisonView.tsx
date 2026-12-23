import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CityMarketSnapshot, LocalityMetrics } from '../types';
import { formatInrCompact, formatInrFull } from '../engine/calculations';
import { InfoTooltip } from './InfoTooltip';

type SortKey =
  | 'name'
  | 'avgPriceInr'
  | 'pricePerSqft'
  | 'rentalYieldPct'
  | 'connectivityScore'
  | 'amenitiesScore'
  | 'historicalCagr5Y';

interface LocationComparisonViewProps {
  city: CityMarketSnapshot;
  localities: LocalityMetrics[];
}

export const LocationComparisonView: React.FC<LocationComparisonViewProps> = ({
  city,
  localities,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => localities.map((l) => l.id));
  const [sortKey, setSortKey] = useState<SortKey>('pricePerSqft');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [focusedId, setFocusedId] = useState<string | null>(() => localities[0]?.id ?? null);

  useEffect(() => {
    setSelectedIds(localities.map((l) => l.id));
    setFocusedId(localities[0]?.id ?? null);
  }, [city.id, localities]);

  const toggleLocality = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length <= 2 ? prev : prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const activeLocalities = useMemo(() => {
    const filtered = localities.filter((l) => selectedIds.includes(l.id));
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [localities, selectedIds, sortKey, sortDir]);

  const focusedLocality =
    activeLocalities.find((l) => l.id === focusedId) ?? activeLocalities[0] ?? null;

  const chartData = useMemo(
    () =>
      activeLocalities.map((l) => ({
        name:
          l.name === 'Electronic City'
            ? 'Elec. City'
            : l.name === 'Sarjapur Road'
              ? 'Sarjapur Rd'
              : l.name === 'Greater Noida West'
                ? 'Gr. Noida W.'
                : l.name === 'Dwarka Expressway'
                  ? 'Dwarka Exp.'
                  : l.name.length > 14
                    ? `${l.name.slice(0, 12).trim()}…`
                    : l.name,
        fullName: l.name,
        Connectivity: l.connectivityScore,
        Amenities: l.amenitiesScore,
        Livability: l.livabilityScore,
      })),
    [activeLocalities],
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#14191F] tracking-tight leading-tight">
          Location-wise Price Comparison
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Compare {city.name} micro-markets side by side on pricing, rental yield, connectivity, and amenities
        </p>
      </div>

      {/* Multi-select locality buttons */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Select localities to compare">
        {localities.map((loc) => {
          const selected = selectedIds.includes(loc.id);
          return (
            <button
              key={loc.id}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleLocality(loc.id)}
              className={`min-h-[40px] px-3.5 rounded-lg border text-[13px] font-medium transition-colors cursor-pointer ${
                selected
                  ? 'bg-[#0F5C4D] border-[#0F5C4D] text-white'
                  : 'bg-white border-[#D6DBD3] text-[#475569] hover:border-[#0F5C4D] hover:text-[#14191F]'
              }`}
            >
              {loc.name}
            </button>
          );
        })}
        <span className="text-[12px] text-[#64748B] ml-1">
          Select at least 2 areas
        </span>
      </div>

      {/* Sortable Comparison Table */}
      <section className="bg-white border border-[#E2E5DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px] min-w-[740px]">
            <thead>
              <tr className="border-b border-[#EAECE7] bg-[#FAFAF8] text-[12px] text-[#64748B] font-medium">
                {(
                  [
                    ['name', 'Locality', 'left'],
                    ['avgPriceInr', 'Avg Ticket', 'right'],
                    ['pricePerSqft', 'Price / sq.ft.', 'right'],
                    ['rentalYieldPct', 'Rental Yield', 'right'],
                    ['connectivityScore', 'Connectivity', 'right'],
                    ['amenitiesScore', 'Amenities', 'right'],
                    ['historicalCagr5Y', '5Y CAGR', 'right'],
                  ] as Array<[SortKey, string, 'left' | 'right']>
                ).map(([key, label, align]) => (
                  <th
                    key={key}
                    className={`py-3 px-4 ${align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(key)}
                      className={`inline-flex items-center gap-1 hover:text-[#14191F] cursor-pointer ${
                        sortKey === key ? 'text-[#0F5C4D] font-semibold' : ''
                      }`}
                    >
                      <span>{label}</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                    {key === 'rentalYieldPct' && (
                      <InfoTooltip
                        term="Gross Rental Yield"
                        explanation="Annualized rent divided by avg ticket price. Higher yields cushion mortgage carrying costs."
                      />
                    )}
                    {key === 'historicalCagr5Y' && (
                      <InfoTooltip
                        term="CAGR"
                        explanation="Compound Annual Growth Rate: smoothed yearly growth percentage over the past 5 years."
                      />
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeLocalities.map((loc) => {
                const isFocused = focusedLocality?.id === loc.id;
                return (
                  <tr
                    key={loc.id}
                    onClick={() => setFocusedId(loc.id)}
                    className={`border-b last:border-b-0 border-[#F0F2EE] cursor-pointer transition-colors ${
                      isFocused ? 'bg-[#F0F7F5]' : 'hover:bg-[#FAFAF8]'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#14191F]">{loc.name}</div>
                      <div className="text-[12px] text-[#64748B]">{loc.corridor}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#14191F]">
                      {formatInrCompact(loc.avgPriceInr)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-[#14191F]">
                      {formatInrFull(loc.pricePerSqft)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0F5C4D] font-medium">
                      {loc.rentalYieldPct.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#1D4E89]">
                      {loc.connectivityScore}/100
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#475569]">
                      {loc.amenitiesScore}/100
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#14191F]">
                      {loc.historicalCagr5Y.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Split: Grouped Bar Chart + Schematic Corridor Map */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-[#14191F]">
              Infrastructure & Livability Scores
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Indexed out of 100 across transit access, schools/retail, and livability
            </p>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="name"
                  interval={0}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: '1px solid #E2E5DF', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Connectivity" fill="#1D4E89" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Amenities" fill="#0F5C4D" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Livability" fill="#B45309" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-[#E2E5DF] rounded-xl p-5 flex flex-col">
          <div className="mb-3">
            <h3 className="text-[15px] font-semibold text-[#14191F]">
              Schematic Corridor Map
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Tap a node to inspect pricing & rental context (illustrative coordinates)
            </p>
          </div>
          <div className="flex-1 min-h-[220px] rounded-lg bg-[#F4F6F2] border border-[#E2E5DF] overflow-hidden">
            <svg viewBox="0 0 160 100" className="w-full h-full max-h-[245px]" role="img" aria-label={`${city.name} locality map`}>
              {/* Subtle reference grid & transit spine */}
              <g stroke="#DCE1D8" strokeWidth="0.4">
                <line x1="32" y1="0" x2="32" y2="100" />
                <line x1="64" y1="0" x2="64" y2="100" />
                <line x1="96" y1="0" x2="96" y2="100" />
                <line x1="128" y1="0" x2="128" y2="100" />
                <line x1="0" y1="25" x2="160" y2="25" />
                <line x1="0" y1="50" x2="160" y2="50" />
                <line x1="0" y1="75" x2="160" y2="75" />
              </g>
              <circle cx="80" cy="50" r="28" fill="none" stroke="#CBD5E1" strokeWidth="0.55" strokeDasharray="1.8 1.8" />
              {activeLocalities.map((loc) => {
                const isSelected = focusedLocality?.id === loc.id;
                const radius = Math.max(3.0, Math.min(4.8, loc.rentalYieldPct * 0.92));
                const cx = 18 + loc.mapX * 1.24;
                const cy = 10 + loc.mapY * 0.8;
                const shortName = loc.name.split('·')[0].trim();
                const placeRight = loc.mapX >= 58 && loc.mapX < 84;
                const labelX = placeRight
                  ? cx + (isSelected ? radius + 3.2 : radius + 2.2)
                  : cx - (isSelected ? radius + 3.2 : radius + 2.2);
                const anchor = placeRight ? 'start' : 'end';
                return (
                  <g
                    key={loc.id}
                    className="cursor-pointer"
                    onClick={() => setFocusedId(loc.id)}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? radius + 1.5 : radius}
                      fill={isSelected ? '#0F5C4D' : '#1D4E89'}
                      fillOpacity={isSelected ? 0.95 : 0.8}
                      stroke="#FFFFFF"
                      strokeWidth={isSelected ? 1.1 : 0.7}
                    />
                    <text
                      x={labelX}
                      y={cy + 1.2}
                      textAnchor={anchor}
                      fontSize="3.6"
                      fontWeight={isSelected ? 700 : 500}
                      fill="#14191F"
                      stroke="#F4F6F2"
                      strokeWidth="1.4"
                      paintOrder="stroke"
                    >
                      {shortName}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          {focusedLocality && (
            <div className="mt-3 pt-3 border-t border-[#EAECE7] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px]">
              <div className="min-w-0">
                <div className="font-semibold text-[#14191F]">{focusedLocality.name}</div>
                <div className="text-[12px] text-[#64748B] mt-0.5 leading-snug">{focusedLocality.notes}</div>
              </div>
              <div className="font-mono tabular-nums text-[#0F5C4D] font-semibold shrink-0">
                {formatInrFull(focusedLocality.pricePerSqft)} / sq.ft.
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
