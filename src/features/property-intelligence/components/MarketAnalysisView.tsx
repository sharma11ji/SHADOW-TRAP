import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CityMarketSnapshot } from '../types';
import { formatInrFull } from '../engine/calculations';
import { InfoTooltip } from './InfoTooltip';

interface MarketAnalysisViewProps {
  city: CityMarketSnapshot;
}

export const MarketAnalysisView: React.FC<MarketAnalysisViewProps> = ({ city }) => {
  const [range, setRange] = useState<'4q' | '8q' | '12q'>('12q');

  const history = useMemo(() => {
    const count = range === '4q' ? 4 : range === '8q' ? 8 : 12;
    return city.quarterlyHistory.slice(-count);
  }, [city.quarterlyHistory, range]);

  const demandLabel =
    city.demandScore >= 80
      ? 'Strong seller-leaning'
      : city.demandScore >= 70
        ? 'Balanced to firm'
        : 'Moderate buyer leverage';

  const supplyHealth =
    city.monthsOfSupply <= 9
      ? 'Tight supply'
      : city.monthsOfSupply <= 12
        ? 'Healthy equilibrium'
        : 'Elevated inventory';

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#14191F] tracking-tight leading-tight">
            Property Market Analysis
          </h2>
          <p className="text-[13px] text-[#64748B] mt-1">
            {city.name}, {city.region}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {city.lastUpdated}
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-lg bg-[#EAECE7] self-start sm:self-auto"
          role="group"
          aria-label="Chart horizon"
        >
          {(['4q', '8q', '12q'] as const).map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`min-h-[36px] px-3 rounded-md text-[12px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#14191F] shadow-sm'
                    : 'text-[#475569] hover:text-[#14191F]'
                }`}
              >
                {r === '4q' ? '1 Year' : r === '8q' ? '2 Years' : '3 Years'}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="flex items-center text-[12px] font-medium text-[#64748B]">
            Avg Price / sq.ft.
            <InfoTooltip
              term="Average Price / sq.ft."
              explanation="Weighted benchmark price per square foot of saleable residential area across tracked micro-markets."
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {formatInrFull(city.avgPricePerSqft)}
          </div>
          <div className="mt-1.5 text-[12px] text-[#0F5C4D] font-medium tabular-nums">
            +{city.yoyPriceChangePct.toFixed(1)}% YoY
          </div>
        </div>

        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="flex items-center text-[12px] font-medium text-[#64748B]">
            Active Inventory
            <InfoTooltip
              term="Months of Supply"
              explanation="Estimated months required to clear unsold inventory at the current sales pace. Under 9 months generally signals upward price pressure."
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {city.activeInventoryUnits.toLocaleString('en-IN')}
          </div>
          <div className="mt-1.5 text-[12px] text-[#475569] tabular-nums">
            {city.monthsOfSupply.toFixed(1)} mo supply · {supplyHealth}
          </div>
        </div>

        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="flex items-center text-[12px] font-medium text-[#64748B]">
            Demand Index
            <InfoTooltip
              term="Demand Score (0–100)"
              explanation="Composite indicator blending quarterly absorption, search momentum, registration velocity, and vacancy trends."
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {city.demandScore}
            <span className="text-[14px] font-normal text-[#64748B]"> / 100</span>
          </div>
          <div className="mt-1.5 text-[12px] text-[#475569]">{demandLabel}</div>
        </div>

        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="flex items-center text-[12px] font-medium text-[#64748B]">
            Avg Rental Yield
            <InfoTooltip
              term="Rental Yield"
              explanation="Gross annual rent divided by property purchase price. Calculated before maintenance, vacancy, and property tax."
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {city.avgRentalYieldPct.toFixed(1)}%
          </div>
          <div className="mt-1.5 text-[12px] text-[#475569] tabular-nums">
            Rental index {city.quarterlyHistory[city.quarterlyHistory.length - 1].rentalIndex}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-[#14191F]">Price Trend (₹ / sq.ft.)</h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Quarterly benchmark appreciation across residential registrations
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="piPriceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F5C4D" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0F5C4D" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${(Number(v) / 1000).toFixed(1)}k`}
                  domain={['dataMin - 400', 'dataMax + 400']}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E5DF',
                    fontSize: 12,
                  }}
                  formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')} / sq.ft.`, 'Avg Price']}
                />
                <Area
                  type="monotone"
                  dataKey="avgPricePerSqft"
                  stroke="#0F5C4D"
                  strokeWidth={2.5}
                  fill="url(#piPriceFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-[#14191F]">
              Sales Volume vs Absorption Rate
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Registered quarterly units alongside percentage of active supply cleared
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#1D4E89' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                  domain={[0, 35]}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E5DF',
                    fontSize: 12,
                  }}
                  formatter={(value, name) =>
                    name === 'absorptionRatePct'
                      ? [`${value}%`, 'Absorption Rate']
                      : [Number(value).toLocaleString('en-IN'), 'Registered Units']
                  }
                />
                <Bar
                  yAxisId="left"
                  dataKey="transactionVolume"
                  fill="#CBD5E1"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="absorptionRatePct"
                  stroke="#1D4E89"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#1D4E89' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Segment Breakdown Table */}
      <section className="bg-white border border-[#E2E5DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EAECE7]">
          <h3 className="text-[15px] font-semibold text-[#14191F]">Property Segment Snapshot</h3>
          <p className="text-[12px] text-[#64748B] mt-0.5">
            Comparative pricing, market share, and annual growth by asset class
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#EAECE7] text-[12px] text-[#64748B] font-medium bg-[#FAFAF8]">
                <th className="py-3 px-5">Segment</th>
                <th className="py-3 px-5 text-right">Avg Price / sq.ft.</th>
                <th className="py-3 px-5 text-right">Transaction Share</th>
                <th className="py-3 px-5 text-right">YoY Change</th>
              </tr>
            </thead>
            <tbody>
              {city.segmentBreakdown.map((seg) => (
                <tr key={seg.segment} className="border-b last:border-b-0 border-[#F0F2EE] hover:bg-[#FAFAF8]">
                  <td className="py-3.5 px-5 font-medium text-[#14191F]">{seg.label}</td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#14191F]">
                    {formatInrFull(seg.avgPricePerSqft)}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#475569]">
                    {seg.sharePct}%
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#0F5C4D] font-medium">
                    +{seg.yoyChangePct.toFixed(1)}%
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
