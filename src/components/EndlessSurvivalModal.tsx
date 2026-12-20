import React from 'react';
import { Check, Coins, Flame, Gem, Play, Sparkles, Trophy } from 'lucide-react';
import { SKIN_BY_ID, SURVIVAL_MILESTONES } from '../game/constants';
import { getLocalLeaderboard } from '../game/leaderboard';
import type { SaveData } from '../game/types';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface EndlessSurvivalModalProps {
  save: SaveData;
  onStartEndless: () => void;
  onClose: () => void;
}

export const EndlessSurvivalModal: React.FC<EndlessSurvivalModalProps> = ({
  save,
  onStartEndless,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const bestScore = save.endlessBestScore ?? 0;
  const bestDistance = save.endlessBestDistance ?? 0;
  const bestTime = save.endlessBestTime ?? 0;
  const totalRuns = save.endlessTotalRuns ?? 0;
  const claimedSet = new Set(save.claimedSurvivalMilestones ?? []);
  const localRecords = getLocalLeaderboard(save, 'endless_survival', 5);

  return (
    <ModalShell
      title={hi ? 'अनंत सर्वाइवल' : 'Endless Survival'}
      ariaLabel={hi ? 'अनंत सर्वाइवल' : 'Endless Survival'}
      testId="endless-survival-modal"
      maxWidthClass="max-w-[820px]"
      closeLabel={hi ? 'बंद करें' : 'Close'}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {/* Compact Top Row: Stats + Start */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 items-stretch">
          <div className={`${UI.card} p-2 text-center`}>
            <div className="text-[12px] text-[#94A3B8]">{hi ? 'स्कोर' : 'Best Score'}</div>
            <div data-testid="endless-best-score" className="font-display text-[15px] font-bold text-[#38BDF8] tabular-nums">
              {bestScore.toLocaleString()}
            </div>
          </div>
          <div className={`${UI.card} p-2 text-center`}>
            <div className="text-[12px] text-[#94A3B8]">{hi ? 'दूरी' : 'Distance'}</div>
            <div data-testid="endless-best-distance" className="font-display text-[15px] font-bold text-[#F8FAFC] tabular-nums">
              {bestDistance}m
            </div>
          </div>
          <div className={`${UI.card} p-2 text-center`}>
            <div className="text-[12px] text-[#94A3B8]">{hi ? 'समय' : 'Best Time'}</div>
            <div className="font-display text-[15px] font-bold text-[#A78BFA] tabular-nums">
              {bestTime.toFixed(1)}s
            </div>
          </div>
          <div className={`${UI.card} p-2 text-center`}>
            <div className="text-[12px] text-[#94A3B8]">{hi ? 'कुल रन' : 'Runs'}</div>
            <div className="font-display text-[15px] font-bold text-[#CBD5E1] tabular-nums">
              {totalRuns}
            </div>
          </div>
          <button
            type="button"
            data-testid="start-endless-survival-btn"
            onClick={onStartEndless}
            className={`${UI.btnPrimary} col-span-2 sm:col-span-1 h-auto min-h-[40px]`}
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{hi ? 'खेलें' : 'PLAY'}</span>
          </button>
        </div>

        {/* 2-Column Milestones & Local Leaderboard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className={`${UI.card} p-2 flex flex-col gap-1.5`}>
            <div className="flex items-center justify-between text-[12px] font-semibold text-[#F8FAFC]">
              <span className="inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#A78BFA]" />
                {hi ? 'मील के पत्थर' : 'Milestones'}
              </span>
              <span className="text-[#94A3B8] tabular-nums">
                {claimedSet.size}/{SURVIVAL_MILESTONES.length}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {SURVIVAL_MILESTONES.map((m) => {
                const currentVal = m.metric === 'distance' ? bestDistance : bestScore;
                const pct = Math.min(100, Math.round((currentVal / Math.max(1, m.target)) * 100));
                const done = claimedSet.has(m.id);
                const rewardSkin = m.unlocksSkinId ? SKIN_BY_ID[m.unlocksSkinId] : null;
                return (
                  <div key={m.id} className="p-1.5 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06] flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1 text-[12px]">
                      <span className="font-semibold text-[#F8FAFC] truncate flex items-center gap-1">
                        {done ? <Check className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" /> : <Sparkles className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />}
                        <span className="truncate">{hi ? m.hindiTitle : m.title}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#CBD5E1] tabular-nums shrink-0">
                        <Coins className="w-3 h-3 text-[#38BDF8]" />+{m.rewardCoins}
                        <Gem className="w-3 h-3 text-[#A78BFA]" />+{m.rewardGems}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-[#181A29] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#38BDF8]"
                          style={{ width: `${done ? 100 : pct}%` }}
                        />
                      </div>
                      <span className="text-[12px] text-[#94A3B8] tabular-nums shrink-0">
                        {rewardSkin ? (hi ? rewardSkin.hindiName : rewardSkin.name) : `${pct}%`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div data-testid="endless-local-leaderboard" className={`${UI.card} p-2 flex flex-col gap-1.5`}>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F8FAFC]">
              <Trophy className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{hi ? 'लोकल रिकॉर्ड' : 'Local Records'}</span>
            </div>

            {localRecords.length === 0 ? (
              <p className="text-[12px] text-[#94A3B8]">
                {hi ? 'पहला उच्च स्कोर बनाने के लिए खेलें।' : 'Complete a run to save your best score.'}
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {localRecords.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="px-2 py-1.5 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px] tabular-nums"
                  >
                    <span className="text-[#CBD5E1] truncate">
                      <span className={idx === 0 ? 'text-[#38BDF8] font-bold mr-1' : 'text-[#64748B] mr-1'}>
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-[#F8FAFC]">{entry.score.toLocaleString()}</span>
                    </span>
                    <span className="text-[#94A3B8] shrink-0">
                      {entry.distanceM ?? 0}m · {(entry.survivalTimeSec ?? 0).toFixed(1)}s
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
};
