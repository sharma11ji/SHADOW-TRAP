import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Cloud,
  FastForward,
  Landmark,
  LayoutDashboard,
  Pause,
  Play,
  Store,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playRealtySfx } from '../../game/realty/audio';
import { MARKET_PHASES, PROPERTY_TYPES, SCENARIO_BY_ID } from '../../game/realty/data';
import {
  acceptTenantOffer,
  buyListing,
  calcAssetsValue,
  calcCreditTerms,
  calcMonthlyRentTotal,
  calcNetWorth,
  calcPropertyMaint,
  calcTotalDebt,
  createNewGame,
  dateLabel,
  evictTenant,
  formatINR,
  getEffectiveLoanRate,
  getLocality,
  negotiateListing,
  prepayLoan,
  refreshTenantOffers,
  resolveEventChoice,
  sellProperty,
  startPlotConstruction,
  startRenovation,
  stepMonth,
  takeTopUpLoan,
} from '../../game/realty/engine';
import {
  createDefaultRealtySave,
  sanitizeRealtySave,
  syncActiveRunIntoSave,
  toggleEquippedPerk,
} from '../../game/realty/progression';
import type {
  BuildPlanId,
  DifficultyId,
  Listing,
  PerkId,
  Property,
  PropertyTypeId,
  RealtyGameState,
  RealtyRushSaveState,
  ScenarioId,
  UpgradeId,
} from '../../game/realty/types';
import { CityMapSvg, SparkChart } from './RealtyChartsAndMap';
import {
  BuyListingModal,
  ConfirmModal,
  EndRunModal,
  EventModal,
  HelpModal,
  MilestonesModal,
  NegotiateModal,
} from './RealtyModals';
import { RealtyPropertyModal } from './RealtyPropertyModal';
import { RealtyTitleScreen } from './RealtyTitleScreen';

type TabId = 'overview' | 'market' | 'portfolio' | 'bank' | 'rivals';

interface RealtyRushShellProps {
  realtySave: RealtyRushSaveState | undefined;
  soundEnabled: boolean;
  sfxVolume: number;
  cloudSynced: boolean;
  backHandlerRef: React.MutableRefObject<(() => void) | null>;
  onUpdateRealtySave: (next: RealtyRushSaveState) => void;
  onExit: () => void;
}

