import React from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  Cloud,
  HelpCircle,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  DIFFICULTIES,
  MAX_EQUIPPED_PERKS,
  MILESTONES,
  PERKS,
  SCENARIOS,
} from '../../game/realty/data';
import { dateLabel, formatINR } from '../../game/realty/engine';
import { isPerkUnlocked, isScenarioUnlocked } from '../../game/realty/progression';
import type {
  DifficultyId,
  PerkId,
  RealtyRushSaveState,
  ScenarioId,
} from '../../game/realty/types';

interface RealtyTitleScreenProps {
  realtySave: RealtyRushSaveState;
  cloudSynced: boolean;
  difficulty: DifficultyId;
  scenarioId: ScenarioId;
  onSelectDifficulty: (id: DifficultyId) => void;
  onSelectScenario: (id: ScenarioId) => void;
  onTogglePerk: (id: PerkId) => void;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenMilestones: () => void;
  onOpenHelp: () => void;
  onExit: () => void;
}

export const RealtyTitleScreen: React.FC<RealtyTitleScreenProps> = ({
  realtySave,
  cloudSynced,
  difficulty,
  scenarioId,
  onSelectDifficulty,
  onSelectScenario,
  onTogglePerk,
  onStartNew,
  onContinue,
  onOpenMilestones,
  onOpenHelp,
  onExit,
}) => {
  const hasResume = Boolean(realtySave.activeRun && !realtySave.activeRun.ended);

  return (
    <div className="min-h-full bg-[#f3f4f1] text-[#182026] flex flex-col">
      {/* Top navigation */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-[#dde1da] bg-white/90 sticky top-0 z-10">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#cfd5cd] bg-white hover:bg-[#f3f4f1] text-[13px] font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              cloudSynced ? 'bg-[#e6f4f1] text-[#0f766e]' : 'bg-[#eef0ec] text-[#52606d]'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            {cloudSynced ? 'Cloud Synced' : 'Saved Locally'}
          </span>
          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#cfd5cd] bg-white text-[12px] font-semibold cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Guide
          </button>
        </div>
      </header>

      <main className="w-full max-w-[920px] mx-auto px-4 py-5 flex-1 space-y-5">
        {/* Hero Card with inline architectural skyline */}
        <section className="rounded-2xl bg-white border border-[#d6dad4] overflow-hidden shadow-sm">
          <div className="px-5 pt-5 pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#0f766e]">
                Real Estate Tycoon
              </div>
              <h1 className="text-[28px] sm:text-[34px] font-black tracking-tight leading-tight text-[#182026]">
                Realty Rush
              </h1>
              <p className="text-[13.5px] text-[#52606d] mt-1 max-w-[520px]">
                Buy undervalued deals, develop empty plots, pick tenants with deposits, and ride
                20-year market cycles into a property empire.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="px-3 py-2 rounded-xl bg-[#f3f4f1] border border-[#dfe3dc]">
                <div className="text-[11px] text-[#52606d]">Best Net Worth</div>
                <div className="text-[16px] font-black text-[#0f766e] tabular-nums">
                  {realtySave.bestNetWorth > 0 ? formatINR(realtySave.bestNetWorth) : '₹0'}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenMilestones}
                className="px-3 py-2 rounded-xl bg-[#fef9eb] border border-[#ecd9a6] text-[#92620f] hover:bg-[#fcf2d6] cursor-pointer text-left"
              >
                <div className="text-[11px] flex items-center gap-1 font-semibold">
                  <Trophy className="w-3.5 h-3.5" /> Badges
                </div>
                <div className="text-[15px] font-black tabular-nums">
                  {realtySave.unlockedMilestones.length}/{MILESTONES.length}
                </div>
              </button>
            </div>
          </div>

          <div className="bg-[#e8f0ed] border-t border-[#d6dad4]">
            <svg viewBox="0 0 800 112" className="w-full h-auto block" aria-hidden="true">
              <rect x="0" y="96" width="800" height="16" fill="#cfd9d3" />
              <g fill="#263842">
                <rect x="44" y="54" width="48" height="42" rx="2" />
                <rect x="108" y="34" width="60" height="62" rx="2" />
                <rect x="184" y="64" width="54" height="32" rx="2" />
                <rect x="256" y="20" width="68" height="76" rx="2" fill="#0f766e" />
                <rect x="342" y="48" width="58" height="48" rx="2" />
                <rect x="418" y="26" width="50" height="70" rx="2" />
                <rect x="486" y="58" width="64" height="38" rx="2" />
                <rect x="568" y="14" width="76" height="82" rx="2" fill="#1e3a5f" />
                <rect x="662" y="44" width="48" height="52" rx="2" />
                <rect x="726" y="62" width="42" height="34" rx="2" />
              </g>
              <g fill="#f3f4f1" opacity="0.55">
                <rect x="270" y="34" width="12" height="10" />
                <rect x="296" y="34" width="12" height="10" />
                <rect x="270" y="54" width="12" height="10" />
                <rect x="296" y="54" width="12" height="10" />
                <rect x="584" y="28" width="14" height="10" />
                <rect x="612" y="28" width="14" height="10" />
                <rect x="584" y="48" width="14" height="10" />
                <rect x="612" y="48" width="14" height="10" />
              </g>
            </svg>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          {hasResume && realtySave.activeRun && (
            <button
              type="button"
              data-testid="realty-continue-btn"
              onClick={onContinue}
              className="flex-1 py-3.5 px-5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                Continue ({dateLabel(realtySave.activeRun.month)} ·{' '}
                {formatINR(realtySave.activeRun.cash, true)} cash)
              </span>
            </button>
          )}
          <button
            type="button"
            data-testid="realty-start-btn"
            onClick={onStartNew}
            className={`py-3.5 px-6 rounded-xl font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer ${
              hasResume
                ? 'bg-[#182026] hover:bg-[#243038] text-white sm:w-[240px]'
                : 'flex-1 bg-[#0f766e] hover:bg-[#0d655e] text-white'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{hasResume ? 'Start Fresh Run' : 'Start Empire'}</span>
          </button>
        </div>

        {/* Difficulty */}
        <section className="bg-white border border-[#d6dad4] rounded-2xl p-4 space-y-2.5">
          <h2 className="text-[14px] font-bold">Difficulty</h2>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((id) => {
              const d = DIFFICULTIES[id];
              const active = difficulty === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectDifficulty(id)}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#e6f4f1] border-[#0f766e] text-[#0f524c]'
                      : 'bg-[#f8f9f7] border-[#dde1da] text-[#334155] hover:border-[#0f766e]/50'
                  }`}
                >
                  <div className="text-[13.5px] font-bold">{d.label}</div>
                  <div className="text-[11px] opacity-80 leading-snug mt-0.5">{d.desc}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Challenge Scenarios */}
        <section className="bg-white border border-[#d6dad4] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#0f766e]" /> Scenarios
            </h2>
            <span className="text-[11.5px] text-[#52606d]">
              {realtySave.completedScenarios.length}/{SCENARIOS.length} won
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SCENARIOS.map((sc) => {
              const unlocked = isScenarioUnlocked(realtySave, sc.id);
              const active = scenarioId === sc.id;
              const won = realtySave.completedScenarios.includes(sc.id);
              const reqLabel = sc.unlockMilestone
                ? MILESTONES.find((m) => m.id === sc.unlockMilestone)?.label
                : null;
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectScenario(sc.id)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    !unlocked
                      ? 'bg-[#f4f5f2] border-[#e2e5df] opacity-65 cursor-not-allowed'
                      : active
                        ? 'bg-[#e6f4f1] border-[#0f766e] cursor-pointer'
                        : 'bg-[#f8f9f7] border-[#dde1da] hover:border-[#0f766e]/60 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-bold text-[#182026]">{sc.label}</span>
                    {!unlocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#64748b] font-semibold">
                        <Lock className="w-3 h-3" /> Locked
                      </span>
                    ) : won ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#15803d] font-bold">
                        <Check className="w-3.5 h-3.5" /> Won
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-[#0f766e] tabular-nums">
                        Goal {formatINR(sc.targetNetWorth, true)}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#52606d] mt-1 leading-snug">{sc.tagline}</p>
                  {!unlocked && reqLabel && (
                    <div className="text-[11px] font-semibold text-[#b45309] mt-1">
                      Unlock via badge: {reqLabel}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Persistent Perks */}
        <section className="bg-white border border-[#d6dad4] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-bold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#b45309]" /> Carry-Over Perks
            </h2>
            <span className="text-[11.5px] font-semibold text-[#52606d] tabular-nums">
              Equipped {realtySave.equippedPerks.length}/{MAX_EQUIPPED_PERKS}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PERKS.map((perk) => {
              const unlocked = isPerkUnlocked(realtySave, perk.id);
              const eq = realtySave.equippedPerks.includes(perk.id);
              return (
                <button
                  key={perk.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onTogglePerk(perk.id)}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${
                    !unlocked
                      ? 'bg-[#f4f5f2] border-[#e2e5df] opacity-60 cursor-not-allowed'
                      : eq
                        ? 'bg-[#fef9eb] border-[#d99b1e] cursor-pointer'
                        : 'bg-[#f8f9f7] border-[#dde1da] hover:border-[#d99b1e]/70 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12.5px] font-bold">{perk.label}</span>
                    {!unlocked ? (
                      <Lock className="w-3.5 h-3.5 text-[#64748b]" />
                    ) : eq ? (
                      <span className="text-[10.5px] font-bold text-[#92620f]">ON</span>
                    ) : null}
                  </div>
                  <div className="text-[11.5px] text-[#52606d] mt-0.5 leading-snug">
                    {perk.shortDesc}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
