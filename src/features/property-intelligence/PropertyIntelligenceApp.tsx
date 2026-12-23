import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calculator,
  Compass,
  MapPin,
  Menu,
  Scale,
  TrendingUp,
  X,
} from 'lucide-react';
import { fetchPropertyDataset } from './services/propertyApi';
import type { CityId, ModuleId, PropertyDataset } from './types';
import { MarketAnalysisView } from './components/MarketAnalysisView';
import { LocationComparisonView } from './components/LocationComparisonView';
import { AppreciationView } from './components/AppreciationView';
import { CircleRateView } from './components/CircleRateView';
import { FutureDevView } from './components/FutureDevView';
import { BuyVsRentView } from './components/BuyVsRentView';

const NAV_ITEMS: Array<{
  id: ModuleId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'market', label: 'Market Analysis', shortLabel: 'Market', icon: BarChart3 },
  { id: 'compare', label: 'Location Comparison', shortLabel: 'Compare', icon: MapPin },
  { id: 'appreciation', label: 'Appreciation & CAGR', shortLabel: 'Growth', icon: TrendingUp },
  { id: 'circle-rate', label: 'Circle vs Market Rate', shortLabel: 'Circle Rate', icon: Scale },
  { id: 'developments', label: 'Future Developments', shortLabel: 'Projects', icon: Building2 },
  { id: 'buy-vs-rent', label: 'Buy vs Rent Calculator', shortLabel: 'Buy vs Rent', icon: Calculator },
];

