import React, { useState } from 'react';
import {
  Building2,
  Calendar,
  Castle,
  Check,
  Compass,
  Crown,
  Flame,
  Globe,
  Hammer,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  Mountain,
  Play,
  Shield,
  Skull,
  Star,
  Trees,
  Trophy,
} from 'lucide-react';
import { WORLDS } from '../game/constants';
import { getFeaturedDailyChallenge, getTodayDateKey } from '../game/daily';
import { ALL_LEVEL_META } from '../game/levels';
import {
  getCampaignProgressSummary,
  isNewGamePlusUnlocked,
  isSecretBossUnlocked,
} from '../game/storage';
import type { SaveData, WorldId } from '../game/types';
import { SECRET_BOSS_LEVEL } from '../game/v3data';
import { ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

interface LevelSelectModalProps {
  save: SaveData;
  currentLevel: number;
  onSelectLevel: (levelNumber: number) => void;
  onToggleNgPlus?: () => void;
  onEnterOpenWorld: () => void;
  onOpenModes: () => void;
  onOpenDaily: () => void;
  onOpenEndless: () => void;
  onOpenOnlineHub: () => void;
  onOpenLevelEditor: () => void;
  onOpenCommunity: () => void;
  onClose: () => void;
}

const WORLD_ICONS: Record<WorldId, React.ReactNode> = {
  forest: <Trees className="w-4 h-4 shrink-0" />,
  city: <Building2 className="w-4 h-4 shrink-0" />,
  underground: <Mountain className="w-4 h-4 shrink-0" />,
  castle: <Castle className="w-4 h-4 shrink-0" />,
  shadow: <Skull className="w-4 h-4 shrink-0" />,
};

const WORLD_SHORT_NAME: Record<WorldId, { en: string; hi: string }> = {
  forest: { en: 'Forest', hi: 'वन' },
  city: { en: 'City', hi: 'शहर' },
  underground: { en: 'Depths', hi: 'पाताल' },
  castle: { en: 'Castle', hi: 'दुर्ग' },
  shadow: { en: 'Shadow', hi: 'छाया' },
};

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  save,
  currentLevel,
  onSelectLevel,
  onToggleNgPlus,
  onEnterOpenWorld,
  onOpenModes,
  onOpenDaily,
  onOpenEndless,
  onOpenOnlineHub,
  onOpenLevelEditor,
  onOpenCommunity,
  onClose,
}) => {
  const summary = getCampaignProgressSummary(save, currentLevel);
  const initialWorldIdx = Math.min(
    4,
    Math.floor((Math.max(1, Math.min(50, summary.nextLevel)) - 1) / 10),
  );
  const [selectedRailId, setSelectedRailId] = useState<string>(WORLDS[initialWorldIdx].id);
  const hi = save.language === 'hi';

  const isModesView = selectedRailId === 'modes';
  const selectedWorldId = (isModesView ? WORLDS[initialWorldIdx].id : selectedRailId) as WorldId;

  const worldLevels = ALL_LEVEL_META.filter((m) => m.worldId === selectedWorldId);
  const selectedWorldSummary =
    summary.worlds.find((w) => w.world.id === selectedWorldId) ?? summary.worlds[0];
  const nextLevelMeta =
    ALL_LEVEL_META.find((m) => m.number === summary.nextLevel) ?? ALL_LEVEL_META[0];
  const secretBossReady = isSecretBossUnlocked(save);
  const ngPlusReady = isNewGamePlusUnlocked(save);
  const todayDaily = getFeaturedDailyChallenge(getTodayDateKey());
  const dailyClearedToday = save.completedDailyDates.includes(todayDaily.id);
  const endlessBestScore = save.endlessBestScore ?? 0;

  const railTabs: ModalTabItem[] = [
    ...summary.worlds.map((ws) => {
      const w = ws.world;
      return {
        id: w.id,
        label: hi ? WORLD_SHORT_NAME[w.id].hi : WORLD_SHORT_NAME[w.id].en,
        subLabel: ws.unlocked ? `${ws.completedCount}/10` : hi ? 'लॉक' : 'Locked',
        icon: ws.unlocked ? WORLD_ICONS[w.id] : <Lock className="w-3.5 h-3.5 shrink-0" />,
        testId: `world-card-${w.id}`,
      };
    }),
    {
      id: 'modes',
      label: hi ? 'मोड्स' : 'Modes',
      icon: <Layers className="w-4 h-4 shrink-0" />,
      testId: 'play-tab-modes',
    },
  ];

  const modeCards = [
    {
      testId: 'modes-tab-daily-card',
      title: hi ? 'दैनिक चुनौती' : 'Daily Run',
      subtitle: dailyClearedToday ? (hi ? 'आज पूर्ण' : 'Cleared') : `${todayDaily.maxTimeSec ?? 60}s`,
      icon: <Calendar className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'border-[#7C3AED]/55 bg-[#1D1C31]/90',
      onClick: () => {
        onClose();
        onOpenDaily();
      },
    },
    {
      testId: 'modes-tab-endless-card',
      title: hi ? 'अनंत' : 'Endless',
      subtitle: endlessBestScore > 0 ? `${endlessBestScore.toLocaleString()} pts` : hi ? 'उच्च स्कोर' : 'Trap Run',
      icon: <InfinityIcon className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'border-[#38BDF8]/45 bg-[#181D2E]/90',
      onClick: () => {
        onClose();
        onOpenEndless();
      },
    },
    {
      testId: 'enter-open-world-btn',
      title: hi ? 'ओपन वर्ल्ड' : 'Open World',
      subtitle: hi ? '5 क्षेत्र · 10 गुफा' : '5 Regions',
      icon: <Compass className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'border-white/[0.08] bg-[#181A29]/90',
      onClick: onEnterOpenWorld,
    },
    {
      testId: 'open-online-hub-btn',
      title: hi ? 'ऑनलाइन' : 'Online & PvP',
      subtitle: hi ? 'को-ऑप · मित्र' : 'Co-op · Arena',
      icon: <Globe className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'border-white/[0.08] bg-[#181A29]/90',
      onClick: () => {
        onClose();
        onOpenOnlineHub();
      },
    },
    {
      testId: 'open-modes-btn',
      title: hi ? 'चुनौतियाँ' : 'Trials',
      subtitle: hi ? 'बॉस · सर्वाइवल' : 'Boss · Arena',
      icon: <Flame className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'border-white/[0.08] bg-[#181A29]/90',
      onClick: () => {
        onClose();
        onOpenModes();
      },
    },
    {
      testId: 'open-level-editor-btn',
      title: hi ? 'क्रिएटर' : 'Editor',
      subtitle: hi ? 'लेवल बनाएँ' : 'Build & Share',
      icon: <Hammer className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'border-white/[0.08] bg-[#181A29]/90',
      onClick: () => {
        onClose();
        onOpenLevelEditor();
      },
    },
    {
      testId: 'open-community-btn',
      title: hi ? 'कम्युनिटी' : 'Community',
      subtitle: hi ? 'खिलाड़ी लेवल' : 'Creations',
      icon: <Star className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'border-white/[0.08] bg-[#181A29]/90',
      onClick: () => {
        onClose();
        onOpenCommunity();
      },
    },
  ];

  return (
    <ModalShell
      title={isModesView ? (hi ? 'मोड्स' : 'Modes') : hi ? 'अभियान' : 'Campaign'}
      ariaLabel={hi ? 'लेवल चयन' : 'Level Selection'}
      testId="level-select-modal"
      maxWidthClass="max-w-[940px]"
      closeLabel={hi ? 'बंद करें' : 'Close'}
      headerRight={
        <div className="flex items-center gap-1.5">
          {ngPlusReady && !isModesView && onToggleNgPlus && (
            <button
              type="button"
              data-testid="toggle-ng-plus-btn"
              onClick={onToggleNgPlus}
              className={save.ngPlusActive ? UI.btnPrimaryXs : UI.btnSecondarySm}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>
                {save.ngPlusActive
                  ? `NG+${Math.max(1, save.ngPlusCycle ?? 1)}`
                  : hi
                    ? 'NG+ बंद'
                    : 'NG+ Off'}
              </span>
            </button>
          )}
          <span className={`${UI.chip} text-[#CBD5E1] hidden sm:inline-flex`}>
            <Star className="w-3.5 h-3.5 text-[#38BDF8] fill-[#38BDF8]" />
            <span>
              {summary.totalStars}/{summary.maxStars}
            </span>
          </span>
        </div>
      }
      tabs={railTabs}
      activeTabId={selectedRailId}
      onSelectTab={setSelectedRailId}
      onClose={onClose}
    >
      {!isModesView ? (
        <div className="flex flex-col gap-2">
          {/* Compact Summary Row: progress bar + Play Lv.N */}
          <div
            data-testid="campaign-progress-summary"
            className="rounded-[10px] bg-[#181A29]/90 border border-white/[0.08] px-2.5 py-2 flex items-center gap-2.5"
          >
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-semibold text-[#F8FAFC] truncate">
                  {hi
                    ? `${selectedWorldSummary.world.hindiName}`
                    : selectedWorldSummary.world.name}
                </span>
                <span className="text-[#94A3B8] tabular-nums shrink-0">
                  {summary.completedLevelsCount}/{summary.totalLevels} ·{' '}
                  <span className="text-[#38BDF8]">{summary.percentComplete}%</span>
                </span>
              </div>
              <div
                className="h-1.5 w-full rounded-full bg-[#0C0D15] overflow-hidden"
                role="progressbar"
                aria-valuenow={summary.percentComplete}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={hi ? 'अभियान प्रगति' : 'Campaign completion'}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#38BDF8] transition-all duration-300"
                  style={{ width: `${summary.percentComplete}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              data-testid="continue-campaign-btn"
              onClick={() => onSelectLevel(nextLevelMeta.number)}
              className={UI.btnPrimarySm}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="tabular-nums">
                {hi ? `Lv.${nextLevelMeta.number}` : `Play Lv.${nextLevelMeta.number}`}
              </span>
            </button>
          </div>

          {/* 5 stage cards per row (64-72px high) */}
          <div className="grid grid-cols-5 gap-1.5">
            {worldLevels.map((lvl) => {
              const isUnlocked = lvl.number <= save.unlockedLevel;
              const progress = save.completedLevels[lvl.number];
              const isCurrent = lvl.number === summary.nextLevel && !progress;
              const stars = progress?.stars ?? 0;
              const isChallenge = lvl.levelRole === 'special_challenge';
              const isMilestoneBoss = lvl.levelRole === 'milestone_boss';

              return (
                <button
                  key={lvl.number}
                  type="button"
                  disabled={!isUnlocked}
                  aria-disabled={!isUnlocked}
                  data-testid={`level-card-${lvl.number}`}
                  onClick={() => {
                    if (!isUnlocked) return;
                    onSelectLevel(lvl.number);
                  }}
                  title={`${lvl.number}. ${lvl.title} — ${hi ? lvl.mechanicFocusHi : lvl.mechanicFocus}`}
                  className={`relative flex flex-col items-center justify-between p-1.5 rounded-[10px] border h-[68px] text-center transition-all duration-150 active:scale-[0.97] ${
                    isUnlocked
                      ? isCurrent
                        ? 'bg-[#1D1C31] border-[#7C3AED] hover:bg-[#24223D] cursor-pointer'
                        : 'bg-[#181A29]/90 border-white/[0.08] hover:border-[#38BDF8]/55 hover:bg-[#1E2134] cursor-pointer'
                      : 'bg-[#11121C]/75 border-white/[0.05] opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-0.5 leading-none">
                    {isMilestoneBoss ? (
                      <Crown className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" aria-label="Boss" />
                    ) : isChallenge ? (
                      <Flame className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-label="Challenge" />
                    ) : (
                      <span className="w-3.5 shrink-0" />
                    )}

                    {progress ? (
                      <Check className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-label="Completed" />
                    ) : !isUnlocked ? (
                      <Lock className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-label="Locked" />
                    ) : isCurrent ? (
                      <span className="w-2 h-2 rounded-full bg-[#7C3AED] shrink-0" />
                    ) : null}
                  </div>

                  <div className="font-display text-[17px] font-bold text-[#F8FAFC] tabular-nums leading-none">
                    {lvl.number}
                  </div>

                  <div
                    className="flex items-center justify-center gap-0.5"
                    aria-label={progress ? `${stars} of 3 stars` : undefined}
                  >
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-3 h-3 ${
                          s <= stars ? 'text-[#38BDF8] fill-[#38BDF8]' : 'text-[#334155]'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected World Info Row */}
          <div className="flex items-center justify-between gap-2 px-1 text-[12px] text-[#94A3B8]">
            <span className="truncate">
              {hi ? selectedWorldSummary.world.hindiSubtitle : selectedWorldSummary.world.subtitle}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums shrink-0 text-[#CBD5E1]">
              <Trophy
                className={`w-3.5 h-3.5 ${
                  selectedWorldSummary.rewardClaimed ? 'text-[#38BDF8]' : 'text-[#A78BFA]'
                }`}
              />
              {selectedWorldSummary.rewardClaimed
                ? hi
                  ? 'पूर्ण'
                  : 'Claimed'
                : `+${selectedWorldSummary.world.worldRewardCoins}c · +${selectedWorldSummary.world.worldRewardGems}g`}
            </span>
          </div>

          {/* Secret Final Boss Compact Card */}
          {secretBossReady && (
            <button
              type="button"
              onClick={() => onSelectLevel(SECRET_BOSS_LEVEL)}
              className="w-full px-3 h-10 rounded-[10px] bg-[#1C1730] hover:bg-[#231D3B] border border-[#7C3AED]/60 flex items-center justify-between transition-colors cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <span className="font-display text-[13px] font-bold text-[#F8FAFC] truncate">
                  {hi ? `लेवल ${SECRET_BOSS_LEVEL} · गुप्त बॉस` : `Level ${SECRET_BOSS_LEVEL} · Secret Boss`}
                </span>
              </div>
              <span className="text-[12px] font-semibold text-[#38BDF8] shrink-0">
                {hi ? 'खेलें' : 'Play'}
              </span>
            </button>
          )}
        </div>
      ) : (
        /* Modes tab inside Levels modal: 4 per row, 28px icon, 13px title, 1-line 12px subtitle */
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {modeCards.map((m) => (
            <button
              key={m.testId}
              type="button"
              data-testid={m.testId}
              onClick={m.onClick}
              className={`p-2 rounded-[10px] border hover:border-[#7C3AED]/60 text-left flex flex-col gap-1.5 transition-all cursor-pointer active:scale-[0.97] min-w-0 ${m.accent}`}
            >
              <div className="w-7 h-7 rounded-[7px] bg-white/[0.06] flex items-center justify-center shrink-0">
                {m.icon}
              </div>
              <div className="min-w-0">
                <div className="font-display text-[13px] font-bold text-[#F8FAFC] truncate leading-tight">
                  {m.title}
                </div>
                <div className="text-[12px] text-[#94A3B8] truncate leading-tight mt-0.5">
                  {m.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </ModalShell>
  );
};