export const RealtyRushShell: React.FC<RealtyRushShellProps> = ({
  realtySave: rawSave,
  soundEnabled,
  sfxVolume,
  cloudSynced,
  backHandlerRef,
  onUpdateRealtySave,
  onExit,
}) => {
  const realtySave = useMemo(
    () => (rawSave ? sanitizeRealtySave(rawSave) : createDefaultRealtySave()),
    [rawSave],
  );
  const [screen, setScreen] = useState<'title' | 'game'>('title');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [scenarioId, setScenarioId] = useState<ScenarioId>('classic');
  const [game, setGame] = useState<RealtyGameState | null>(null);
  const [tab, setTab] = useState<TabId>('overview');
  const [selectedLocId, setSelectedLocId] = useState<string>('old_city');
  const [marketLocFilter, setMarketLocFilter] = useState<string>('all');
  const [marketTypeFilter, setMarketTypeFilter] = useState<'all' | PropertyTypeId>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [mutedLocal, setMutedLocal] = useState<boolean>(realtySave.soundMuted);

  // Active modals
  const [propModalId, setPropModalId] = useState<string | null>(null);
  const [buyModalId, setBuyModalId] = useState<string | null>(null);
  const [negModalId, setNegModalId] = useState<string | null>(null);
  const [sellConfirmProp, setSellConfirmProp] = useState<Property | null>(null);
  const [showMilestones, setShowMilestones] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const sfxOk = soundEnabled && !mutedLocal;
  const saveRef = useRef(realtySave);
  saveRef.current = realtySave;
  const gameRef = useRef(game);
  gameRef.current = game;
  const committedEndRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const persistRun = useCallback(
    (nextRun: RealtyGameState, commitEnded = false) => {
      const { nextSave, newlyUnlocked } = syncActiveRunIntoSave(saveRef.current, nextRun, commitEnded);
      if (commitEnded && nextRun.endSummary && newlyUnlocked.length > 0) {
        nextRun.endSummary.newMilestones = newlyUnlocked;
      }
      if (newlyUnlocked.length > 0 && !commitEnded) {
        showToast(`Badge unlocked! Check Milestones.`);
      }
      saveRef.current = nextSave;
      onUpdateRealtySave(nextSave);
    },
    [onUpdateRealtySave, showToast],
  );

  // Android back button integration
  useEffect(() => {
    backHandlerRef.current = () => {
      if (sellConfirmProp) { setSellConfirmProp(null); return; }
      if (buyModalId) { setBuyModalId(null); return; }
      if (negModalId) { setNegModalId(null); return; }
      if (propModalId) { setPropModalId(null); return; }
      if (showMilestones) { setShowMilestones(false); return; }
      if (showHelp) { setShowHelp(false); return; }
      if (screen === 'game') {
        if (gameRef.current) persistRun({ ...gameRef.current, speed: 0 });
        setGame((g) => (g ? { ...g, speed: 0 } : g));
        setScreen('title');
        return;
      }
      onExit();
    };
    return () => { backHandlerRef.current = null; };
  }, [
    backHandlerRef,
    buyModalId,
    negModalId,
    onExit,
    persistRun,
    propModalId,
    screen,
    sellConfirmProp,
    showHelp,
    showMilestones,
  ]);

  const mutateGame = useCallback(
    (fn: (draft: RealtyGameState) => { ok?: boolean; msg?: string } | void, forcePersist = false) => {
      const prev = gameRef.current;
      if (!prev) return;
      const draft = structuredClone(prev) as RealtyGameState;
      const res = fn(draft);
      gameRef.current = draft;
      setGame(draft);
      if (res && res.msg) showToast(res.msg);
      if (draft.ended && !committedEndRef.current) {
        committedEndRef.current = true;
        playRealtySfx(draft.endSummary?.outcome === 'win' ? 'win' : 'lose', sfxOk, sfxVolume);
        persistRun(draft, true);
      } else if (forcePersist || draft.month % 3 === 0 || draft.pendingEvent) {
        persistRun(draft, false);
      }
    },
    [persistRun, sfxOk, sfxVolume, showToast],
  );

  // Simulation tick loop (paused automatically when modals or events are open)
  const speed = game?.speed ?? 0;
  const blockedByModal = Boolean(
    !game ||
      game.ended ||
      game.pendingEvent ||
      propModalId ||
      buyModalId ||
      negModalId ||
      sellConfirmProp ||
      showMilestones ||
      showHelp,
  );

  useEffect(() => {
    if (screen !== 'game' || speed === 0 || blockedByModal) return;
    const ms = speed === 4 ? 520 : speed === 2 ? 980 : 1850;
    const id = window.setInterval(() => {
      mutateGame((draft) => {
        const hadEv = Boolean(draft.pendingEvent);
        stepMonth(draft);
        if (!hadEv && draft.pendingEvent) {
          playRealtySfx('event', sfxOk, sfxVolume);
        }
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [blockedByModal, mutateGame, screen, sfxOk, sfxVolume, speed]);

  const handleStartNew = () => {
    committedEndRef.current = false;
    const fresh = createNewGame({
      difficulty,
      scenarioId,
      equippedPerks: realtySave.equippedPerks,
    });
    setGame(fresh);
    setTab('overview');
    setScreen('game');
    persistRun(fresh, false);
    playRealtySfx('buy', sfxOk, sfxVolume);
  };

  const handleContinue = () => {
    if (!realtySave.activeRun) return handleStartNew();
    committedEndRef.current = false;
    const resumed = structuredClone(realtySave.activeRun) as RealtyGameState;
    resumed.speed = 0;
    setGame(resumed);
    setTab('overview');
    setScreen('game');
  };

  const handleTogglePerk = (id: PerkId) => {
    const next = toggleEquippedPerk(saveRef.current, id);
    saveRef.current = next;
    onUpdateRealtySave(next);
    playRealtySfx('tick', sfxOk, sfxVolume);
  };

  const handleToggleMute = () => {
    const nextMuted = !mutedLocal;
    setMutedLocal(nextMuted);
    const nextSave = { ...saveRef.current, soundMuted: nextMuted };
    saveRef.current = nextSave;
    onUpdateRealtySave(nextSave);
  };

  if (screen === 'title' || !game) {
    return (
      <div className="fixed inset-0 z-40 overflow-y-auto bg-[#f3f4f1]">
        <RealtyTitleScreen
          realtySave={realtySave}
          cloudSynced={cloudSynced}
          difficulty={difficulty}
          scenarioId={scenarioId}
          onSelectDifficulty={setDifficulty}
          onSelectScenario={setScenarioId}
          onTogglePerk={handleTogglePerk}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onOpenMilestones={() => setShowMilestones(true)}
          onOpenHelp={() => setShowHelp(true)}
          onExit={onExit}
        />
        {showMilestones && (
          <MilestonesModal
            realtySave={realtySave}
            onTogglePerk={handleTogglePerk}
            onClose={() => setShowMilestones(false)}
          />
        )}
        {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      </div>
    );
  }

  const nw = calcNetWorth(game);
  const assetsVal = calcAssetsValue(game);
  const debtVal = calcTotalDebt(game);
  const rentTotal = calcMonthlyRentTotal(game);
  const phase = MARKET_PHASES[game.market.phase];
  const terms = calcCreditTerms(game);
  const effRate = getEffectiveLoanRate(game);
  const progressPct = Math.min(100, Math.max(0, Math.round((nw / Math.max(1, game.targetNetWorth)) * 100)));
  const vacantOfferCount = game.properties.filter(
    (p) => p.type !== 'plot' && !p.tenant && !p.renovation && p.tenantOffers.length > 0,
  ).length;
  const activeBuildsCount = game.properties.filter((p) => Boolean(p.renovation)).length;
  const selectedLoc = getLocality(game, selectedLocId);

  const filteredListings = game.listings.filter((ls) => {
    if (marketLocFilter !== 'all' && ls.localityId !== marketLocFilter) return false;
    if (marketTypeFilter !== 'all' && ls.type !== marketTypeFilter) return false;
    return true;
  });

  const propModalTarget = propModalId ? game.properties.find((p) => p.id === propModalId) : undefined;
  const buyModalTarget = buyModalId ? game.listings.find((l) => l.id === buyModalId) : undefined;
  const negModalTarget = negModalId ? game.listings.find((l) => l.id === negModalId) : undefined;

  const rivalRows = [
    {
      name: 'You (Player)',
      style: SCENARIO_BY_ID[game.scenarioId].label,
      props: game.properties.length,
      nw,
      note: `Goal ${formatINR(game.targetNetWorth, true)}`,
      isYou: true,
    },
    ...game.rivals.map((r) => ({
      name: r.name,
      style: r.style,
      props: r.propCount,
      nw: r.cash + r.propertiesValue,
      note: r.lastAction,
      isYou: false,
    })),
  ].sort((a, b) => b.nw - a.nw);

  return (
    <div className="fixed inset-0 z-40 bg-[#f3f4f1] text-[#182026] flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#d6dad4] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              persistRun({ ...game, speed: 0 }, false);
              setGame((g) => (g ? { ...g, speed: 0 } : g));
              setScreen('title');
            }}
            className="p-1.5 rounded-lg border border-[#cfd5cd] bg-white hover:bg-[#f3f4f1] cursor-pointer"
            aria-label="Back to Realty Rush menu"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-black text-[15px] truncate">Realty Rush</span>
              <span
                className="text-[10.5px] font-bold px-1.5 py-0.5 rounded text-white"
                style={{ backgroundColor: phase.color }}
              >
                {phase.label}
              </span>
            </div>
            <div className="text-[11px] text-[#52606d] tabular-nums">
              {dateLabel(game.month)} · Yr {Math.floor(game.month / 12) + 1}/{Math.round(game.maxMonths / 12)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {([0, 1, 2, 4] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => {
                setGame((g) => (g ? { ...g, speed: sp } : g));
              }}
              className={`h-8 px-2 rounded-lg text-[12px] font-bold border cursor-pointer inline-flex items-center gap-0.5 ${
                game.speed === sp
                  ? 'bg-[#0f766e] border-[#0f766e] text-white'
                  : 'bg-[#f8f9f7] border-[#cfd5cd] text-[#334155]'
              }`}
              aria-label={sp === 0 ? 'Pause' : `Speed ${sp}x`}
            >
              {sp === 0 ? <Pause className="w-3.5 h-3.5" /> : sp === 1 ? <Play className="w-3 h-3 fill-current" /> : <>{sp}×</>}
            </button>
          ))}
          <button
            type="button"
            data-testid="realty-step-btn"
            onClick={() => {
              mutateGame((draft) => {
                const hadEv = Boolean(draft.pendingEvent);
                stepMonth(draft);
                if (!hadEv && draft.pendingEvent) playRealtySfx('event', sfxOk, sfxVolume);
                else playRealtySfx('coin', sfxOk, sfxVolume);
              }, true);
            }}
            className="h-8 px-2.5 rounded-lg bg-[#182026] text-white text-[12px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>+1M</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMilestones(true)}
            className="h-8 w-8 rounded-lg border border-[#cfd5cd] bg-white inline-flex items-center justify-center cursor-pointer"
            aria-label="Milestones and perks"
          >
            <Trophy className="w-4 h-4 text-[#b45309]" />
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            className="h-8 w-8 rounded-lg border border-[#cfd5cd] bg-white inline-flex items-center justify-center cursor-pointer"
            aria-label="Toggle sound"
          >
            {sfxOk ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#64748b]" />}
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="bg-[#f8f9f7] border-b border-[#d6dad4] px-3 py-2 grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
        <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dfe3dc]">
          <div className="text-[10.5px] font-semibold text-[#52606d]">Cash</div>
          <div className={`text-[14.5px] font-black tabular-nums ${game.cash < 0 ? 'text-[#b91c1c]' : 'text-[#182026]'}`}>
            {formatINR(game.cash)}
          </div>
        </div>
        <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dfe3dc]">
          <div className="flex justify-between text-[10.5px] font-semibold text-[#52606d]">
            <span>Net Worth</span>
            <span className="text-[#0f766e] tabular-nums">{progressPct}%</span>
          </div>
          <div className="text-[14.5px] font-black text-[#0f766e] tabular-nums">{formatINR(nw)}</div>
          <div className="h-1 bg-[#e5e8e2] rounded-full mt-1 overflow-hidden">
            <div className="h-full bg-[#0f766e]" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
        <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dfe3dc]">
          <div className="text-[10.5px] font-semibold text-[#52606d]">Rent / Outflow</div>
          <div className="text-[14px] font-black tabular-nums">
            <span className="text-[#15803d]">{formatINR(rentTotal, true)}</span>
            <span className="text-[#94a3b8] font-normal"> / </span>
            <span className="text-[#b91c1c]">{formatINR(game.lastExpenses + game.lastEmiPaid, true)}</span>
          </div>
        </div>
        <div className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dfe3dc] flex items-center justify-between gap-1">
          <div>
            <div className="text-[10.5px] font-semibold text-[#52606d]">Credit · Sync</div>
            <div className="text-[14px] font-black tabular-nums">{game.creditScore} <span className="text-[11px] font-semibold text-[#52606d]">{terms.rating}</span></div>
          </div>
          <Cloud className={`w-4 h-4 shrink-0 ${cloudSynced ? 'text-[#0f766e]' : 'text-[#94a3b8]'}`} />
        </div>
      </div>

      {/* Scrollable Body */}
      <main className="flex-1 overflow-y-auto px-3 py-3 max-w-[1040px] w-full mx-auto space-y-3">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <section className="bg-white border border-[#d6dad4] rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-[14.5px]">City Localities</h2>
                <button
                  type="button"
                  onClick={() => setTab('market')}
                  className="text-[12px] font-bold text-[#0f766e] cursor-pointer"
                >
                  {game.listings.length} {game.listings.length === 1 ? 'deal' : 'deals'} open →
                </button>
              </div>
              <CityMapSvg
                localities={game.localities}
                listings={game.listings}
                selectedId={selectedLocId}
                onSelect={setSelectedLocId}
              />
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <div className="font-bold text-[13.5px]">{selectedLoc.name}</div>
                  <div className="text-[11.5px] text-[#52606d]">{selectedLoc.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMarketLocFilter(selectedLoc.id);
                    setTab('market');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0f766e] text-white text-[12px] font-bold cursor-pointer shrink-0"
                >
                  Filter Deals
                </button>
              </div>
            </section>

            <div className="space-y-3">
              <SparkChart
                title="Net Worth Trajectory"
                latestLabel={formatINR(nw)}
                values={game.netWorthHistory}
                color="#0f766e"
                isCurrency
              />
              <SparkChart
                title="Market Price Index"
                latestLabel={`${game.market.index.toFixed(2)}× (${phase.label})`}
                values={game.market.history}
                color={phase.color}
              />
            </div>

            <section className="bg-white border border-[#d6dad4] rounded-2xl p-3 space-y-2">
              <h2 className="font-bold text-[14.5px]">Portfolio Snapshot</h2>
              <div className="grid grid-cols-3 gap-2 text-[12px] tabular-nums">
                <div className="p-2 rounded-lg bg-[#f3f4f1]">
                  <div className="text-[#52606d]">Assets</div>
                  <strong className="text-[14px]">{formatINR(assetsVal, true)}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#f3f4f1]">
                  <div className="text-[#52606d]">Debt</div>
                  <strong className="text-[14px] text-[#b91c1c]">{formatINR(debtVal, true)}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#f3f4f1]">
                  <div className="text-[#52606d]">Units</div>
                  <strong className="text-[14px]">{game.properties.length}</strong>
                </div>
              </div>
              {(vacantOfferCount > 0 || activeBuildsCount > 0) && (
                <button
                  type="button"
                  onClick={() => setTab('portfolio')}
                  className="w-full py-2 rounded-xl bg-[#fef9eb] border border-[#ecd9a6] text-[#92620f] text-[12.5px] font-bold cursor-pointer"
                >
                  {vacantOfferCount > 0 ? `${vacantOfferCount} ${vacantOfferCount === 1 ? 'unit' : 'units'} waiting for tenant offer` : ''}
                  {vacantOfferCount > 0 && activeBuildsCount > 0 ? ' · ' : ''}
                  {activeBuildsCount > 0 ? `${activeBuildsCount} build/reno active` : ''} → Open Portfolio
                </button>
              )}
            </section>

            <section className="bg-white border border-[#d6dad4] rounded-2xl p-3 space-y-1.5">
              <h2 className="font-bold text-[14.5px]">Recent Activity</h2>
              <div className="max-h-[164px] overflow-y-auto divide-y divide-[#eef0ec]">
                {game.alerts.slice(0, 10).map((a) => (
                  <div key={a.id} className="py-1.5 text-[12px]">
                    <span
                      className={`font-bold mr-1.5 ${
                        a.kind === 'good'
                          ? 'text-[#15803d]'
                          : a.kind === 'bad'
                            ? 'text-[#b91c1c]'
                            : a.kind === 'warn'
                              ? 'text-[#b45309]'
                              : 'text-[#0f766e]'
                      }`}
                    >
                      {dateLabel(a.month)}
                    </span>
                    <span className="text-[#334155]">{a.text}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'market' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center bg-white p-2.5 rounded-xl border border-[#d6dad4]">
              <select
                value={marketLocFilter}
                onChange={(e) => setMarketLocFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#cfd5cd] bg-[#f8f9f7] text-[12.5px] font-semibold"
              >
                <option value="all">All Localities</option>
                {game.localities.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
              <select
                value={marketTypeFilter}
                onChange={(e) => setMarketTypeFilter(e.target.value as 'all' | PropertyTypeId)}
                className="px-2.5 py-1.5 rounded-lg border border-[#cfd5cd] bg-[#f8f9f7] text-[12.5px] font-semibold"
              >
                <option value="all">All Types</option>
                {(Object.keys(PROPERTY_TYPES) as PropertyTypeId[]).map((t) => (
                  <option key={t} value={t}>{PROPERTY_TYPES[t].label}</option>
                ))}
              </select>
              <span className="text-[12px] text-[#52606d] ml-auto tabular-nums">
                {filteredListings.length} listings
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredListings.map((ls) => {
                const loc = getLocality(game, ls.localityId);
                const price = ls.negotiatedPrice ?? ls.askingPrice;
                const deltaPct = Math.round(((ls.fairValue - price) / ls.fairValue) * 100);
                const tagCls =
                  ls.tag === 'auction'
                    ? 'bg-[#fef3c7] text-[#92400e]'
                    : ls.tag === 'deal'
                      ? 'bg-[#dcfce7] text-[#166534]'
                      : ls.tag === 'risky'
                        ? 'bg-[#fee2e2] text-[#991b1b]'
                        : 'bg-[#e2e8f0] text-[#334155]';
                return (
                  <div
                    key={ls.id}
                    className="bg-white border border-[#d6dad4] rounded-2xl p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10.5px] font-bold uppercase px-1.5 py-0.5 rounded ${tagCls}`}>
                          {ls.tag}
                        </span>
                        <span className="text-[11px] font-semibold text-[#52606d]">
                          Cond {ls.condition}% · {ls.area} sq.ft
                        </span>
                      </div>
                      <h3 className="font-bold text-[14.5px] mt-1.5">{ls.title}</h3>
                      <div className="text-[11.5px] text-[#52606d]">{loc.name} · {PROPERTY_TYPES[ls.type].label}</div>
                      <div className="mt-2 flex items-baseline justify-between tabular-nums">
                        <span className="text-[17px] font-black">{formatINR(price)}</span>
                        <span className={`text-[12px] font-bold ${deltaPct >= 0 ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                          {deltaPct >= 0 ? `${deltaPct}% under fair` : `${Math.abs(deltaPct)}% over`}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setNegModalId(ls.id)}
                        className="flex-1 py-2 rounded-lg border border-[#cfd5cd] bg-[#f8f9f7] hover:bg-[#eef0ec] text-[12.5px] font-bold cursor-pointer"
                      >
                        {ls.negotiatedPrice ? 'Locked' : 'Negotiate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuyModalId(ls.id)}
                        className="flex-1 py-2 rounded-lg bg-[#0f766e] hover:bg-[#0d655e] text-white text-[12.5px] font-bold cursor-pointer"
                      >
                        Buy
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'portfolio' && (
          <div className="space-y-2.5">
            {game.properties.length === 0 ? (
              <div className="bg-white border border-[#d6dad4] rounded-2xl p-6 text-center text-[13.5px] text-[#52606d]">
                No properties owned yet. Head to Market to buy your first property or plot.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {game.properties.map((p) => {
                  const loc = getLocality(game, p.localityId);
                  const hasOffers = p.type !== 'plot' && !p.tenant && !p.renovation && p.tenantOffers.length > 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPropModalId(p.id)}
                      className="bg-white border border-[#d6dad4] hover:border-[#0f766e] rounded-2xl p-3.5 text-left cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#e6f4f1] text-[#0f766e]">
                          {PROPERTY_TYPES[p.type].label}
                        </span>
                        {p.renovation ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#dbeafe] text-[#1d4ed8]">
                            {p.renovation.kind === 'build' ? 'Building' : 'Upgrading'} ({p.renovation.monthsLeft}m)
                          </span>
                        ) : p.type === 'plot' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#fef3c7] text-[#92400e]">
                            Ready to Build
                          </span>
                        ) : hasOffers ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#fee2e2] text-[#b91c1c]">
                            3 Tenant Offers
                          </span>
                        ) : p.tenant ? (
                          <span className="text-[11px] font-bold text-[#15803d]">
                            Rented · {formatINR(p.tenant.monthlyRent, true)}/mo
                          </span>
                        ) : null}
                      </div>
                      <div>
                        <div className="font-bold text-[15px]">{p.title}</div>
                        <div className="text-[12px] text-[#52606d]">
                          {loc.name} · Value {formatINR(p.value)} · Cond {Math.round(p.condition)}%
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'bank' && (
          <div className="space-y-3">
            <section className="bg-white border border-[#d6dad4] rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12.5px] tabular-nums">
              <div>
                <div className="text-[#52606d]">Credit Score</div>
                <div className="text-[22px] font-black text-[#0f766e]">{game.creditScore}</div>
              </div>
              <div>
                <div className="text-[#52606d]">Rating</div>
                <div className="text-[17px] font-bold">{terms.rating}</div>
              </div>
              <div>
                <div className="text-[#52606d]">Loan Rate</div>
                <div className="text-[17px] font-bold">{(effRate * 100).toFixed(2)}% p.a.</div>
              </div>
              <div>
                <div className="text-[#52606d]">Total Debt</div>
                <div className="text-[17px] font-black text-[#b91c1c]">{formatINR(debtVal)}</div>
              </div>
            </section>

            {game.noLoansAllowed ? (
              <div className="bg-[#fef9eb] border border-[#ecd9a6] rounded-2xl p-4 text-[13px] text-[#92620f] font-semibold">
                Cash Only Scenario active — bank borrowing is disabled.
              </div>
            ) : game.loans.length === 0 ? (
              <div className="bg-white border border-[#d6dad4] rounded-2xl p-5 text-[13px] text-[#52606d]">
                Debt-free! You can take equity top-up loans inside any property in Portfolio.
              </div>
            ) : (
              <div className="space-y-2">
                {game.loans.map((ln) => (
                  <div
                    key={ln.id}
                    className="bg-white border border-[#d6dad4] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="tabular-nums">
                      <div className="font-bold text-[14px]">{ln.propTitle}</div>
                      <div className="text-[12px] text-[#52606d]">
                        Balance <strong>{formatINR(ln.remaining)}</strong> · EMI {formatINR(ln.emi)}/mo ·{' '}
                        {(ln.annualRate * 100).toFixed(2)}% · {ln.monthsLeft} mo left
                      </div>
                      {ln.missedCount > 0 && (
                        <div className="text-[11.5px] font-bold text-[#b91c1c] mt-0.5">
                          Warning: {ln.missedCount}/3 EMIs missed!
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={game.cash < Math.min(ln.remaining, 200000)}
                        onClick={() => {
                          mutateGame((draft) => {
                            const r = prepayLoan(draft, ln.id, 200000);
                            playRealtySfx(r.ok ? 'accept' : 'error', sfxOk, sfxVolume);
                            return r;
                          }, true);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#cfd5cd] bg-[#f8f9f7] text-[12px] font-bold cursor-pointer disabled:opacity-45"
                      >
                        Prepay ₹2 L
                      </button>
                      <button
                        type="button"
                        disabled={game.cash < ln.remaining}
                        onClick={() => {
                          mutateGame((draft) => {
                            const r = prepayLoan(draft, ln.id, ln.remaining);
                            playRealtySfx(r.ok ? 'accept' : 'error', sfxOk, sfxVolume);
                            return r;
                          }, true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0f766e] text-white text-[12px] font-bold cursor-pointer disabled:opacity-45"
                      >
                        Close Loan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'rivals' && (
          <div className="space-y-2">
            {rivalRows.map((row, idx) => (
              <div
                key={row.name}
                className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                  row.isYou
                    ? 'bg-[#e6f4f1] border-[#0f766e]'
                    : 'bg-white border-[#d6dad4]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-[#182026] text-white text-[12.5px] font-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[14.5px] truncate">{row.name}</div>
                    <div className="text-[11.5px] text-[#52606d] truncate">
                      {row.style} · {row.props} props · {row.note}
                    </div>
                  </div>
                </div>
                <div className="text-[15.5px] font-black text-[#0f766e] tabular-nums shrink-0">
                  {formatINR(row.nw)}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Bottom Tab Bar (Mobile-first, crisp on desktop too) */}
      <nav className="bg-white border-t border-[#d6dad4] grid grid-cols-5 shrink-0">
        {(
          [
            { id: 'overview', label: 'Home', icon: LayoutDashboard },
            { id: 'market', label: 'Market', icon: Store },
            { id: 'portfolio', label: 'Portfolio', icon: Building2, badge: vacantOfferCount },
            { id: 'bank', label: 'Bank', icon: Landmark },
            { id: 'rivals', label: 'Rivals', icon: Users },
          ] as Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`realty-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`relative py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-bold cursor-pointer ${
                active ? 'text-[#0f766e] bg-[#eef7f5]' : 'text-[#52606d]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {Boolean(item.badge && item.badge > 0) && (
                <span className="absolute top-1.5 right-3 sm:right-8 w-4 h-4 rounded-full bg-[#b91c1c] text-white text-[9.5px] font-black flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] px-4 py-2 rounded-full bg-[#182026] text-white text-[12.5px] font-semibold shadow-lg pointer-events-none">
          {toast}
        </div>
      )}

      {/* Modals */}
      {propModalTarget && (
        <RealtyPropertyModal
          game={game}
          prop={propModalTarget}
          onAcceptTenant={(pid, oid) => {
            mutateGame((draft) => {
              const r = acceptTenantOffer(draft, pid, oid);
              playRealtySfx(r.ok ? 'accept' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onRefreshOffers={(pid) => {
            mutateGame((draft) => {
              const r = refreshTenantOffers(draft, pid);
              playRealtySfx(r.ok ? 'tick' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onEvictTenant={(pid) => {
            mutateGame((draft) => {
              const r = evictTenant(draft, pid);
              playRealtySfx(r.ok ? 'tick' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onStartBuild={(pid, planId: BuildPlanId) => {
            mutateGame((draft) => {
              const r = startPlotConstruction(draft, pid, planId);
              playRealtySfx(r.ok ? 'build' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onStartRenovation={(pid, action: 'repair' | UpgradeId) => {
            mutateGame((draft) => {
              const r = startRenovation(draft, pid, action);
              playRealtySfx(r.ok ? 'upgrade' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onTakeTopUp={(pid, amt) => {
            mutateGame((draft) => {
              const r = takeTopUpLoan(draft, pid, amt);
              playRealtySfx(r.ok ? 'coin' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onRequestSell={(p) => setSellConfirmProp(p)}
          onClose={() => setPropModalId(null)}
        />
      )}

      {buyModalTarget && (
        <BuyListingModal
          game={game}
          listing={buyModalTarget}
          onConfirm={(downPct, tenure) => {
            mutateGame((draft) => {
              const r = buyListing(draft, buyModalTarget.id, downPct, tenure);
              playRealtySfx(r.ok ? 'buy' : 'error', sfxOk, sfxVolume);
              if (r.ok) {
                setBuyModalId(null);
                setTab('portfolio');
              }
              return r;
            }, true);
          }}
          onClose={() => setBuyModalId(null)}
        />
      )}

      {negModalTarget && (
        <NegotiateModal
          listing={negModalTarget}
          onOffer={(amt) => {
            mutateGame((draft) => {
              const r = negotiateListing(draft, negModalTarget.id, amt);
              playRealtySfx(r.status === 'accepted' ? 'accept' : r.status === 'rejected' ? 'error' : 'tick', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onBuyNow={() => {
            const id = negModalTarget.id;
            setNegModalId(null);
            setBuyModalId(id);
          }}
          onClose={() => setNegModalId(null)}
        />
      )}

      {sellConfirmProp && (
        <ConfirmModal
          title="Sell Property?"
          body={`Sell ${sellConfirmProp.title} at current market value ${formatINR(sellConfirmProp.value)} (minus 2.5% fee, loan payoff & tenant deposit refund)?`}
          confirmLabel="Confirm Sale"
          danger
          onConfirm={() => {
            const pid = sellConfirmProp.id;
            setSellConfirmProp(null);
            setPropModalId(null);
            mutateGame((draft) => {
              const r = sellProperty(draft, pid);
              playRealtySfx(r.ok ? 'coin' : 'error', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
          onCancel={() => setSellConfirmProp(null)}
        />
      )}

      {game.pendingEvent && !game.ended && (
        <EventModal
          event={game.pendingEvent}
          onChoose={(idx) => {
            mutateGame((draft) => {
              const r = resolveEventChoice(draft, idx);
              playRealtySfx('tick', sfxOk, sfxVolume);
              return r;
            }, true);
          }}
        />
      )}

      {showMilestones && (
        <MilestonesModal
          realtySave={realtySave}
          onTogglePerk={handleTogglePerk}
          onClose={() => setShowMilestones(false)}
        />
      )}

      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}

      {game.ended && game.endSummary && (
        <EndRunModal
          summary={game.endSummary}
          onPlayAgain={handleStartNew}
          onBackTitle={() => setScreen('title')}
        />
      )}
    </div>
  );
};
