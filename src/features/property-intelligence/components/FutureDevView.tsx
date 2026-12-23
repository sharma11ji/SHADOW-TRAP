import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CityMarketSnapshot,
  DevelopmentProject,
  LocalityMetrics,
  ProjectCategory,
  ProjectStatus,
} from '../types';

interface FutureDevViewProps {
  city: CityMarketSnapshot;
  localities: LocalityMetrics[];
  projects: DevelopmentProject[];
}

const CATEGORY_LABELS: Record<'all' | ProjectCategory, string> = {
  all: 'All Projects',
  metro: 'Metro Rail',
  highway: 'Highways & Airports',
  commercial: 'Commercial Hubs',
  school: 'Schools',
  hospital: 'Hospitals',
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  proposed: 'Proposed',
  approved: 'Approved',
  under_construction: 'Under construction',
  nearing_completion: 'Nearing completion',
};

export const FutureDevView: React.FC<FutureDevViewProps> = ({
  city,
  localities,
  projects,
}) => {
  const [localityFilter, setLocalityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProjectCategory>('all');

  useEffect(() => {
    setLocalityFilter('all');
    setCategoryFilter('all');
  }, [city.id]);

  const filtered = useMemo(
    () =>
      projects.filter((p) => {
        if (localityFilter !== 'all' && !p.localityIds.includes(localityFilter)) return false;
        if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
        return true;
      }),
    [projects, localityFilter, categoryFilter],
  );

  const impactChartData = useMemo(
    () =>
      filtered.map((p) => {
        const cleanName =
          p.name.length > 28
            ? `${p.name.slice(0, p.name.lastIndexOf(' ', 27) > 10 ? p.name.lastIndexOf(' ', 27) : 26).trim()}…`
            : p.name;
        return {
          name: cleanName,
          fullName: p.name,
          impactPct: p.estimatedImpactPct,
        };
      }),
    [filtered],
  );

  const localityNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of localities) map.set(l.id, l.name);
    return map;
  }, [localities]);

  const avgImpact =
    filtered.length > 0
      ? (filtered.reduce((sum, p) => sum + p.estimatedImpactPct, 0) / filtered.length).toFixed(1)
      : '0.0';

  const highImpactCount = filtered.filter((p) => p.impactRating === 'High').length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl sm:text-[26px] font-semibold text-[#14191F] tracking-tight leading-tight">
          Future Development Analysis
        </h2>
        <p className="text-[13px] text-[#64748B] mt-1">
          Tracked infrastructure catalysts across {city.name} with timelines, execution status, and estimated price uplift
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E5DF] rounded-xl p-5 flex flex-col lg:flex-row gap-4 lg:items-end justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="min-w-[200px]">
            <label htmlFor="pi-dev-loc" className="block text-[12px] font-medium text-[#475569] mb-1.5">
              Filter by Locality
            </label>
            <select
              id="pi-dev-loc"
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#D6DBD3] bg-white px-3 text-[13px] font-medium text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
            >
              <option value="all">All {city.name} localities</option>
              {localities.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[200px]">
            <label htmlFor="pi-dev-cat" className="block text-[12px] font-medium text-[#475569] mb-1.5">
              Project Category
            </label>
            <select
              id="pi-dev-cat"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ProjectCategory)}
              className="w-full min-h-[42px] rounded-lg border border-[#D6DBD3] bg-white px-3 text-[13px] font-medium text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
            >
              {(Object.keys(CATEGORY_LABELS) as Array<'all' | ProjectCategory>).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-6 text-[13px] pt-2 lg:pt-0 border-t lg:border-t-0 border-[#EAECE7]">
          <div>
            <div className="text-[12px] text-[#64748B]">Matched Projects</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-[#14191F]">
              {filtered.length}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-[#64748B]">High-Impact</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-[#0F5C4D]">
              {highImpactCount}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-[#64748B]">Avg Est. Uplift</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-[#1D4E89]">
              +{avgImpact}%
            </div>
          </div>
        </div>
      </div>

      {/* Estimated Uplift Chart */}
      {filtered.length > 0 && (
        <section className="bg-white border border-[#E2E5DF] rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-[#14191F]">
              Estimated Property Value Uplift by Project (%)
            </h3>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Indicative cumulative impact realized from announcement through commissioning (not strictly additive)
            </p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={impactChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `+${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={184}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: '1px solid #E2E5DF', fontSize: 12 }}
                  formatter={(value) => [`+${value}%`, 'Est. Value Impact']}
                />
                <Bar dataKey="impactPct" fill="#0F5C4D" radius={[0, 4, 4, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Project List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E5DF] rounded-xl p-8 text-center">
          <p className="text-[14px] font-medium text-[#14191F]">
            No projects match the current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setLocalityFilter('all');
              setCategoryFilter('all');
            }}
            className="mt-3 min-h-[40px] px-4 rounded-lg bg-[#0F5C4D] text-white text-[13px] font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((proj) => {
            const impactTone =
              proj.impactRating === 'High'
                ? 'text-[#0F5C4D]'
                : proj.impactRating === 'Medium'
                  ? 'text-[#1D4E89]'
                  : 'text-[#64748B]';
            const nearbyNames = proj.localityIds
              .map((id) => localityNameMap.get(id))
              .filter(Boolean)
              .join(', ');

            return (
              <article
                key={proj.id}
                className="bg-white border border-[#E2E5DF] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[16px] font-semibold text-[#14191F] leading-snug">
                      {proj.name}
                    </h3>
                    <span className={`font-mono text-[14px] font-semibold tabular-nums shrink-0 ${impactTone}`}>
                      +{proj.estimatedImpactPct}%
                    </span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#64748B]">
                    {CATEGORY_LABELS[proj.category]}
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    {STATUS_LABELS[proj.status]}
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    Target {proj.completionYear}
                  </div>
                  <p className="mt-3 text-[13px] text-[#334155] leading-relaxed">
                    {proj.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EAECE7] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
                  <span>
                    {proj.impactRating} impact
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    {proj.distanceKm.toFixed(1)} km radius
                  </span>
                  <span className="text-[#475569] font-medium truncate max-w-[260px]">
                    {nearbyNames || proj.scaleLabel}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
