import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Backpack,
  Home,
  LogOut,
  Map as MapIcon,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { SKIN_BY_ID } from '../game/constants';
import type { GamePhase, Language, ParticleDensity, RunSnapshot } from '../game/types';
import { UI } from './uiTokens';
import { VictoryConfettiCanvas, type VictoryExternalBurst } from './VictoryConfettiCanvas';

interface GameModalsProps {
  phase: GamePhase;
  levelNumber: number;
  worldName: string;
  runSnapshot: RunSnapshot | null;
  language: Language;
  reducedEffects?: boolean;
  particleDensity?: ParticleDensity;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  phase,
  levelNumber,
  worldName,
  runSnapshot,
  language,
  reducedEffects = false,
  particleDensity = 'high',
  onResume,
  onRestart,
  onNextLevel,
  onOpenSettings,
  onReturnTitle,
}) => {
  const hi = language === 'hi';
  const prefersReducedMotion = useReducedMotion();
  const skipMotion = Boolean(reducedEffects || prefersReducedMotion);
  const starBurstIdRef = useRef(0);
  const [externalBurst, setExternalBurst] = useState<VictoryExternalBurst | null>(null);

  /* COMPACT CENTERED PAUSE MENU: RESUME full-width 40px, then 3 equal secondary buttons */
  if (phase === 'paused') {
    return (
      <div
        className={UI.backdrop}
        role="dialog"
        aria-modal="true"
        aria-label={hi ? 'पॉज़' : 'Paused'}
        data-testid="pause-modal"
      >
        <div className={`${UI.panel} max-w-[380px] p-3 sm:p-3.5`}>
          <div className="text-center mb-2.5">
            <h2 className="font-display text-[16px] font-bold tracking-wider text-[#F8FAFC] leading-tight">
              {hi ? 'पॉज़' : 'PAUSED'}
            </h2>
            <p className="text-[12px] text-[#94A3B8] mt-0.5 tabular-nums truncate">
              {worldName} · {hi ? `लेवल ${levelNumber}` : `Level ${levelNumber}`}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="pause-resume-btn"
              onClick={onResume}
              className={`${UI.btnPrimary} w-full h-10`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{hi ? 'जारी रखें' : 'RESUME'}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="pause-restart-btn"
                onClick={onRestart}
                className={`${UI.btnSecondary} w-full px-2 text-[12px] flex-col gap-0.5 py-1.5 h-auto min-h-[48px]`}
              >
                <RotateCcw className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="truncate max-w-full">{hi ? 'पुनः' : 'RESTART'}</span>
              </button>

              <button
                type="button"
                data-testid="pause-settings-btn"
                onClick={onOpenSettings}
                className={`${UI.btnSecondary} w-full px-2 text-[12px] flex-col gap-0.5 py-1.5 h-auto min-h-[48px]`}
              >
                <Settings className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <span className="truncate max-w-full">{hi ? 'सेटिंग्स' : 'SETTINGS'}</span>
              </button>

              <button
                type="button"
                data-testid="pause-menu-btn"
                onClick={onReturnTitle}
                className={`${UI.btnSecondary} w-full px-2 text-[12px] text-[#CBD5E1] flex-col gap-0.5 py-1.5 h-auto min-h-[48px]`}
              >
                <Home className="w-4 h-4 text-[#94A3B8] shrink-0" />
                <span className="truncate max-w-full">{hi ? 'मेनू' : 'MAIN MENU'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* COMPACT VICTORY MODAL */
  if (phase === 'victory' && runSnapshot) {
    const stars = runSnapshot.stars || 1;
    const worldReward = runSnapshot.worldCompletedReward;
    const isDailyRun = Boolean(runSnapshot.dailyChallengeId);
    const unlockedSkins = runSnapshot.newlyUnlockedSkins ?? [];
    const showRecordBanner = Boolean(runSnapshot.isNewPersonalRecord);
    const isHighCelebration =
      stars >= 3 || Boolean(runSnapshot.isGrandVictory) || Boolean(worldReward);
    const burstKey = `${runSnapshot.levelNumber}-${runSnapshot.clearTime.toFixed(2)}-${stars}`;
    const starColorClass = isHighCelebration
      ? 'text-[#FBBF24] fill-[#FBBF24]'
      : 'text-[#38BDF8] fill-[#38BDF8]';
    const starRingColor = isHighCelebration ? 'border-[#FBBF24]/70' : 'border-[#38BDF8]/70';

    return (
      <motion.div
        initial={skipMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: skipMotion ? 0 : 0.22, ease: 'easeOut' }}
        className={`${UI.backdrop} overflow-hidden`}
        role="dialog"
        aria-modal="true"
        aria-label={hi ? 'जीत' : 'Victory'}
        data-testid="victory-modal"
      >
        <VictoryConfettiCanvas
          stars={stars}
          isGrandVictory={runSnapshot.isGrandVictory}
          isNewPersonalRecord={showRecordBanner}
          hasWorldReward={Boolean(worldReward)}
          reducedEffects={skipMotion}
          particleDensity={particleDensity}
          burstKey={burstKey}
          externalBurst={externalBurst}
        />

        <motion.div
          key={burstKey}
          data-victory-card="true"
          initial={skipMotion ? false : { opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={
            skipMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 340, damping: 26, mass: 0.9 }
          }
          className={`${UI.panel} relative z-10 max-w-[400px] p-3 sm:p-3.5 overflow-y-auto ${
            isHighCelebration ? 'border-[#FBBF24]/35' : 'border-[#38BDF8]/25'
          }`}
        >
          {/* Subtle top sheen accent line */}
          {!skipMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-none absolute top-0 left-4 right-4 h-[2px] rounded-full bg-gradient-to-r from-transparent ${
                isHighCelebration ? 'via-[#FBBF24]' : 'via-[#38BDF8]'
              } to-transparent`}
            />
          )}

          <div className="text-center">
            <motion.div
              initial={skipMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: skipMotion ? 0 : 0.25, delay: skipMotion ? 0 : 0.08 }}
              className="text-[12px] font-medium text-[#38BDF8] tabular-nums truncate"
            >
              {isDailyRun
                ? hi
                  ? 'दैनिक चुनौती'
                  : 'Daily Challenge'
                : `${runSnapshot.worldName} · ${hi ? `लेवल ${runSnapshot.levelNumber}` : `Level ${runSnapshot.levelNumber}`}`}
            </motion.div>

            <motion.h2
              initial={skipMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: skipMotion ? 0 : 0.3, delay: skipMotion ? 0 : 0.12 }}
              className={`font-display text-[17px] font-bold mt-0.5 leading-tight ${
                isHighCelebration ? 'text-[#FEF3C7]' : 'text-[#F8FAFC]'
              }`}
            >
              {isDailyRun
                ? hi
                  ? 'चुनौती पूर्ण'
                  : 'Challenge Complete'
                : runSnapshot.isGrandVictory
                  ? hi
                    ? 'गेम पूर्ण'
                    : 'Victory'
                  : hi
                    ? 'लेवल पूर्ण'
                    : 'Level Complete'}
            </motion.h2>

            {showRecordBanner && (
              <motion.div
                data-testid="personal-record-banner"
                initial={skipMotion ? false : { opacity: 0, scale: 0.78, y: 4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={
                  skipMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 22, delay: 0.22 }
                }
                className="mt-1.5 px-2.5 h-[26px] rounded-full bg-[#1D1C31] border border-[#38BDF8]/45 inline-flex items-center justify-center gap-1 text-[12px] font-semibold text-[#38BDF8]"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>{hi ? 'नया व्यक्तिगत रिकॉर्ड' : 'New Personal Record'}</span>
              </motion.div>
            )}

            <div className="flex items-center justify-center gap-2 mt-2" aria-label={`${stars} of 3 stars`}>
              {[1, 2, 3].map((idx) => {
                const earned = idx <= stars;
                const delay = 0.16 + idx * 0.11;
                return (
                  <div key={idx} className="relative flex items-center justify-center w-6 h-6">
                    {earned && !skipMotion && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1.9, opacity: 0 }}
                        transition={{ duration: 0.55, delay, ease: 'easeOut' }}
                        className={`pointer-events-none absolute inset-0 rounded-full border ${starRingColor}`}
                      />
                    )}
                    <motion.button
                      type="button"
                      disabled={!earned || skipMotion}
                      aria-label={
                        earned
                          ? hi
                            ? `स्टार ${idx} पर जश्न मनाएँ`
                            : `Pop confetti from star ${idx}`
                          : undefined
                      }
                      onClick={(e) => {
                        if (!earned || skipMotion) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = (rect.left + rect.width * 0.5) / Math.max(1, window.innerWidth);
                        const y = (rect.top + rect.height * 0.5) / Math.max(1, window.innerHeight);
                        starBurstIdRef.current += 1;
                        setExternalBurst({
                          id: starBurstIdRef.current,
                          x,
                          y,
                          isHighTier: isHighCelebration,
                          count: 16,
                        });
                      }}
                      whileHover={earned && !skipMotion ? { scale: 1.18, rotate: 8 } : undefined}
                      whileTap={earned && !skipMotion ? { scale: 0.88 } : undefined}
                      initial={
                        skipMotion
                          ? false
                          : earned
                            ? { scale: 0.2, opacity: 0, rotate: -26, y: 6 }
                            : { scale: 0.85, opacity: 0 }
                      }
                      animate={{ scale: 1, opacity: 1, rotate: 0, y: 0 }}
                      transition={
                        skipMotion
                          ? { duration: 0 }
                          : earned
                            ? { type: 'spring', stiffness: 460, damping: 18, delay }
                            : { duration: 0.22, delay: 0.18 + idx * 0.06 }
                      }
                      className={`bg-transparent border-0 p-0 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] rounded-full ${
                        earned && !skipMotion ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <Star
                        className={`w-6 h-6 ${earned ? starColorClass : 'text-[#282B40]'}`}
                      />
                    </motion.button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
            <motion.div
              initial={skipMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: skipMotion ? 0 : 0.26, delay: skipMotion ? 0 : 0.28 }}
              className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]"
            >
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'समय' : 'Time'}</div>
              <div className="text-[15px] font-bold text-[#F8FAFC] tabular-nums">
                {runSnapshot.clearTime.toFixed(1)}s
              </div>
              {runSnapshot.newBestTime && (
                <div className="text-[12px] font-semibold text-[#38BDF8] leading-tight">
                  {hi ? 'रिकॉर्ड' : 'Best'}
                </div>
              )}
            </motion.div>

            <motion.div
              initial={skipMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: skipMotion ? 0 : 0.26, delay: skipMotion ? 0 : 0.34 }}
              className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]"
            >
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'सिक्के' : 'Coins'}</div>
              <div className="text-[15px] font-bold text-[#F8FAFC] tabular-nums">
                {isDailyRun && runSnapshot.dailyCompleted
                  ? `+${runSnapshot.dailyRewardCoins}`
                  : runSnapshot.coinsCollected}
              </div>
            </motion.div>

            <motion.div
              initial={skipMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: skipMotion ? 0 : 0.26, delay: skipMotion ? 0 : 0.4 }}
              className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]"
            >
              <div className="text-[12px] text-[#94A3B8]">
                {isDailyRun && runSnapshot.dailyCompleted ? (hi ? 'रत्न' : 'Gems') : 'XP'}
              </div>
              <div className="text-[15px] font-bold text-[#A78BFA] tabular-nums">
                {isDailyRun && runSnapshot.dailyCompleted
                  ? `+${runSnapshot.dailyRewardGems ?? 3}`
                  : `+${runSnapshot.xpEarned}`}
              </div>
            </motion.div>
          </div>

          {worldReward && (
            <motion.div
              data-testid="victory-world-reward"
              initial={skipMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={
                skipMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 24, delay: 0.44 }
              }
              className="mt-2 p-2 rounded-[8px] bg-[#19182D] border border-[#FBBF24]/40 flex items-start gap-2 text-left"
            >
              <Trophy className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
              <div className="min-w-0 text-[12px]">
                <div className="font-semibold text-[#F8FAFC]">
                  {hi ? `${worldReward.worldName} पूर्ण` : `${worldReward.worldName} Mastered`}
                </div>
                <div className="text-[#CBD5E1] tabular-nums">
                  +{worldReward.coins} {hi ? 'सिक्के' : 'Coins'} · +{worldReward.gems}{' '}
                  {hi ? 'रत्न' : 'Gems'} · {worldReward.relic}
                </div>
              </div>
            </motion.div>
          )}

          {unlockedSkins.length > 0 && (
            <motion.div
              initial={skipMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={
                skipMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 24, delay: worldReward ? 0.5 : 0.44 }
              }
              className="mt-2 p-2 rounded-[8px] bg-[#19182D] border border-[#38BDF8]/40 flex items-center gap-2 text-left"
            >
              <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <div className="min-w-0 text-[12px]">
                <div className="font-semibold text-[#F8FAFC]">
                  {hi ? 'नई स्किन अनलॉक' : 'Exclusive Skin Unlocked'}
                </div>
                <div className="text-[#CBD5E1] truncate">
                  {unlockedSkins
                    .map((id) => (hi ? SKIN_BY_ID[id]?.hindiName : SKIN_BY_ID[id]?.name) ?? id)
                    .join(' · ')}
                </div>
              </div>
            </motion.div>
          )}

          <motion.div
            initial={skipMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: skipMotion ? 0 : 0.25, delay: skipMotion ? 0 : 0.46 }}
            className="mt-3 grid grid-cols-2 gap-1.5"
          >
            <button
              type="button"
              onClick={onReturnTitle}
              className={`${UI.btnSecondary} w-full h-10`}
            >
              <Home className="w-4 h-4 text-[#94A3B8]" />
              <span>{hi ? 'मुख्य मेनू' : 'MAIN MENU'}</span>
            </button>

            {runSnapshot.gameMode === 'campaign' && !isDailyRun && !runSnapshot.isGrandVictory ? (
              <button
                type="button"
                data-start="true"
                onClick={onNextLevel}
                className={`${UI.btnPrimary} w-full h-10`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{hi ? 'अगला लेवल' : 'NEXT LEVEL'}</span>
              </button>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className={`${UI.btnPrimary} w-full h-10`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>{hi ? 'फिर खेलें' : 'PLAY AGAIN'}</span>
              </button>
            )}
          </motion.div>
        </motion.div>
      </motion.div>
    );
  }

  /* COMPACT GAME OVER / ENDLESS RUN SUMMARY MODAL */
  if (phase === 'gameover' && runSnapshot) {
    const isEndless = runSnapshot.gameMode === 'endless_survival';
    const endlessScore = runSnapshot.endlessScore ?? 0;
    const endlessDistance = runSnapshot.endlessDistanceM ?? 0;
    const endlessTime = runSnapshot.endlessSurvivalTimeSec ?? runSnapshot.clearTime;
    const highestScore = Math.max(endlessScore, runSnapshot.endlessPreviousBestScore ?? 0);
    const milestones = runSnapshot.survivalMilestonesEarned ?? [];
    const unlockedSkins = runSnapshot.newlyUnlockedSkins ?? [];

    return (
      <div
        className={UI.backdrop}
        role="dialog"
        aria-modal="true"
        aria-label={isEndless ? (hi ? 'रन समाप्त' : 'Run Complete') : hi ? 'गेम ओवर' : 'Game Over'}
        data-testid="gameover-modal"
        onClick={onRestart}
      >
        <div
          className={`${UI.panel} max-w-[390px] p-3 sm:p-3.5 overflow-y-auto`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-center">
            <div
              className={`text-[12px] font-medium tabular-nums ${
                isEndless ? 'text-[#38BDF8]' : 'text-[#F43F5E]'
              }`}
            >
              {isEndless
                ? hi
                  ? 'अनंत सर्वाइवल'
                  : 'Endless Survival'
                : `${runSnapshot.worldName} · ${hi ? `लेवल ${runSnapshot.levelNumber}` : `Level ${runSnapshot.levelNumber}`}`}
            </div>
            <h2 className="font-display text-[17px] font-bold text-[#F8FAFC] mt-0.5 leading-tight">
              {isEndless
                ? hi
                  ? 'रन पूर्ण'
                  : 'Run Complete'
                : hi
                  ? 'गेम ओवर'
                  : 'Defeated'}
            </h2>

            {runSnapshot.isNewPersonalRecord && (
              <div
                data-testid="personal-record-banner"
                className="mt-1.5 px-2.5 h-[26px] rounded-full bg-[#1D1C31] border border-[#38BDF8]/50 inline-flex items-center justify-center gap-1 text-[12px] font-semibold text-[#38BDF8]"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>{hi ? 'नया व्यक्तिगत रिकॉर्ड' : 'New Personal Record'}</span>
              </div>
            )}
          </div>

          {isEndless ? (
            <>
              <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
                <div className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]">
                  <div className="text-[12px] text-[#94A3B8]">{hi ? 'स्कोर' : 'Score'}</div>
                  <div className="text-[14px] font-bold text-[#38BDF8] tabular-nums">
                    {endlessScore.toLocaleString()}
                  </div>
                </div>
                <div className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]">
                  <div className="text-[12px] text-[#94A3B8]">{hi ? 'दूरी' : 'Dist'}</div>
                  <div className="text-[14px] font-bold text-[#F8FAFC] tabular-nums">
                    {endlessDistance}m
                  </div>
                </div>
                <div className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]">
                  <div className="text-[12px] text-[#94A3B8]">{hi ? 'समय' : 'Time'}</div>
                  <div className="text-[14px] font-bold text-[#CBD5E1] tabular-nums">
                    {endlessTime.toFixed(1)}s
                  </div>
                </div>
                <div className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]">
                  <div className="text-[12px] text-[#94A3B8]">{hi ? 'सर्वोच्च' : 'Best'}</div>
                  <div className="text-[14px] font-bold text-[#A78BFA] tabular-nums">
                    {highestScore.toLocaleString()}
                  </div>
                </div>
              </div>

              {milestones.length > 0 && (
                <div className="mt-2 p-2 rounded-[8px] bg-[#19182D] border border-[#7C3AED]/45 flex flex-col gap-0.5 text-left">
                  <div className="text-[12px] font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{hi ? 'मील का पत्थर अर्जित' : 'Milestone Reached'}</span>
                  </div>
                  {milestones.map((m) => (
                    <div key={m.id} className="text-[12px] text-[#CBD5E1] tabular-nums">
                      {m.title} · +{m.coins}c · +{m.gems}g
                    </div>
                  ))}
                </div>
              )}

              {unlockedSkins.length > 0 && (
                <div className="mt-2 p-2 rounded-[8px] bg-[#19182D] border border-[#38BDF8]/40 flex items-center gap-2 text-left">
                  <Sparkles className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <div className="min-w-0 text-[12px]">
                    <div className="font-semibold text-[#F8FAFC]">
                      {hi ? 'नई स्किन अनलॉक' : 'Exclusive Skin Unlocked'}
                    </div>
                    <div className="text-[#CBD5E1] truncate">
                      {unlockedSkins
                        .map((id) => (hi ? SKIN_BY_ID[id]?.hindiName : SKIN_BY_ID[id]?.name) ?? id)
                        .join(' · ')}
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-center">
              <div className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]">
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'समय' : 'Time'}</div>
                <div className="text-[15px] font-bold text-[#F8FAFC] tabular-nums">
                  {runSnapshot.clearTime.toFixed(1)}s
                </div>
              </div>
              <div className="p-2 rounded-[8px] bg-[#181A29] border border-white/[0.08]">
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'सिक्के' : 'Coins'}</div>
                <div className="text-[15px] font-bold text-[#38BDF8] tabular-nums">
                  {runSnapshot.coinsCollected}
                </div>
              </div>
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onReturnTitle}
              className={`${UI.btnSecondary} w-full h-10`}
            >
              <Home className="w-4 h-4 text-[#94A3B8]" />
              <span>{hi ? 'मुख्य मेनू' : 'MAIN MENU'}</span>
            </button>

            <button
              type="button"
              data-start="true"
              data-testid="gameover-retry-btn"
              onClick={onRestart}
              className={`${UI.btnPrimary} w-full h-10`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {isEndless
                  ? hi
                    ? 'फिर खेलें'
                    : 'PLAY AGAIN'
                  : hi
                    ? 'पुनः प्रयास'
                    : 'TRY AGAIN'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

interface OpenWorldPauseModalProps {
  zoneName: string;
  inDungeon: boolean;
  language: Language;
  onResume: () => void;
  onOpenWorldMap: () => void;
  onOpenInventory: () => void;
  onLeaveDungeon: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

export const OpenWorldPauseModal: React.FC<OpenWorldPauseModalProps> = ({
  zoneName,
  inDungeon,
  language,
  onResume,
  onOpenWorldMap,
  onOpenInventory,
  onLeaveDungeon,
  onOpenSettings,
  onReturnTitle,
}) => {
  const hi = language === 'hi';
  return (
    <div
      className={UI.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={hi ? 'पॉज़' : 'Paused'}
      data-testid="ow-pause-modal"
    >
      <div className={`${UI.panel} max-w-[390px] p-3 sm:p-3.5`}>
        <div className="text-center mb-2.5">
          <h2 className="font-display text-[16px] font-bold tracking-wider text-[#F8FAFC] leading-tight">
            {hi ? 'पॉज़' : 'PAUSED'}
          </h2>
          <p className="text-[12px] text-[#94A3B8] mt-0.5 truncate">{zoneName}</p>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className={`${UI.btnPrimary} w-full h-10`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{hi ? 'जारी रखें' : 'RESUME'}</span>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="ow-btn-map"
              onClick={onOpenWorldMap}
              className={`${UI.btnSecondary} w-full`}
            >
              <MapIcon className="w-4 h-4 text-[#38BDF8]" />
              <span>{hi ? 'नक्शा' : 'MAP'}</span>
            </button>
            <button
              type="button"
              data-testid="ow-btn-bag"
              onClick={onOpenInventory}
              className={`${UI.btnSecondary} w-full`}
            >
              <Backpack className="w-4 h-4 text-[#A78BFA]" />
              <span>{hi ? 'बैग' : 'BAG'}</span>
            </button>
          </div>

          {inDungeon && (
            <button
              type="button"
              onClick={onLeaveDungeon}
              className={`${UI.btnDangerSm} w-full h-9 text-[13px]`}
            >
              <LogOut className="w-4 h-4" />
              <span>{hi ? 'तहखाना छोड़ें' : 'LEAVE DUNGEON'}</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className={`${UI.btnSecondary} w-full`}
            >
              <Settings className="w-4 h-4 text-[#94A3B8]" />
              <span>{hi ? 'सेटिंग्स' : 'SETTINGS'}</span>
            </button>
            <button
              type="button"
              data-testid="ow-btn-exit"
              onClick={onReturnTitle}
              className={`${UI.btnSecondary} w-full text-[#CBD5E1]`}
            >
              <Home className="w-4 h-4 text-[#94A3B8]" />
              <span>{hi ? 'मुख्य मेनू' : 'MAIN MENU'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
