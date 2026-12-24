import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Coins,
  Crown,
  Flame,
  Gift,
  Sparkles,
} from 'lucide-react';
import { formatCountdownMs, getMsUntilNextDailyReset, getTodayDateKey } from '../game/daily';
import {
  evaluateLoginStreak,
  LOGIN_STREAK_REWARDS,
  type ClaimLoginRewardResult,
} from '../game/loginStreak';
import type { SaveData } from '../game/types';
import { CurrencyChips, ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface DailyLoginStreakModalProps {
  save: SaveData;
  onClaim: () => ClaimLoginRewardResult | void;
  onClose: () => void;
}

export const DailyLoginStreakModal: React.FC<DailyLoginStreakModalProps> = ({
  save,
  onClaim,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const [dateKey, setDateKey] = useState<string>(() => getTodayDateKey());
  const [countdownMs, setCountdownMs] = useState<number>(() => getMsUntilNextDailyReset());
  const [justClaimed, setJustClaimed] = useState<{
    coins: number;
    embers: number;
    streakDay: number;
    isMilestone: boolean;
  } | null>(null);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const nextKey = getTodayDateKey(now);
      setDateKey((prev) => (prev === nextKey ? prev : nextKey));
      setCountdownMs(getMsUntilNextDailyReset(now));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const evaluation = evaluateLoginStreak(save.loginStreak, dateKey);
  const displayMultiplier = evaluation.bonusMultiplier;
  const completedInCycle =
    evaluation.status === 'claimed_today' || evaluation.status === 'clock_rollback'
      ? evaluation.cycleDay
      : evaluation.effectiveCurrentStreak === 0
        ? 0
        : evaluation.cycleDay - 1;

  const handleClaimClick = () => {
    if (!evaluation.canClaim) return;
    const res = onClaim();
    if (res && res.claimed) {
      setJustClaimed({
        coins: res.rewardCoins,
        embers: res.rewardEmbers,
        streakDay: res.streakDay,
        isMilestone: res.isMilestone,
      });
    } else {
      setJustClaimed({
        coins: evaluation.rewardCoins,
        embers: evaluation.rewardEmbers,
        streakDay: evaluation.activeStreakDay,
        isMilestone: evaluation.isMilestone,
      });
    }
  };

  return (
    <ModalShell
      title={hi ? 'दैनिक लॉगिन स्ट्रीक' : 'Daily Login Streak'}
      ariaLabel={hi ? 'दैनिक लॉगिन स्ट्रीक' : 'Daily Login Streak'}
      testId="daily-login-streak-modal"
      maxWidthClass="max-w-[760px]"
      closeLabel={hi ? 'बंद करें' : 'Close'}
      headerRight={
        <CurrencyChips
          coins={save.totalCoins}
          embers={save.totalEmbers ?? 0}
          extra={
            <span
              data-testid="login-streak-countdown"
              className={`${UI.chip} text-[#38BDF8] hidden sm:inline-flex`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatCountdownMs(countdownMs)}</span>
            </span>
          }
        />
      }
      onBackdropClick={onClose}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2.5">
        {/* Streak Summary Banner */}
        <div className="grid grid-cols-3 gap-2">
          <div className={`${UI.card} px-2.5 py-2 flex items-center gap-2 min-w-0`}>
            <div className="w-8 h-8 rounded-[8px] bg-[#FB923C]/15 border border-[#FB923C]/30 flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4 text-[#FB923C]" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] text-[#94A3B8] leading-none truncate">
                {hi ? 'वर्तमान स्ट्रीक' : 'Current Streak'}
              </div>
              <div
                data-testid="login-streak-current"
                className="text-[16px] font-bold text-[#F8FAFC] leading-tight tabular-nums mt-0.5"
              >
                {evaluation.effectiveCurrentStreak}{' '}
                <span className="text-[12px] font-medium text-[#94A3B8]">
                  {hi ? 'दिन' : evaluation.effectiveCurrentStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
            </div>
          </div>

          <div className={`${UI.card} px-2.5 py-2 flex items-center gap-2 min-w-0`}>
            <div className="w-8 h-8 rounded-[8px] bg-[#A78BFA]/15 border border-[#A78BFA]/30 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-[#A78BFA]" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] text-[#94A3B8] leading-none truncate">
                {hi ? 'सर्वश्रेष्ठ' : 'Best Streak'}
              </div>
              <div
                data-testid="login-streak-best"
                className="text-[16px] font-bold text-[#F8FAFC] leading-tight tabular-nums mt-0.5"
              >
                {evaluation.longestStreak}{' '}
                <span className="text-[12px] font-medium text-[#94A3B8]">
                  {hi ? 'दिन' : evaluation.longestStreak === 1 ? 'day' : 'days'}
                </span>
              </div>
            </div>
          </div>

          <div className={`${UI.card} px-2.5 py-2 flex items-center gap-2 min-w-0`}>
            <div className="w-8 h-8 rounded-[8px] bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 text-[#38BDF8]" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] text-[#94A3B8] leading-none truncate">
                {hi ? 'कुल क्लेम' : 'Total Claims'}
              </div>
              <div className="text-[16px] font-bold text-[#F8FAFC] leading-tight tabular-nums mt-0.5">
                {evaluation.totalClaims}
                {displayMultiplier > 1 && (
                  <span className="ml-1.5 text-[12px] font-semibold text-[#FBBF24]">
                    {displayMultiplier.toFixed(1)}x
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Status Notices (missed day reset or clock rollback) */}
        {evaluation.missedDayReset && evaluation.canClaim && (
          <div className="px-2.5 py-1.5 rounded-[8px] bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#FDE68A] text-[12px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#FBBF24]" />
            <span>
              {hi
                ? 'एक दिन छूट गया — स्ट्रीक दिन 1 से फिर शुरू हुई। आपका सर्वश्रेष्ठ रिकॉर्ड सुरक्षित है।'
                : 'A day was missed — streak reset to Day 1. Your best streak record is preserved.'}
            </span>
          </div>
        )}

        {evaluation.status === 'clock_rollback' && (
          <div className="px-2.5 py-1.5 rounded-[8px] bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-[#FDA4AF] text-[12px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#FB7185]" />
            <span>
              {hi
                ? 'डिवाइस की तारीख पिछले क्लेम से पुरानी दिख रही है। अगला इनाम लेने के लिए सही तारीख सेट करें।'
                : 'Device date looks earlier than your last claim. Check your clock to unlock the next reward.'}
            </span>
          </div>
        )}

        {/* 7-Day Escalating Reward Track */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {LOGIN_STREAK_REWARDS.map((tier) => {
            const coins = Math.round(tier.coins * displayMultiplier);
            const embers = Math.round(tier.embers * displayMultiplier);
            const isClaimed = tier.day <= completedInCycle;
            const isTodayTarget = evaluation.canClaim && tier.day === evaluation.cycleDay;
            const isMilestone = Boolean(tier.isMilestone);

            const cardClass = isTodayTarget
              ? isMilestone
                ? 'bg-[#2A1D3D] border-2 border-[#FBBF24] shadow-[0_0_16px_rgba(251,191,36,0.25)]'
                : 'bg-[#241B40] border-2 border-[#8B5CF6] shadow-[0_0_14px_rgba(139,92,246,0.25)]'
              : isClaimed
                ? 'bg-[#122621]/90 border border-[#10B981]/45'
                : isMilestone
                  ? 'bg-[#1C1829]/95 border border-[#FBBF24]/40'
                  : 'bg-[#141624]/80 border border-white/[0.07]';

            return (
              <div
                key={tier.day}
                data-testid={`login-streak-day-${tier.day}`}
                className={`relative rounded-[10px] p-2 flex flex-col items-center justify-between gap-1.5 min-h-[108px] transition-all ${cardClass} ${
                  isMilestone ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <div className="w-full flex items-center justify-between gap-1">
                  <span
                    className={`text-[12px] font-bold leading-none ${
                      isTodayTarget
                        ? 'text-[#F8FAFC]'
                        : isClaimed
                          ? 'text-[#6EE7B7]'
                          : isMilestone
                            ? 'text-[#FCD34D]'
                            : 'text-[#94A3B8]'
                    }`}
                  >
                    {hi ? `दिन ${tier.day}` : `D${tier.day}`}
                  </span>
                  {isClaimed ? (
                    <span className="w-4 h-4 rounded-full bg-[#10B981] text-[#052E16] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  ) : isMilestone ? (
                    <Sparkles className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                  ) : null}
                </div>

                <div className="flex flex-col items-center gap-1 w-full">
                  <div className="flex items-center gap-1 text-[13px] font-bold text-[#F8FAFC] tabular-nums leading-none">
                    <Coins className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                    <span>{coins}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[13px] font-bold text-[#FED7AA] tabular-nums leading-none">
                    <Flame className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
                    <span>{embers}</span>
                  </div>
                </div>

                <div className="text-[12px] leading-none font-semibold text-center truncate w-full">
                  {isClaimed ? (
                    <span className="text-[#6EE7B7]">{hi ? 'मिला' : 'Claimed'}</span>
                  ) : isTodayTarget ? (
                    <span className="text-[#C4B5FD]">{hi ? 'आज!' : 'Today'}</span>
                  ) : isMilestone ? (
                    <span className="text-[#FCD34D]">{hi ? 'बोनस' : 'Bonus'}</span>
                  ) : (
                    <span className="text-[#64748B]">{hi ? 'लॉक' : 'Next'}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Action / Confirmation */}
        <div className={`${UI.card} p-2.5 flex flex-col sm:flex-row items-center justify-between gap-2.5`}>
          {evaluation.canClaim ? (
            <>
              <div className="flex items-center gap-2 text-[13px] text-[#E2E8F0] min-w-0">
                <Gift className="w-5 h-5 text-[#A78BFA] shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#F8FAFC] leading-tight">
                    {hi
                      ? `दिन ${evaluation.activeStreakDay} का इनाम तैयार है!`
                      : `Day ${evaluation.activeStreakDay} reward is ready!`}
                    {evaluation.isMilestone && (
                      <span className="ml-1.5 text-[#FBBF24]">
                        {hi ? '• बड़ा बोनस' : '• Milestone'}
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-[#94A3B8] leading-tight mt-0.5 tabular-nums">
                    +{evaluation.rewardCoins} {hi ? 'कॉइन्स' : 'Coins'} · +{evaluation.rewardEmbers}{' '}
                    {hi ? 'एम्बर्स' : 'Embers'}
                    {displayMultiplier > 1
                      ? hi
                        ? ` (${displayMultiplier.toFixed(1)}x स्ट्रीक बोनस)`
                        : ` (${displayMultiplier.toFixed(1)}x streak bonus)`
                      : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="claim-login-reward-btn"
                onClick={handleClaimClick}
                className={`${UI.btnPrimary} w-full sm:w-auto px-5`}
              >
                <Gift className="w-4 h-4 shrink-0" />
                <span>{hi ? 'इनाम लें' : 'Claim Reward'}</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 text-[13px] min-w-0">
                <span className="w-7 h-7 rounded-full bg-[#10B981]/20 border border-[#10B981]/45 flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4 text-[#34D399]" />
                </span>
                <div className="min-w-0">
                  <div
                    data-testid="login-streak-claimed-msg"
                    className={`font-semibold leading-tight ${
                      evaluation.status === 'clock_rollback'
                        ? 'text-[#FDA4AF]'
                        : 'text-[#6EE7B7]'
                    }`}
                  >
                    {evaluation.status === 'clock_rollback'
                      ? hi
                        ? 'डिवाइस तारीख की जाँच करें'
                        : 'Check device date to claim'
                      : justClaimed
                        ? hi
                          ? `+${justClaimed.coins} कॉइन्स और +${justClaimed.embers} एम्बर्स मिले!`
                          : `Claimed +${justClaimed.coins} Coins & +${justClaimed.embers} Embers!`
                        : hi
                          ? 'आज का इनाम लिया जा चुका है'
                          : "Today's reward already claimed"}
                  </div>
                  <div className="text-[12px] text-[#94A3B8] leading-tight mt-0.5 tabular-nums">
                    {evaluation.status === 'clock_rollback'
                      ? hi
                        ? `अंतिम क्लेम: ${evaluation.lastClaimDateKey}`
                        : `Last claim date: ${evaluation.lastClaimDateKey}`
                      : hi
                        ? `अगला लॉगिन इनाम: ${formatCountdownMs(countdownMs)}`
                        : `Next reward unlocks in ${formatCountdownMs(countdownMs)}`}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="login-streak-done-btn"
                onClick={onClose}
                className={`${UI.btnSecondary} w-full sm:w-auto px-4`}
              >
                {hi ? 'ठीक है' : 'Done'}
              </button>
            </>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