export const PropertyIntelligenceApp: React.FC = () => {
  const [dataset, setDataset] = useState<PropertyDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    if (typeof window === 'undefined') return 'market';
    const mod = new URLSearchParams(window.location.search).get('module') as ModuleId | null;
    return NAV_ITEMS.some((n) => n.id === mod) ? (mod as ModuleId) : 'market';
  });
  const [cityId, setCityId] = useState<CityId>('bengaluru');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPropertyDataset()
      .then((data) => {
        if (!active) return;
        setDataset(data);
        if (data.cities.length > 0 && !data.cities.some((c) => c.id === cityId)) {
          setCityId(data.cities[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load property dataset.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const city = useMemo(
    () => dataset?.cities.find((c) => c.id === cityId) ?? dataset?.cities[0] ?? null,
    [dataset, cityId],
  );

  const cityLocalities = useMemo(
    () => (dataset && city ? dataset.localities.filter((l) => l.cityId === city.id) : []),
    [dataset, city],
  );

  const cityProjects = useMemo(
    () => (dataset && city ? dataset.projects.filter((p) => p.cityId === city.id) : []),
    [dataset, city],
  );

  const selectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F7F4]">
        <div className="max-w-md w-full bg-white border border-[#E2E5DF] rounded-xl p-6 text-center">
          <h1 className="font-serif text-xl font-semibold text-[#14191F]">Unable to Load Data</h1>
          <p className="mt-2 text-[13px] text-[#64748B]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!dataset || !city) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F7F4]">
        <div className="text-[13px] font-medium text-[#64748B]">Loading Property Intelligence…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F4] text-[#14191F] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[264px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-[#E2E5DF] px-4 py-6 justify-between">
        <div>
          <div className="px-2 mb-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#0F5C4D] text-white flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="font-serif text-[18px] font-semibold leading-tight text-[#14191F]">
                  Property Intelligence
                </h1>
                <p className="text-[12px] text-[#64748B] leading-tight mt-0.5">
                  Investment Research Desk
                </p>
              </div>
            </div>
          </div>

          {/* City Selector */}
          <div className="px-2 mb-6">
            <label
              htmlFor="pi-city-desktop"
              className="block text-[12px] font-medium text-[#64748B] mb-1.5"
            >
              Active Metro Market
            </label>
            <select
              id="pi-city-desktop"
              value={city.id}
              onChange={(e) => setCityId(e.target.value as CityId)}
              className="w-full min-h-[42px] rounded-lg border border-[#D6DBD3] bg-[#FAFAF8] px-3 text-[13px] font-semibold text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
            >
              {dataset.cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Module Navigation */}
          <nav aria-label="Dashboard modules" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectModule(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-[13px] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EEF5F3] text-[#0F5C4D] font-semibold'
                      : 'text-[#475569] hover:bg-[#F6F7F4] hover:text-[#14191F] font-medium'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-2 pt-4 border-t border-[#EAECE7] text-[11px] leading-relaxed text-[#64748B]">
          {dataset.isMockData && (
            <p className="font-semibold text-[#475569] mb-1">Simulated Benchmark Data</p>
          )}
          <p>
            Estimates are for informational purposes only and do not constitute financial, tax, or legal advice.
          </p>
        </div>
      </aside>

      {/* Mobile Sticky Header + Horizontal Module Tabs */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-[#E2E5DF] pt-[env(safe-area-inset-top)]">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F5C4D] text-white flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" aria-hidden="true" />
            </div>
            <h1 className="font-serif text-[16px] font-semibold text-[#14191F] truncate">
              <span className="sm:hidden">Property Intel</span>
              <span className="hidden sm:inline">Property Intelligence</span>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="pi-city-mobile" className="sr-only">
              Select Metro Market
            </label>
            <select
              id="pi-city-mobile"
              value={city.id}
              onChange={(e) => setCityId(e.target.value as CityId)}
              className="min-h-[38px] rounded-lg border border-[#D6DBD3] bg-[#FAFAF8] px-2.5 text-[12px] font-semibold text-[#14191F] focus:outline-none focus:border-[#0F5C4D]"
            >
              {dataset.cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Open module menu"
              onClick={() => setMobileMenuOpen(true)}
              className="min-w-[40px] min-h-[40px] rounded-lg border border-[#D6DBD3] flex items-center justify-center text-[#14191F] cursor-pointer"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable 6-module quick strip */}
        <nav
          aria-label="Quick module switch"
          className="flex items-center gap-1.5 px-4 pb-2.5 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectModule(item.id)}
                className={`min-h-[36px] px-3 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F5C4D] text-white'
                    : 'bg-[#F0F2EE] text-[#475569] hover:text-[#14191F]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex justify-end bg-[#14191F]/40"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-[280px] max-w-[85vw] h-full bg-white p-5 flex flex-col justify-between shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between mb-5">
                <span className="font-serif text-[17px] font-semibold text-[#14191F]">Modules</span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#475569] hover:bg-[#F6F7F4] cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectModule(item.id)}
                      className={`w-full min-h-[44px] px-3 rounded-lg flex items-center gap-2.5 text-[13px] cursor-pointer ${
                        active
                          ? 'bg-[#EEF5F3] text-[#0F5C4D] font-semibold'
                          : 'text-[#475569] hover:bg-[#F6F7F4] font-medium'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <p className="text-[11px] leading-relaxed text-[#64748B] border-t border-[#EAECE7] pt-3">
              Simulated data for informational purposes only — not financial or legal advice.
            </p>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="max-w-[1180px] mx-auto">
          {activeModule === 'market' && <MarketAnalysisView city={city} />}
          {activeModule === 'compare' && (
            <LocationComparisonView city={city} localities={cityLocalities} />
          )}
          {activeModule === 'appreciation' && (
            <AppreciationView city={city} localities={cityLocalities} />
          )}
          {activeModule === 'circle-rate' && (
            <CircleRateView city={city} localities={cityLocalities} />
          )}
          {activeModule === 'developments' && (
            <FutureDevView city={city} localities={cityLocalities} projects={cityProjects} />
          )}
          {activeModule === 'buy-vs-rent' && <BuyVsRentView city={city} />}

          {/* Footer Disclaimer */}
          <footer className="mt-10 pt-5 border-t border-[#E2E5DF] text-[12px] text-[#64748B] space-y-1">
            <p>{dataset.assumptionsNote}</p>
            <p>
              <strong className="font-semibold text-[#475569]">Disclaimer:</strong> All figures, appreciation projections, circle-rate comparisons, and Buy vs Rent outputs are estimates for informational purposes only and do not constitute financial, investment, tax, or legal advice.
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
};
