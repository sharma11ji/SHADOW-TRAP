import React, { useMemo, useState } from 'react';
import { Award, Check, Coins, Gem } from 'lucide-react';
import { ACHIEVEMENTS } from '../game/constants';
import { getAchievementProgress } from '../game/storage';
import type { SaveData } from '../game/types';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

type AchievementFilter = 'all' | 'unclaimed' | 'claimed' | 'locked';

interface AchievementsModalProps {
  save: SaveData;
  onClaimAchievement: (achievementId: string) => void;
  onClaimAllAchievements?: () => void;
  onClose: () => void;
}

function getTierMeta(rewardCoins: number, rewardGems: number, hi: boolean): {
  label: string;
  color: string;
} {
  const value = rewardCoins + rewardGems * 40;
  if (value >= 550) return { label: hi ? 'गोल्ड' : 'Gold', color: '#F59E0B' };
  if (value >= 260) return { label: hi ? 'सिल्वर' : 'Silver', color: '#CBD5E1' };
  return { label: hi ? 'ब्रॉन्ज' : 'Bronze', color: '#D97706' };
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  save,
  onClaimAchievement,
  onClaimAllAchievements,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const [filter, setFilter] = useState<AchievementFilter>('all');
  const unlockedCount = save.unlockedAchievements.length;

  const unclaimedCount = useMemo(
    () =>
      ACHIEVEMENTS.filter(
        (ach) =>
          save.unlockedAchievements.includes(ach.id) &&
          !save.claimedAchievements.includes(ach.id),
      ).length,
    [save.unlockedAchievements, save.claimedAchievements],
  );

  const visibleAchievements = useMemo(() => {
    return ACHIEVEMENTS.filter((ach) => {
      const unlocked = save.unlockedAchievements.includes(ach.id);
      const claimed = save.claimedAchievements.includes(ach.id);
      if (filter === 'unclaimed') return unlocked && !claimed;
      if (filter === 'claimed') return claimed;
      if (filter === 'locked') return !unlocked;
      return true;
    });
  }, [filter, save.unlockedAchievements, save.claimedAchievements]);

  const filterItems: Array<{ id: AchievementFilter; label: string }> = [
    { id: 'all', label: hi ? 'सभी' : 'All' },
    { id: 'unclaimed', label: hi ? `लें (${unclaimedCount})` : `Claim (${unclaimedCount})` },
    { id: 'claimed', label: hi ? 'प्राप्त' : 'Claimed' },
    { id: 'locked', label: hi ? 'बाकी' : 'Locked' },
  ];

  return (
    <ModalShell
      title={hi ? 'उपलब्धियाँ' : 'Achievements'}
      ariaLabel="Achievements"
      maxWidthClass="max-w-[900px]"
      closeLabel="Close achievements"
      headerRight={
        <div className="flex items-center gap-1.5">
          {unclaimedCount >= 2 && onClaimAllAchievements && (
            <button
              type="button"
              onClick={onClaimAllAchievements}
              className={`${UI.btnPrimaryXs} h-7 px-2.5`}
            >
              {hi ? `सभी लें (${unclaimedCount})` : `Claim All (${unclaimedCount})`}
            </button>
          )}
          <span className={`${UI.chip} text-[#CBD5E1]`}>
            <Award className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>
              {unlockedCount}/{ACHIEVEMENTS.length}
            </span>
          </span>
        </div>
      }
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-4 gap-1 bg-[#0E0F1A] p-0.5 rounded-[8px] border border-white/[0.08]">
          {filterItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`h-7 rounded-[6px] text-[12px] font-semibold cursor-pointer transition-colors ${
                filter === item.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {visibleAchievements.length === 0 ? (
          <div className={`${UI.card} py-8 text-center text-[13px] text-[#94A3B8]`}>
            {hi ? 'इस फ़िल्टर में कोई उपलब्धि नहीं है।' : 'No achievements match this filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {visibleAchievements.map((ach) => {
              const progress = Math.min(ach.target, getAchievementProgress(save, ach.id));
              const pct = Math.round((progress / Math.max(1, ach.target)) * 100);
              const unlocked = save.unlockedAchievements.includes(ach.id);
              const claimed = save.claimedAchievements.includes(ach.id);
              const tier = getTierMeta(ach.rewardCoins, ach.rewardGems, hi);

              return (
                <div
                  key={ach.id}
                  className={`min-h-[60px] px-2.5 py-2 rounded-[10px] border flex flex-col justify-between gap-1.5 ${
                    unlocked && !claimed
                      ? 'bg-[#1D1C31]/95 border-[#7C3AED]'
                      : claimed
                        ? 'bg-[#16192A]/85 border-[#38BDF8]/30'
                        : 'bg-[#181A29]/90 border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: tier.color }}
                            title={tier.label}
                          />
                          <h3 className="text-[13px] font-semibold text-[#F8FAFC] truncate leading-tight">
                            {hi ? ach.hindiTitle : ach.title}
                          </h3>
                        </div>
                        <span className="text-[12px] font-semibold tabular-nums text-[#38BDF8] shrink-0">
                          {progress}/{ach.target}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full bg-[#0D0E18] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: claimed ? '#38BDF8' : '#7C3AED',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <span className="h-[24px] px-1.5 rounded-full bg-[#0E0F1A] border border-white/[0.07] inline-flex items-center gap-1 text-[12px] font-semibold text-[#CBD5E1]">
                        <Coins className="w-3 h-3 text-[#38BDF8]" />+{ach.rewardCoins}
                      </span>
                      <span className="h-[24px] px-1.5 rounded-full bg-[#0E0F1A] border border-white/[0.07] inline-flex items-center gap-1 text-[12px] font-semibold text-[#CBD5E1]">
                        <Gem className="w-3 h-3 text-[#A78BFA]" />+{ach.rewardGems}
                      </span>
                      <span className="text-[11px] font-semibold" style={{ color: tier.color }}>
                        {tier.label}
                      </span>
                    </div>

                    {claimed ? (
                      <span className="text-[12px] font-semibold text-[#38BDF8] flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        {hi ? 'प्राप्त' : 'Claimed'}
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onClaimAchievement(ach.id)}
                        className={UI.btnPrimaryXs}
                      >
                        {hi ? 'इनाम लें' : 'Claim'}
                      </button>
                    ) : (
                      <span className="text-[12px] text-[#64748B] truncate">
                        {hi ? 'प्रगति में' : 'In Progress'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalShell>
  );
};
