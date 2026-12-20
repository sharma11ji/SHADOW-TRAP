import React from 'react';
import { Award, Check, Coins, Gem } from 'lucide-react';
import { ACHIEVEMENTS } from '../game/constants';
import { getAchievementProgress } from '../game/storage';
import type { SaveData } from '../game/types';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface AchievementsModalProps {
  save: SaveData;
  onClaimAchievement: (achievementId: string) => void;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  save,
  onClaimAchievement,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const unlockedCount = save.unlockedAchievements.length;

  return (
    <ModalShell
      title={hi ? 'उपलब्धियाँ' : 'Achievements'}
      ariaLabel="Achievements"
      maxWidthClass="max-w-[900px]"
      closeLabel="Close achievements"
      headerRight={
        <span className={`${UI.chip} text-[#CBD5E1]`}>
          <Award className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span>
            {unlockedCount}/{ACHIEVEMENTS.length}
          </span>
        </span>
      }
      onClose={onClose}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {ACHIEVEMENTS.map((ach) => {
          const progress = Math.min(ach.target, getAchievementProgress(save, ach.id));
          const pct = Math.round((progress / Math.max(1, ach.target)) * 100);
          const unlocked = save.unlockedAchievements.includes(ach.id);
          const claimed = save.claimedAchievements.includes(ach.id);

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
                    <h3 className="text-[13px] font-semibold text-[#F8FAFC] truncate leading-tight">
                      {hi ? ach.hindiTitle : ach.title}
                    </h3>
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
    </ModalShell>
  );
};
