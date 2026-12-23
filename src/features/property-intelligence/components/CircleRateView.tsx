import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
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
import {
  computeCircleRateSummary,
  formatInrCompact,
  formatInrFull,
} from '../engine/calculations';
import { InfoTooltip } from './InfoTooltip';

interface CircleRateViewProps {
  city: CityMarketSnapshot;
  localities: LocalityMetrics[];
}

export const CircleRateView: React.FC<CircleRateViewProps> = ({ city, localities }) => {
  const [localityId, setLocalityId] = useState<string>(() => localities[0]?.id ?? '');
  const [buyerType, setBuyerType] = useState<'male' | 'female'>('male');
  const [areaSqft, setAreaSqft] = useState<number>(() => localities[0]?.avgSizeSqft ?? 1200);

  useEffect(() => {
    const first = localities[0];
    setLocalityId(first?.id ?? '');
    if (first) setAreaSqft(first.avgSizeSqft);
  }, [city.id, localities]);

  const stampDutyPct =
    buyerType === 'female' ? city.avgStampDutyFemalePct : city.avgStampDutyMalePct;

  const allSummaries = useMemo(
    () =>
      localities.map((loc) =>
        computeCircleRateSummary(loc, stampDutyPct, city.registrationFeePct, loc.avgSizeSqft, 25),
      ),
    [localities, stampDutyPct, city.registrationFeePct],
  );

  const activeLocality = localities.find((l) => l.id === localityId) ?? localities[0];
  const activeSummary = useMemo(() => {
    if (!activeLocality) return null;
    return computeCircleRateSummary(
      activeLocality,
      stampDutyPct,
      city.registrationFeePct,
      Math.max(200, Math.min(20000, areaSqft || activeLocality.avgSizeSqft)),
      25,
    );
  }, [activeLocality, stampDutyPct, city.registrationFeePct, areaSqft]);

  const chartData = useMemo(
    () =>
      allSummaries.map((s) => ({
        name: s.locality.name.length > 22 ? `${s.locality.name.slice(0, 20).trim()}…` : s.locality.name,
        'Circle Rate': s.locality.circleRatePerSqft,
        'Market Rate': s.locality.pricePerSqft,
      })),
    [allSummaries],
  );

  const flaggedCount = allSummaries.filter((s) => s.isFlagged).length;

  if (!activeSummary) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#14191F] tracking-tight leading-tight">
          Circle Rate vs Market Rate
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Compare government-notified ready reckoner rates against market transaction prices and stamp duty impact
        </p>
      </div>

      {/* Controls */}
      <div className="bg-white border border-[#E2E5DF] rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label htmlFor="pi-circle-loc" className="block text-[12px] font-medium text-[#475569] mb-1.5">
            Locality
          </label>
          <select
            id="pi-circle-loc"
            value={activeSummary.locality.id}
            onChange={(e) => {
              const next = localities.find((l) => l.id === e.target.value);
              setLocalityId(e.target.value);
              if (next) setAreaSqft(next.avgSizeSqft);
            }}
            className="w-full min-h-[42px] rounded-lg border border-[#D6DBD3] bg-white px-3 text-[13px] font-medium text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
          >
            {localities.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="pi-circle-area" className="block text-[12px] font-medium text-[#475569] mb-1.5">
            Property Area (sq.ft.)
          </label>
          <input
            id="pi-circle-area"
            type="number"
            min={200}
            max={20000}
            step={50}
            value={areaSqft}
            onChange={(e) => setAreaSqft(Number(e.target.value))}
            className="w-full min-h-[42px] rounded-lg border border-[#D6DBD3] bg-white px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
          />
        </div>

        <div>
          <span className="block text-[12px] font-medium text-[#475569] mb-1.5">
            Buyer Stamp Duty Profile
          </span>
          <div className="grid grid-cols-2 p-1 rounded-lg bg-[#EAECE7]" role="group" aria-label="Buyer profile">
            <button
              type="button"
              onClick={() => setBuyerType('male')}
              className={`min-h-[34px] rounded-md text-[12px] font-semibold cursor-pointer transition-colors ${
                buyerType === 'male' ? 'bg-white text-[#14191F] shadow-sm' : 'text-[#475569]'
              }`}
            >
              Male ({city.avgStampDutyMalePct}%)
            </button>
            <button
              type="button"
              onClick={() => setBuyerType('female')}
              className={`min-h-[34px] rounded-md text-[12px] font-semibold cursor-pointer transition-colors ${
                buyerType === 'female' ? 'bg-white text-[#14191F] shadow-sm' : 'text-[#475569]'
              }`}
            >
              Female ({city.avgStampDutyFemalePct}%)
            </button>
          </div>
        </div>
      </div>

      {/* Selected Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="flex items-center text-[12px] font-medium text-[#64748B]">
            Circle Rate
            <InfoTooltip
              term="Circle / Ready Reckoner Rate"
              explanation="Minimum government-notified per-sq.ft. benchmark used to assess stamp duty and capital gains taxes during property registration."
            />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {formatInrFull(activeSummary.locality.circleRatePerSqft)}
          </div>
          <div className="mt-1.5 text-[12px] text-[#64748B] tabular-nums">
            Assessed base {formatInrCompact(activeSummary.circleTotalValue)}
          </div>
        </div>

        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="text-[12px] font-medium text-[#64748B]">Market Rate</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {formatInrFull(activeSummary.locality.pricePerSqft)}
          </div>
          <div className="mt-1.5 text-[12px] text-[#64748B] tabular-nums">
            Deal value {formatInrCompact(activeSummary.marketTotalValue)}
          </div>
        </div>

        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="flex items-center text-[12px] font-medium text-[#64748B]">
            Rate Gap (%)
            <InfoTooltip
              term="Deviation Flag (>25%)"
              explanation="When market prices exceed circle rates by over 25%, buyers face higher documentation scrutiny, higher effective tax gap risk, and potential future circle rate hikes."
            />
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              activeSummary.severity === 'high'
                ? 'text-[#BE123C]'
                : activeSummary.severity === 'moderate'
                  ? 'text-[#B45309]'
                  : 'text-[#0F5C4D]'
            }`}
          >
            {activeSummary.gapPct >= 0 ? '+' : ''}
            {activeSummary.gapPct}%
          </div>
          <div className="mt-1.5 text-[12px] text-[#475569] tabular-nums">
            {formatInrFull(Math.abs(activeSummary.gapPerSqft))} / sq.ft. spread
          </div>
        </div>

        <div className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="text-[12px] font-medium text-[#64748B]">Est. Stamp Duty + Reg.</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14191F]">
            {formatInrCompact(activeSummary.totalGovtCharges)}
          </div>
          <div className="mt-1.5 text-[12px] text-[#475569] tabular-nums">
            Duty {stampDutyPct}% + Reg {city.registrationFeePct}%
          </div>
        </div>
      </div>

      {/* Flagged implication callout */}
      {activeSummary.isFlagged && (
        <div
          role="note"
          className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-3.5 flex items-start gap-3 text-[13px] text-[#78350F]"
        >
          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Significant deviation flagged ({activeSummary.gapPct}% gap).</span>{' '}
            Because stamp duty is levied on the higher of agreement or circle value, registering at full market value adds roughly{' '}
            <span className="font-mono font-semibold">{formatInrCompact(activeSummary.additionalDutyDueToMarketGap)}</span>{' '}
            above the circle-rate minimum. Areas with wide spreads are also more vulnerable to upward ready-reckoner revisions.
          </div>
        </div>
      )}

      {/* Chart */}
      <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-[#14191F]">
              {city.name}: Circle Rate vs Market Rate (₹ / sq.ft.)
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              {flaggedCount} of {allSummaries.length} tracked localities exceed the 25% deviation threshold
            </p>
          </div>
        </div>
        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
              <XAxis
                dataKey="name"
                interval={0}
                tick={{ fontSize: 11, fill: '#475569' }}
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
                formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')} / sq.ft.`]}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Circle Rate" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="Market Rate" fill="#0F5C4D" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* City-wide Circle Rate Table */}
      <section className="bg-white border border-[#E2E5DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px] min-w-[680px]">
            <thead>
              <tr className="border-b border-[#EAECE7] bg-[#FAFAF8] text-[12px] text-[#64748B] font-medium">
                <th className="py-3 px-4">Locality</th>
                <th className="py-3 px-4 text-right">Circle Rate</th>
                <th className="py-3 px-4 text-right">Market Rate</th>
                <th className="py-3 px-4 text-right">Gap %</th>
                <th className="py-3 px-4 text-right">Extra Duty vs Circle</th>
                <th className="py-3 px-4">Assessment</th>
              </tr>
            </thead>
            <tbody>
              {allSummaries.map((s) => (
                <tr
                  key={s.locality.id}
                  onClick={() => {
                    setLocalityId(s.locality.id);
                    setAreaSqft(s.locality.avgSizeSqft);
                  }}
                  className={`border-b last:border-b-0 border-[#F0F2EE] cursor-pointer ${
                    s.locality.id === activeSummary.locality.id
                      ? 'bg-[#F0F7F5]'
                      : 'hover:bg-[#FAFAF8]'
                  }`}
                >
                  <td className="py-3.5 px-4 font-medium text-[#14191F]">{s.locality.name}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#475569]">
                    {formatInrFull(s.locality.circleRatePerSqft)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#14191F]">
                    {formatInrFull(s.locality.pricePerSqft)}
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono tabular-nums font-semibold ${
                      s.severity === 'high'
                        ? 'text-[#BE123C]'
                        : s.severity === 'moderate'
                          ? 'text-[#B45309]'
                          : 'text-[#0F5C4D]'
                    }`}
                  >
                    +{s.gapPct}%
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#475569]">
                    {formatInrCompact(s.additionalDutyDueToMarketGap)}
                  </td>
                  <td className="py-3.5 px-4 text-[12px] text-[#475569]">
                    {s.severity === 'high'
                      ? 'High deviation'
                      : s.severity === 'moderate'
                        ? 'Moderate gap'
                        : 'Aligned'}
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
