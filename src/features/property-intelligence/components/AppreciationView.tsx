import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CityMarketSnapshot, LocalityMetrics, ScenarioId } from '../types';
import {
  computeAppreciationProjection,
  formatInrCompact,
  formatInrFull,
} from '../engine/calculations';
import { InfoTooltip } from './InfoTooltip';

interface AppreciationViewProps {
  city: CityMarketSnapshot;
  localities: LocalityMetrics[];
}

export const AppreciationView: React.FC<AppreciationViewProps> = ({ city, localities }) => {
  const [localityId, setLocalityId] = useState<string>(() => localities[0]?.id ?? '');
  const [scenario, setScenario] = useState<ScenarioId>('base');
  const [customRate, setCustomRate] = useState<number | null>(null);

  useEffect(() => {
    setLocalityId(localities[0]?.id ?? '');
    setCustomRate(null);
  }, [city.id, localities]);

  const locality = localities.find((l) => l.id === localityId) ?? localities[0];

  const projection = useMemo(() => {
    if (!locality) return null;
    return computeAppreciationProjection(locality, scenario, customRate ?? undefined);
  }, [locality, scenario, customRate]);

  if (!locality || !projection) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#14191F] tracking-tight leading-tight">
          Property Appreciation Analysis
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Historical trajectory and 1, 3, 5, and 10-year CAGR forecasts across growth scenarios
        </p>
      </div>

      {/* Controls row */}
      <div className="bg-white border border-[#E2E5DF] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label htmlFor="pi-app-loc" className="block text-[12px] font-medium text-[#475569] mb-1.5">
            Select Locality
          </label>
          <select
            id="pi-app-loc"
            value={locality.id}
            onChange={(e) => {
              setLocalityId(e.target.value);
              setCustomRate(null);
            }}
            className="w-full min-h-[42px] rounded-lg border border-[#D6DBD3] bg-white px-3 text-[13px] font-medium text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
          >
            {localities.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.corridor})
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-[12px] font-medium text-[#475569] mb-1.5">
            Growth Scenario
          </span>
          <div className="grid grid-cols-3 p-1 rounded-lg bg-[#EAECE7]" role="group" aria-label="Growth scenario">
            {(
              [
                ['conservative', 'Low'],
                ['base', 'Base'],
                ['bullish', 'High'],
              ] as const
            ).map(([id, label]) => {
              const active = scenario === id && customRate === null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setScenario(id);
                    setCustomRate(null);
                  }}
                  className={`min-h-[34px] rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                    active ? 'bg-white text-[#14191F] shadow-sm' : 'text-[#475569] hover:text-[#14191F]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[12px] font-medium text-[#475569] mb-1.5">
            <label htmlFor="pi-custom-cagr" className="inline-flex items-center">
              Annual Growth Assumption
              <InfoTooltip
                term="CAGR"
                explanation="Compound Annual Growth Rate models smooth annual compounding over each horizon. Adjust this slider to stress-test returns."
              />
            </label>
            <span className="font-mono font-semibold text-[#0F5C4D] tabular-nums">
              {projection.annualRatePct.toFixed(1)}% / yr
            </span>
          </div>
          <input
            id="pi-custom-cagr"
            type="range"
            min={-2}
            max={18}
            step={0.5}
            value={projection.annualRatePct}
            onChange={(e) => setCustomRate(Number(e.target.value))}
            className="w-full accent-[#0F5C4D] cursor-pointer"
          />
        </div>
      </div>

      {/* 1, 3, 5, 10 Year Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {projection.horizons.map((h) => (
          <div key={h.horizonYears} className="bg-white border border-[#E2E5DF] rounded-xl p-5">
            <div className="flex items-center justify-between text-[12px] text-[#64748B]">
              <span className="font-medium">{h.horizonYears}-Year Outlook</span>
              <span className="font-mono tabular-nums text-[#0F5C4D] font-semibold">
                {h.cagrPct.toFixed(1)}% CAGR
              </span>
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
              {formatInrCompact(h.projectedTicketInr)}
            </div>
            <div className="mt-1.5 text-[12px] text-[#475569] tabular-nums">
              {formatInrFull(h.projectedPricePerSqft)} / sq.ft.
              <span aria-hidden="true" className="mx-1.5">·</span>
              +{h.totalReturnPct}% total
            </div>
          </div>
        ))}
      </div>

      {/* Historical + Projected Chart */}
      <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-[#14191F]">
              {locality.name}: Historical vs 10-Year Projection
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              5Y realized CAGR {locality.historicalCagr5Y.toFixed(1)}% · Base unit size {locality.avgSizeSqft.toLocaleString('en-IN')} sq.ft.
            </p>
          </div>
        </div>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={projection.timeline} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis
                dataKey="year"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${(Number(v) / 1000).toFixed(0)}k`}
              />
              <Tooltip
                contentStyle={{ borderRadius: 10, border: '1px solid #E2E5DF', fontSize: 12 }}
                formatter={(value, name) => [
                  `₹${Number(value).toLocaleString('en-IN')} / sq.ft.`,
                  name === 'historicalPsf'
                    ? 'Historical'
                    : name === 'projectedPsf'
                      ? 'Selected Forecast'
                      : name === 'bullishPsf'
                        ? 'High Case'
                        : 'Low Case',
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: 12 }}
                formatter={(value) =>
                  value === 'historicalPsf'
                    ? 'Historical'
                    : value === 'projectedPsf'
                      ? 'Selected Forecast'
                      : value === 'bullishPsf'
                        ? 'High Case'
                        : 'Low Case'
                }
              />
              <Line
                type="monotone"
                dataKey="historicalPsf"
                stroke="#14191F"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#14191F' }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="bullishPsf"
                stroke="#1D4E89"
                strokeWidth={1.6}
                strokeDasharray="4 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="projectedPsf"
                stroke="#0F5C4D"
                strokeWidth={2.5}
                dot={{ r: 2.5, fill: '#0F5C4D' }}
              />
              <Line
                type="monotone"
                dataKey="conservativePsf"
                stroke="#B45309"
                strokeWidth={1.6}
                strokeDasharray="4 4"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Horizon Breakdown Table */}
      <section className="bg-white border border-[#E2E5DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px] min-w-[600px]">
            <thead>
              <tr className="border-b border-[#EAECE7] bg-[#FAFAF8] text-[12px] text-[#64748B] font-medium">
                <th className="py-3 px-5">Horizon</th>
                <th className="py-3 px-5 text-right">Projected ₹/sq.ft.</th>
                <th className="py-3 px-5 text-right">Est. Value ({locality.avgSizeSqft} sq.ft.)</th>
                <th className="py-3 px-5 text-right">Estimated Gain</th>
                <th className="py-3 px-5 text-right">CAGR</th>
              </tr>
            </thead>
            <tbody>
              {projection.horizons.map((h) => (
                <tr key={h.horizonYears} className="border-b last:border-b-0 border-[#F0F2EE]">
                  <td className="py-3.5 px-5 font-semibold text-[#14191F]">{h.horizonYears} Year{h.horizonYears > 1 ? 's' : ''}</td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#14191F]">
                    {formatInrFull(h.projectedPricePerSqft)}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums font-medium text-[#14191F]">
                    {formatInrCompact(h.projectedTicketInr)}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#0F5C4D] font-medium">
                    {formatInrCompact(h.absoluteGainInr)} ({h.totalReturnPct >= 0 ? '+' : ''}
                    {h.totalReturnPct}%)
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#475569]">
                    {h.cagrPct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
