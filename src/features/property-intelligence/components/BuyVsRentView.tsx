import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BuyVsRentInputs, CityMarketSnapshot } from '../types';
import {
  computeBuyVsRent,
  formatInrCompact,
  formatInrFull,
  validateBuyVsRentInputs,
} from '../engine/calculations';
import { InfoTooltip } from './InfoTooltip';

interface BuyVsRentViewProps {
  city: CityMarketSnapshot;
}

export const BuyVsRentView: React.FC<BuyVsRentViewProps> = ({ city }) => {
  const [inputs, setInputs] = useState<BuyVsRentInputs>(() => ({
    propertyPrice: 12500000,
    downPaymentPct: 20,
    loanInterestRatePct: 8.5,
    loanTenureYears: 20,
    monthlyRent: 38000,
    rentGrowthPct: 6,
    appreciationPct: 8.5,
    stampDutyPct: city.avgStampDutyMalePct + city.registrationFeePct,
    maintenanceMonthly: 4500,
    investmentReturnPct: 10,
    horizonYears: 20,
  }));
  const [chartView, setChartView] = useState<'wealth' | 'cost'>('wealth');

  const updateField = <K extends keyof BuyVsRentInputs>(key: K, rawValue: string) => {
    const parsed = rawValue === '' ? Number.NaN : Number(rawValue);
    setInputs((prev) => ({ ...prev, [key]: parsed }));
  };

  const validation = useMemo(() => validateBuyVsRentInputs(inputs), [inputs]);
  const result = useMemo(
    () => (validation.valid ? computeBuyVsRent(inputs) : null),
    [inputs, validation.valid],
  );

  const buyWins = result ? result.netWealthDifference >= 0 : false;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#14191F] tracking-tight leading-tight">
          Buy vs Rent Calculator
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Compare long-term net wealth, cumulative outflow, and break-even year including opportunity cost of capital
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Input Panel */}
        <section className="xl:col-span-4 bg-white border border-[#E2E5DF] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-[#14191F]">Assumptions</h3>
            <button
              type="button"
              onClick={() =>
                setInputs({
                  propertyPrice: 12500000,
                  downPaymentPct: 20,
                  loanInterestRatePct: 8.5,
                  loanTenureYears: 20,
                  monthlyRent: 38000,
                  rentGrowthPct: 6,
                  appreciationPct: 8.5,
                  stampDutyPct: city.avgStampDutyMalePct + city.registrationFeePct,
                  maintenanceMonthly: 4500,
                  investmentReturnPct: 10,
                  horizonYears: 20,
                })
              }
              className="text-[12px] font-semibold text-[#0F5C4D] hover:underline cursor-pointer"
            >
              Reset defaults
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="bvr-price" className="block text-[12px] font-medium text-[#475569] mb-1">
                Property Price (₹)
              </label>
              <input
                id="bvr-price"
                type="number"
                step={100000}
                value={Number.isFinite(inputs.propertyPrice) ? inputs.propertyPrice : ''}
                onChange={(e) => updateField('propertyPrice', e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
              />
              {validation.errors.propertyPrice && (
                <p className="mt-1 text-[12px] text-[#BE123C]">{validation.errors.propertyPrice}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bvr-down" className="block text-[12px] font-medium text-[#475569] mb-1">
                  Down Payment (%)
                </label>
                <input
                  id="bvr-down"
                  type="number"
                  step={1}
                  value={Number.isFinite(inputs.downPaymentPct) ? inputs.downPaymentPct : ''}
                  onChange={(e) => updateField('downPaymentPct', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
                {validation.errors.downPaymentPct && (
                  <p className="mt-1 text-[11px] text-[#BE123C]">{validation.errors.downPaymentPct}</p>
                )}
              </div>

              <div>
                <label htmlFor="bvr-rate" className="block text-[12px] font-medium text-[#475569] mb-1">
                  Loan Rate (% p.a.)
                </label>
                <input
                  id="bvr-rate"
                  type="number"
                  step={0.1}
                  value={Number.isFinite(inputs.loanInterestRatePct) ? inputs.loanInterestRatePct : ''}
                  onChange={(e) => updateField('loanInterestRatePct', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
                {validation.errors.loanInterestRatePct && (
                  <p className="mt-1 text-[11px] text-[#BE123C]">{validation.errors.loanInterestRatePct}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bvr-tenure" className="block text-[12px] font-medium text-[#475569] mb-1">
                  Loan Tenure (yrs)
                </label>
                <input
                  id="bvr-tenure"
                  type="number"
                  step={1}
                  value={Number.isFinite(inputs.loanTenureYears) ? inputs.loanTenureYears : ''}
                  onChange={(e) => updateField('loanTenureYears', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
                {validation.errors.loanTenureYears && (
                  <p className="mt-1 text-[11px] text-[#BE123C]">{validation.errors.loanTenureYears}</p>
                )}
              </div>

              <div>
                <label htmlFor="bvr-rent" className="block text-[12px] font-medium text-[#475569] mb-1">
                  Monthly Rent (₹)
                </label>
                <input
                  id="bvr-rent"
                  type="number"
                  step={1000}
                  value={Number.isFinite(inputs.monthlyRent) ? inputs.monthlyRent : ''}
                  onChange={(e) => updateField('monthlyRent', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
                {validation.errors.monthlyRent && (
                  <p className="mt-1 text-[11px] text-[#BE123C]">{validation.errors.monthlyRent}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bvr-rgrowth" className="block text-[12px] font-medium text-[#475569] mb-1">
                  Rent Growth (%/yr)
                </label>
                <input
                  id="bvr-rgrowth"
                  type="number"
                  step={0.5}
                  value={Number.isFinite(inputs.rentGrowthPct) ? inputs.rentGrowthPct : ''}
                  onChange={(e) => updateField('rentGrowthPct', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div>
                <label htmlFor="bvr-appr" className="block text-[12px] font-medium text-[#475569] mb-1">
                  Appreciation (%/yr)
                </label>
                <input
                  id="bvr-appr"
                  type="number"
                  step={0.5}
                  value={Number.isFinite(inputs.appreciationPct) ? inputs.appreciationPct : ''}
                  onChange={(e) => updateField('appreciationPct', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#EAECE7] grid grid-cols-2 gap-3 items-end">
              <div>
                <label htmlFor="bvr-inv" className="min-h-[20px] inline-flex items-center text-[12px] font-medium text-[#475569] mb-1">
                  Alt Return (%)
                  <InfoTooltip
                    term="Opportunity Cost Return"
                    explanation="Expected annual return if the down payment, stamp duty, and monthly EMI-minus-rent difference were invested instead (e.g., index funds / debt)."
                  />
                </label>
                <input
                  id="bvr-inv"
                  type="number"
                  step={0.5}
                  value={Number.isFinite(inputs.investmentReturnPct) ? inputs.investmentReturnPct : ''}
                  onChange={(e) => updateField('investmentReturnPct', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>

              <div>
                <label htmlFor="bvr-horizon" className="min-h-[20px] flex items-center text-[12px] font-medium text-[#475569] mb-1">
                  Horizon (yrs)
                </label>
                <input
                  id="bvr-horizon"
                  type="number"
                  min={5}
                  max={30}
                  step={1}
                  value={Number.isFinite(inputs.horizonYears) ? inputs.horizonYears : ''}
                  onChange={(e) => updateField('horizonYears', e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#D6DBD3] px-3 font-mono tabular-nums text-[13px] text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Results Panel */}
        <div className="xl:col-span-8 space-y-4">
          {!result ? (
            <div className="bg-white border border-[#E2E5DF] rounded-xl p-8 text-center text-[14px] text-[#64748B]">
              Fix the highlighted inputs to compute projections.
            </div>
          ) : (
            <>
              {/* Outcome Headline KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2E5DF] rounded-xl p-4">
                  <div className="flex items-center text-[12px] text-[#64748B]">
                    Break-Even Year
                    <InfoTooltip
                      term="Break-Even Year"
                      explanation="First year in which home equity (net of remaining loan & 1.5% exit cost) equals or surpasses the renter's invested portfolio."
                    />
                  </div>
                  <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#14191F]">
                    {result.breakEvenYear ? `Year ${result.breakEvenYear}` : `> ${inputs.horizonYears} yrs`}
                  </div>
                  <div className="mt-1 text-[12px] text-[#475569]">
                    {buyWins ? 'Buying leads at horizon' : 'Renting leads at horizon'}
                  </div>
                </div>

                <div className="bg-white border border-[#E2E5DF] rounded-xl p-4">
                  <div className="text-[12px] text-[#64748B]">Net Wealth Gap</div>
                  <div
                    className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                      buyWins ? 'text-[#0F5C4D]' : 'text-[#1D4E89]'
                    }`}
                  >
                    {formatInrCompact(Math.abs(result.netWealthDifference))}
                  </div>
                  <div className="mt-1 text-[12px] text-[#475569]">
                    {buyWins ? 'In favor of Buying' : 'In favor of Renting'}
                  </div>
                </div>

                <div className="bg-white border border-[#E2E5DF] rounded-xl p-4">
                  <div className="text-[12px] text-[#64748B]">Monthly EMI (Yr 1)</div>
                  <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#14191F]">
                    {formatInrFull(result.monthlyEmi)}
                  </div>
                  <div className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                    vs {formatInrFull(inputs.monthlyRent)} rent
                  </div>
                </div>

                <div className="bg-white border border-[#E2E5DF] rounded-xl p-4">
                  <div className="text-[12px] text-[#64748B]">Total Outflow ({inputs.horizonYears}Y)</div>
                  <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#14191F]">
                    {formatInrCompact(result.totalBuyOutflow)}
                  </div>
                  <div className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                    Rent: {formatInrCompact(result.totalRentOutflow)}
                  </div>
                </div>
              </div>

              {/* Main Chart Card */}
              <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#14191F]">
                      {chartView === 'wealth'
                        ? 'Net Wealth Comparison Over Time'
                        : 'Cumulative Cash Outflow Over Time'}
                    </h3>
                    <p className="text-[12px] text-[#64748B] mt-0.5">
                      {chartView === 'wealth'
                        ? 'Home equity (net of loan & exit cost) vs invested down payment + monthly savings'
                        : 'Includes down payment, stamp duty, EMIs, and maintenance vs compounding rent'}
                    </p>
                  </div>
                  <div className="inline-flex p-1 rounded-lg bg-[#EAECE7] self-start sm:self-auto" role="group">
                    <button
                      type="button"
                      onClick={() => setChartView('wealth')}
                      className={`min-h-[34px] px-3 rounded-md text-[12px] font-semibold cursor-pointer ${
                        chartView === 'wealth'
                          ? 'bg-white text-[#14191F] shadow-sm'
                          : 'text-[#475569]'
                      }`}
                    >
                      Net Wealth
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartView('cost')}
                      className={`min-h-[34px] px-3 rounded-md text-[12px] font-semibold cursor-pointer ${
                        chartView === 'cost'
                          ? 'bg-white text-[#14191F] shadow-sm'
                          : 'text-[#475569]'
                      }`}
                    >
                      Total Cost
                    </button>
                  </div>
                </div>

                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartView === 'wealth' ? (
                      <LineChart data={result.rows} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                        <XAxis
                          dataKey="year"
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `Yr ${v}`}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => formatInrCompact(Number(v))}
                          width={72}
                        />
                        <Tooltip
                          contentStyle={{ borderRadius: 10, border: '1px solid #E2E5DF', fontSize: 12 }}
                          labelFormatter={(l) => `Year ${l}`}
                          formatter={(value, name) => [
                            formatInrCompact(Number(value)),
                            name === 'buyNetWealth' ? 'Buy Net Wealth' : 'Rent + Invest Portfolio',
                          ]}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: 12 }}
                          formatter={(value) =>
                            value === 'buyNetWealth' ? 'Buy Net Wealth' : 'Rent + Invest Portfolio'
                          }
                        />
                        <Line
                          type="monotone"
                          dataKey="buyNetWealth"
                          stroke="#0F5C4D"
                          strokeWidth={2.5}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="rentInvestmentPortfolio"
                          stroke="#1D4E89"
                          strokeWidth={2.5}
                          dot={false}
                        />
                      </LineChart>
                    ) : (
                      <AreaChart data={result.rows} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                        <XAxis
                          dataKey="year"
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `Yr ${v}`}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => formatInrCompact(Number(v))}
                          width={72}
                        />
                        <Tooltip
                          contentStyle={{ borderRadius: 10, border: '1px solid #E2E5DF', fontSize: 12 }}
                          labelFormatter={(l) => `Year ${l}`}
                          formatter={(value, name) => [
                            formatInrCompact(Number(value)),
                            name === 'buyCumulativeOutflow'
                              ? 'Cumulative Buy Outflow'
                              : 'Cumulative Rent Outflow',
                          ]}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: 12 }}
                          formatter={(value) =>
                            value === 'buyCumulativeOutflow'
                              ? 'Cumulative Buy Outflow'
                              : 'Cumulative Rent Outflow'
                          }
                        />
                        <Area
                          type="monotone"
                          dataKey="buyCumulativeOutflow"
                          stroke="#B45309"
                          fill="#FEF3C7"
                          fillOpacity={0.55}
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="rentCumulativeOutflow"
                          stroke="#1D4E89"
                          fill="#DBEAFE"
                          fillOpacity={0.55}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Milestone Breakdown */}
              <section className="bg-white border border-[#E2E5DF] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#EAECE7] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#475569]">
                  <span>Upfront cash: {formatInrCompact(result.downPayment + result.upfrontBuyingCost)} (down payment + duty)</span>
                  <span>Total interest paid: {formatInrCompact(result.totalInterestPaid)}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px] min-w-[600px]">
                    <thead>
                      <tr className="border-b border-[#EAECE7] bg-[#FAFAF8] text-[12px] text-[#64748B] font-medium">
                        <th className="py-2.5 px-4">Year</th>
                        <th className="py-2.5 px-4 text-right">Home Value</th>
                        <th className="py-2.5 px-4 text-right">Loan Balance</th>
                        <th className="py-2.5 px-4 text-right">Buy Wealth</th>
                        <th className="py-2.5 px-4 text-right">Rent Portfolio</th>
                        <th className="py-2.5 px-4 text-right">Buy − Rent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows
                        .filter((r) => r.year === 1 || r.year % 5 === 0 || r.year === result.rows.length)
                        .map((row) => (
                          <tr key={row.year} className="border-b last:border-b-0 border-[#F0F2EE]">
                            <td className="py-3 px-4 font-semibold text-[#14191F]">Year {row.year}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#14191F]">
                              {formatInrCompact(row.propertyValue)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#64748B]">
                              {formatInrCompact(row.remainingLoanBalance)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0F5C4D] font-medium">
                              {formatInrCompact(row.buyNetWealth)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1D4E89] font-medium">
                              {formatInrCompact(row.rentInvestmentPortfolio)}
                            </td>
                            <td
                              className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                                row.wealthAdvantageBuy >= 0 ? 'text-[#0F5C4D]' : 'text-[#1D4E89]'
                              }`}
                            >
                              {row.wealthAdvantageBuy >= 0 ? '+' : ''}
                              {formatInrCompact(row.wealthAdvantageBuy)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
