import React, { useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Crown,
  Flame,
  Ghost,
  Lock,
  ShieldAlert,
  Skull,
  Sparkles,
  Star,
  Swords,
  Trophy,
} from 'lucide-react';
import { WORLDS } from '../game/constants';
import { ALL_LEVEL_META } from '../game/levels';
import { MILESTONES } from '../game/realty/data';
import { formatINR } from '../game/realty/engine';
import { SPECIAL_CHALLENGES } from '../game/specialChallenges';
import { getSecretMissionProgress, isSecretBossUnlocked } from '../game/storage';
import { TROLL_LEVELS, TROLL_TAGLINE } from '../game/troll/levels';
import { getClearedTrollCount, getTotalTrollStars } from '../game/troll/progression';
import type {
  SaveData,
  ShadowChallengeDef,
  SpecialChallengeDef,
  WorldId,
} from '../game/types';
import { SECRET_BOSS_LEVEL, SECRET_MISSIONS, SHADOW_CHALLENGES } from '../game/v3data';
import { CurrencyChips, ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

type ModesTab = 'special_trials' | 'survival' | 'time_attack' | 'challenges' | 'secrets';

interface GameModesModalProps {
  save: SaveData;
  onStartSpecialChallenge: (challenge: SpecialChallengeDef) => void;
  onStartSurvival: (worldId: WorldId) => void;
  onStartTimeAttack: (levelNumber: number) => void;
  onStartShadowChallenge: (challenge: ShadowChallengeDef) => void;
  onStartSecretBoss: () => void;
  onClaimSecretMission: (missionId: string) => void;
  onToggleGhostReplay: () => void;
  onOpenReplays?: () => void;
  onOpenTroll: () => void;
  onOpenRealty: () => void;
  onClose: () => void;
}

export const GameModesModal: React.FC<GameModesModalProps> = ({
  save,
  onStartSpecialChallenge,
  onStartSurvival,
  onStartTimeAttack,
  onStartShadowChallenge,
  onStartSecretBoss,
  onClaimSecretMission,
  onToggleGhostReplay,
  onOpenReplays,
  onOpenTroll,
  onOpenRealty,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const trollStars = getTotalTrollStars(save.trollMode);
  const trollCleared = getClearedTrollCount(save.trollMode);
  const trollDeaths = save.trollMode?.totalDeaths ?? 0;
  const realtyBest = save.realtyRush?.bestNetWorth ?? 0;
  const realtyBadges = save.realtyRush?.unlockedMilestones.length ?? 0;
  const [activeTab, setActiveTab] = useState<ModesTab>('special_trials');
  const [survivalWorld, setSurvivalWorld] = useState<WorldId>('forest');
  const [taWorld, setTaWorld] = useState<WorldId>('forest');

  const secretBossReady = isSecretBossUnlocked(save);
  const taLevels = ALL_LEVEL_META.filter((m) => m.worldId === taWorld);
  const bossEncounters = SPECIAL_CHALLENGES.filter((c) => c.category === 'boss_encounter');
  const specialLevels = SPECIAL_CHALLENGES.filter((c) => c.category === 'special_level');

  const leaderboardEntries = Object.entries(save.timeAttackBests)
    .map(([lvl, time]) => ({
      levelNumber: Number(lvl),
      bestTime: time,
      meta: ALL_LEVEL_META.find((m) => m.number === Number(lvl)),
    }))
    .sort((a, b) => a.bestTime - b.bestTime)
    .slice(0, 6);

  const tabs: ModalTabItem[] = [
    {
      id: 'special_trials',
      label: hi ? 'ट्रायल्स' : 'Trials',
      icon: <Sparkles className="w-4 h-4" />,
      testId: 'modes-tab-special_trials',
    },
    {
      id: 'survival',
      label: hi ? 'सर्वाइवल' : 'Survival',
      icon: <Swords className="w-4 h-4" />,
      testId: 'modes-tab-survival',
    },
    {
      id: 'time_attack',
      label: hi ? 'टाइम' : 'Time Run',
      icon: <Clock className="w-4 h-4" />,
      testId: 'modes-tab-time_attack',
    },
    {
      id: 'challenges',
      label: hi ? 'शैडो' : 'Shadow',
      icon: <ShieldAlert className="w-4 h-4" />,
      testId: 'modes-tab-challenges',
    },
    {
      id: 'secrets',
      label: hi ? 'गुप्त' : 'Secrets',
      icon: <Crown className="w-4 h-4" />,
      testId: 'modes-tab-secrets',
    },
  ];

  return (
    <ModalShell
      title={hi ? 'चुनौती मोड्स' : 'Trials & Modes'}
      ariaLabel="Game Modes Hub"
      maxWidthClass="max-w-[960px]"
      closeLabel="Close game modes"
      headerRight={<CurrencyChips coins={save.totalCoins} gems={save.totalGems} />}
      tabs={tabs}
      activeTabId={activeTab}
      onSelectTab={(id) => setActiveTab(id as ModesTab)}
      onClose={onClose}
    >
      {/* SPECIAL & BOSS TRAP TRIALS */}
      {activeTab === 'special_trials' && (
        <div className="flex flex-col gap-2.5">
          {/* TROLL MODE ENTRY CARD */}
          <div
            data-testid="modes-troll-card"
            className="rounded-[10px] border-[2px] border-[#1b2a49] p-3 flex flex-wrap items-center justify-between gap-2.5 text-[#1b2a49] shadow-[0_3px_0_#0f182c]"
            style={{
              backgroundColor: '#dde8ef',
              backgroundImage:
                'linear-gradient(to right, rgba(194,209,219,0.75) 1px, transparent 1px), linear-gradient(to bottom, rgba(194,209,219,0.75) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-[9px] bg-[#e0245e] border-[2px] border-[#1b2a49] flex items-center justify-center shrink-0 text-[#f7fbfd]">
                <Skull className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-[15px] font-black text-[#1b2a49] leading-tight">
                    {hi ? 'ट्रॉल मोड' : 'Troll Mode'}
                  </h3>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#1b2a49] text-[#f6c000] text-[11px] font-bold tabular-nums">
                    <Star className="w-3 h-3 fill-[#f6c000]" />
                    {trollStars}/{TROLL_LEVELS.length * 3}
                  </span>
                  <span className="text-[11px] font-bold text-[#e0245e] tabular-nums">
                    {trollCleared}/{TROLL_LEVELS.length} · {trollDeaths} {hi ? 'मौतें' : 'deaths'}
                  </span>
                </div>
                <p className="text-[12px] font-semibold text-[#1b2a49]/90 mt-0.5">
                  {TROLL_TAGLINE}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="open-troll-mode-btn"
              onClick={onOpenTroll}
              className="h-9 px-3.5 rounded-[8px] bg-[#2bb673] hover:bg-[#24a165] border-[2px] border-[#1b2a49] shadow-[0_2px_0_#1b2a49] text-[#f7fbfd] font-bold text-[13px] cursor-pointer active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap shrink-0"
            >
              {trollCleared > 0 ? (hi ? 'जारी रखें' : 'Play') : hi ? 'खेलें' : 'Play'}
            </button>
          </div>

          {/* REALTY RUSH ENTRY CARD */}
          <div
            data-testid="modes-realty-card"
            className="rounded-[10px] border-[2px] border-[#0f766e] bg-[#f3f4f1] p-3 flex flex-wrap items-center justify-between gap-2.5 text-[#182026] shadow-[0_3px_0_#0b4f4a]"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-[9px] bg-[#0f766e] flex items-center justify-center shrink-0 text-white">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-[15px] font-black text-[#182026] leading-tight">
                    {hi ? 'रियल्टी रश' : 'Realty Rush'}
                  </h3>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#182026] text-white text-[11px] font-bold tabular-nums">
                    <Trophy className="w-3 h-3 text-[#f59e0b]" />
                    {realtyBadges}/{MILESTONES.length}
                  </span>
                  {realtyBest > 0 && (
                    <span className="text-[11px] font-bold text-[#0f766e] tabular-nums">
                      Best {formatINR(realtyBest, true)}
                    </span>
                  )}
                </div>
                <p className="text-[12px] font-semibold text-[#52606d] mt-0.5">
                  {hi
                    ? 'प्लॉट पर निर्माण करें, किरायेदार चुनें और प्रॉपर्टी साम्राज्य बनाएँ।'
                    : 'Develop plots, pick tenants with deposits & build a ₹10 Cr empire.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="open-realty-rush-btn"
              onClick={onOpenRealty}
              className="h-9 px-3.5 rounded-[8px] bg-[#0f766e] hover:bg-[#0d655e] text-white font-bold text-[13px] cursor-pointer active:translate-y-[1px] transition-all whitespace-nowrap shrink-0"
            >
              {save.realtyRush?.activeRun && !save.realtyRush.activeRun.ended
                ? hi ? 'जारी रखें' : 'Resume'
                : hi ? 'खेलें' : 'Play'}
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#A78BFA]">
                {hi ? 'बॉस मुकाबले (4)' : 'Boss Encounters (4)'}
              </h3>
              <span className="text-[12px] text-[#94A3B8]">
                {hi ? '3 सील तोड़ें' : 'Break 3 Seals'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {bossEncounters.map((ch) => {
                const done = save.completedShadowChallenges.includes(ch.id);
                const tierLabel = ['I', 'II', 'III', 'IV'][ch.tier - 1] ?? 'I';
                return (
                  <div
                    key={ch.id}
                    className={`p-2 rounded-[10px] border flex flex-col justify-between gap-1.5 ${
                      done
                        ? 'bg-[#1D1C31]/90 border-[#38BDF8]/40'
                        : 'bg-[#181A29]/90 border-white/[0.08]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-[13px] font-bold text-[#F8FAFC] truncate">
                          {hi ? ch.hindiTitle : ch.title}
                        </h4>
                        <span className="text-[12px] font-semibold text-[#A78BFA] tabular-nums shrink-0">
                          Tier {tierLabel}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#94A3B8] truncate mt-0.5">{ch.subtitle}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                      <span className="text-[12px] font-semibold text-[#38BDF8] tabular-nums">
                        +{ch.rewardCoins}c · +{ch.rewardGems}g
                      </span>
                      <button
                        type="button"
                        data-testid={`start-special-${ch.id}`}
                        onClick={() => onStartSpecialChallenge(ch)}
                        className={done ? UI.btnSecondarySm : UI.btnPrimaryXs}
                      >
                        {done && <Check className="w-3.5 h-3.5 text-[#38BDF8]" />}
                        <span>{done ? (hi ? 'फिर लड़ें' : 'Rematch') : hi ? 'चुनौती' : 'Challenge'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#38BDF8]">
                {hi ? 'विशेष स्तर (5)' : 'Special Trials (5)'}
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {specialLevels.map((ch) => {
                const done = save.completedShadowChallenges.includes(ch.id);
                const tierLabel = ['I', 'II', 'III', 'IV'][ch.tier - 1] ?? 'I';
                return (
                  <div
                    key={ch.id}
                    className={`p-2 rounded-[10px] border flex flex-col justify-between gap-1.5 ${
                      done
                        ? 'bg-[#1D1C31]/90 border-[#38BDF8]/40'
                        : 'bg-[#181A29]/90 border-white/[0.08]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="font-display text-[13px] font-bold text-[#F8FAFC] truncate">
                          {hi ? ch.hindiTitle : ch.title}
                        </h4>
                        <span className="text-[12px] font-semibold text-[#38BDF8] tabular-nums shrink-0">
                          {tierLabel}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#94A3B8] truncate mt-0.5">{ch.subtitle}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                      <span className="text-[12px] font-semibold text-[#CBD5E1] tabular-nums">
                        +{ch.rewardCoins}c · +{ch.rewardGems}g
                      </span>
                      <button
                        type="button"
                        data-testid={`start-special-${ch.id}`}
                        onClick={() => onStartSpecialChallenge(ch)}
                        className={done ? UI.btnSecondarySm : UI.btnPrimaryXs}
                      >
                        {done && <Check className="w-3.5 h-3.5 text-[#38BDF8]" />}
                        <span>{done ? (hi ? 'दोबारा' : 'Replay') : hi ? 'खेलें' : 'Play'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SURVIVAL MODE */}
      {activeTab === 'survival' && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-1.5">
            <div className={`${UI.card} p-2 text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'सर्वश्रेष्ठ वेव' : 'Best Wave'}</div>
              <div className="font-display text-[18px] font-bold text-[#A78BFA] tabular-nums">
                {save.survivalBestWave}
              </div>
            </div>
            <div className={`${UI.card} p-2 text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'पराजित' : 'Best Kills'}</div>
              <div className="font-display text-[18px] font-bold text-[#38BDF8] tabular-nums">
                {save.survivalBestKills}
              </div>
            </div>
            <div className={`${UI.card} p-2 flex flex-col justify-center text-center`}>
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'वेव 5' : 'Wave 5'}</div>
              <div className="text-[12px] font-semibold text-[#F8FAFC] truncate">
                {hi ? 'शून्य संहारक' : 'Void Reaper'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {WORLDS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSurvivalWorld(w.id)}
                className={`p-2 rounded-[8px] border text-left transition-colors cursor-pointer active:scale-[0.97] ${
                  survivalWorld === w.id
                    ? 'bg-[#1D1C31] border-[#7C3AED] text-white'
                    : 'bg-[#181A29]/90 border-white/[0.08] text-[#CBD5E1] hover:border-white/20'
                }`}
              >
                <div className="text-[12px] font-semibold truncate">{w.name}</div>
              </button>
            ))}
          </div>

          <div className={`${UI.card} p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}>
            <p className="text-[13px] text-[#CBD5E1] leading-snug">
              {hi
                ? 'अंतहीन लहरों में छाया योद्धाओं से लड़ें। हर 2 वेव के बाद जीवन बहाल होता है।'
                : '+18 Coins & XP per wave. Refill hearts and energy between waves.'}
            </p>
            <button
              type="button"
              data-testid="start-survival-btn"
              onClick={() => onStartSurvival(survivalWorld)}
              className={`${UI.btnPrimary} h-9 shrink-0`}
            >
              <Flame className="w-4 h-4" />
              <span>{hi ? 'शुरू करें' : 'Start Survival'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TIME ATTACK MODE */}
      {activeTab === 'time_attack' && (
        <div className="flex flex-col gap-2">
          <div className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
            <div className="flex items-center gap-2 min-w-0 text-[12px] text-[#CBD5E1]">
              <Ghost className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span className="truncate">
                {hi ? 'अपने घोस्ट रीप्ले के साथ दौड़ें' : 'Race your recorded Best-Time Ghost Replay'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenReplays && (
                <button
                  type="button"
                  onClick={onOpenReplays}
                  className={UI.btnSecondarySm}
                >
                  {hi ? 'रिप्ले' : 'Replays'}
                </button>
              )}
              <button
                type="button"
                onClick={onToggleGhostReplay}
                className={save.ghostReplayEnabled ? UI.btnAccentBlueXs : UI.btnSecondarySm}
              >
                {save.ghostReplayEnabled
                  ? hi
                    ? 'घोस्ट: चालू'
                    : 'Ghost: ON'
                  : hi
                    ? 'घोस्ट: बंद'
                    : 'Ghost: OFF'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {WORLDS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setTaWorld(w.id)}
                className={`h-8 px-1.5 rounded-[8px] text-[12px] font-semibold truncate cursor-pointer border active:scale-[0.97] ${
                  taWorld === w.id
                    ? 'bg-[#7C3AED] border-[#A78BFA]/60 text-white'
                    : 'bg-[#181A29] border-white/[0.08] text-[#94A3B8] hover:text-white'
                }`}
              >
                {w.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {taLevels.map((lvl) => {
              const unlocked = lvl.number <= save.unlockedLevel;
              const best = save.timeAttackBests[lvl.number];
              const hasGhost = Boolean(save.ghostReplays[lvl.number]);
              return (
                <button
                  key={lvl.number}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onStartTimeAttack(lvl.number)}
                  className={`p-1.5 rounded-[8px] border text-left transition-colors active:scale-[0.97] ${
                    unlocked
                      ? 'bg-[#181A29]/90 border-white/[0.08] hover:border-[#38BDF8]/60 cursor-pointer'
                      : 'bg-[#11121C] border-white/[0.04] opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[13px] font-bold text-[#F8FAFC] tabular-nums">
                      Lv.{lvl.number}
                    </span>
                    {hasGhost && <Ghost className="w-3.5 h-3.5 text-[#38BDF8]" />}
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-[#64748B]" />}
                  </div>
                  <div className="text-[12px] font-semibold tabular-nums text-[#38BDF8] mt-0.5 truncate">
                    {best !== undefined ? `${best.toFixed(1)}s` : hi ? 'खेलें' : 'Race'}
                  </div>
                </button>
              );
            })}
          </div>

          {leaderboardEntries.length > 0 && (
            <div className={`${UI.card} p-2`}>
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#A78BFA] mb-1.5">
                <Trophy className="w-3.5 h-3.5" />
                <span>{hi ? 'लोकल रिकॉर्ड' : 'Local Bests'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {leaderboardEntries.map((entry, idx) => (
                  <div
                    key={entry.levelNumber}
                    className="px-2 py-1 rounded-[6px] bg-[#12131F] border border-white/[0.06] flex items-center justify-between text-[12px] tabular-nums"
                  >
                    <span className="text-[#E2E8F0] truncate">
                      #{idx + 1} Lv.{entry.levelNumber}
                    </span>
                    <span className="font-semibold text-[#38BDF8]">{entry.bestTime.toFixed(2)}s</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 10 SHADOW CHALLENGES */}
      {activeTab === 'challenges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {SHADOW_CHALLENGES.map((ch) => {
            const done = save.completedShadowChallenges.includes(ch.id);
            return (
              <div
                key={ch.id}
                className={`p-2 rounded-[10px] border flex flex-col justify-between gap-1.5 ${
                  done
                    ? 'bg-[#1D1C31]/90 border-[#38BDF8]/40'
                    : 'bg-[#181A29]/90 border-white/[0.08]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[13px] font-bold text-[#F8FAFC] truncate">
                      {hi ? ch.hindiTitle : ch.title}
                    </h3>
                    <span className="text-[12px] font-semibold text-[#38BDF8] tabular-nums shrink-0">
                      Lv.{ch.levelNumber} · {ch.timeLimitSec}s
                    </span>
                  </div>
                  <p className="text-[12px] text-[#94A3B8] truncate mt-0.5">
                    {hi ? ch.hindiDescription : ch.description}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                  <span className="text-[12px] font-semibold text-[#CBD5E1] tabular-nums">
                    +{ch.rewardCoins}c · +{ch.rewardGems}g
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartShadowChallenge(ch)}
                    className={done ? UI.btnSecondarySm : UI.btnPrimaryXs}
                  >
                    {done && <Check className="w-3.5 h-3.5 text-[#38BDF8]" />}
                    <span>{done ? (hi ? 'दोबारा' : 'Replay') : hi ? 'चुनौती' : 'Attempt'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SECRET MISSIONS & LEVEL 51 FINAL BOSS */}
      {activeTab === 'secrets' && (
        <div className="flex flex-col gap-2">
          <div
            className={`p-2.5 rounded-[10px] border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              secretBossReady
                ? 'bg-[#1D1C31] border-[#7C3AED]'
                : 'bg-[#181A29]/90 border-white/[0.08]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#A78BFA]">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>{hi ? `लेवल ${SECRET_BOSS_LEVEL} · गुप्त बॉस` : `Lv.${SECRET_BOSS_LEVEL} · Secret Boss`}</span>
              </div>
              <h3 className="font-display text-[14px] font-bold text-[#F8FAFC] truncate">
                {hi ? 'प्राचीन शिल्पी' : 'The Ancient Architect'}
              </h3>
              {!secretBossReady && (
                <div className="text-[12px] text-[#94A3B8] tabular-nums truncate">
                  {hi
                    ? `बॉस ${save.bossesDefeated.length}/5 · स्मृति ${save.discoveredMemories.length}/5 · कक्ष ${save.discoveredTreasureRooms.length}/3`
                    : `Bosses ${save.bossesDefeated.length}/5 · Memories ${save.discoveredMemories.length}/5 · Rooms ${save.discoveredTreasureRooms.length}/3`}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!secretBossReady}
              onClick={onStartSecretBoss}
              className={secretBossReady ? UI.btnPrimarySm : UI.btnDisabledSm}
            >
              {secretBossReady ? <Sparkles className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>
                {secretBossReady
                  ? save.secretBossDefeated
                    ? hi
                      ? 'फिर लड़ें'
                      : 'Rematch'
                    : hi
                      ? 'चुनौती'
                      : 'Challenge'
                  : hi
                    ? 'लॉक'
                    : 'Locked'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {SECRET_MISSIONS.map((m) => {
              const progress = Math.min(m.target, getSecretMissionProgress(save, m.id));
              const completed = save.completedSecretMissions.includes(m.id);
              const claimed = save.claimedSecretMissions.includes(m.id);
              return (
                <div
                  key={m.id}
                  className={`p-2 rounded-[10px] border flex flex-col justify-between gap-1.5 ${
                    claimed
                      ? 'bg-[#1D1C31]/80 border-[#38BDF8]/35'
                      : completed
                        ? 'bg-[#1D1C31] border-[#7C3AED]'
                        : 'bg-[#181A29]/90 border-white/[0.08]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-[13px] font-bold text-[#F8FAFC] truncate">
                        {hi ? m.hindiTitle : m.title}
                      </span>
                      <span className="text-[12px] font-semibold tabular-nums text-[#38BDF8] shrink-0">
                        {progress}/{m.target}
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#0D0E18] rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full bg-[#7C3AED]"
                        style={{ width: `${Math.min(100, (progress / m.target) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#CBD5E1] tabular-nums">
                      +{m.rewardCoins}c · +{m.rewardGems}g
                    </span>
                    {claimed ? (
                      <span className="text-[12px] font-semibold text-[#38BDF8] flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        {hi ? 'प्राप्त' : 'Claimed'}
                      </span>
                    ) : completed ? (
                      <button
                        type="button"
                        onClick={() => onClaimSecretMission(m.id)}
                        className={UI.btnPrimaryXs}
                      >
                        {hi ? 'लें' : 'Claim'}
                      </button>
                    ) : (
                      <span className="text-[12px] text-[#64748B]">
                        {hi ? 'प्रगति में' : 'Active'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ModalShell>
  );
};
