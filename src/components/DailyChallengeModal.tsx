import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Flame,
  Gem,
  Heart,
  Play,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { SKIN_BY_ID } from '../game/constants';
import {
  formatCountdownMs,
  getFeaturedDailyChallenge,
  getMsUntilNextDailyReset,
  getTodayDateKey,
} from '../game/daily';
import { getLocalLeaderboard } from '../game/leaderboard';
import type { DailyServerInfo } from '../game/onlineTypes';
import type { DailyChallengeDef, SaveData } from '../game/types';
import { onlineClient } from '../services/onlineClient';
import { ModalShell } from './ModalShell';
import { UI } from './uiTokens';

interface DailyChallengeModalProps {
  save: SaveData;
  isOnline?: boolean;
  onPlayChallenge: (challenge: DailyChallengeDef) => void;
  onClose: () => void;
}

export const DailyChallengeModal: React.FC<DailyChallengeModalProps> = ({
  save,
  isOnline = false,
  onPlayChallenge,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const [dateKey, setDateKey] = useState<string>(() => getTodayDateKey());
  const [countdownMs, setCountdownMs] = useState<number>(() => getMsUntilNextDailyReset());
  const [recordsTab, setRecordsTab] = useState<'local' | 'global'>('local');
  const [serverInfo, setServerInfo] = useState<DailyServerInfo | null>(null);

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

  useEffect(() => {
    if (!isOnline) {
      setServerInfo(null);
      return;
    }
    let active = true;
    onlineClient
      .fetchDailyServerInfo()
      .then((info) => {
        if (active) setServerInfo(info);
      })
      .catch(() => {
        if (active) setServerInfo(null);
      });
    return () => {
      active = false;
    };
  }, [isOnline, dateKey]);

  const effectiveDateKey = serverInfo?.dateKey ?? dateKey;
  const challenge = getFeaturedDailyChallenge(effectiveDateKey);
  const completed = save.completedDailyDates.includes(challenge.id);
  const bestTime =
    save.dailyBestTimes?.[challenge.id] ?? save.dailyBestTimes?.[effectiveDateKey] ?? null;
  const localRecords = getLocalLeaderboard(save, 'daily_challenge', 4);
  const globalRecords = serverInfo?.topEntries ?? [];

  const difficultyMeta =
    challenge.difficulty === 'extreme'
      ? { label: hi ? 'अत्यंत कठिन' : 'Extreme', color: 'text-[#FB7185]' }
      : challenge.difficulty === 'hard'
        ? { label: hi ? 'कठिन' : 'Hard', color: 'text-[#A78BFA]' }
        : { label: hi ? 'मानक' : 'Standard', color: 'text-[#38BDF8]' };

  const chronoSkin = SKIN_BY_ID.chrono_stalker;
  const chronoOwned = save.ownedSkins.includes('chrono_stalker');
  const dailyCount = save.completedDailyDates.length;
  const chronoProgress = Math.min(3, dailyCount);

  return (
    <ModalShell
      title={hi ? 'दैनिक चुनौती' : 'Daily Challenge'}
      ariaLabel={hi ? 'दैनिक चुनौती' : 'Daily Challenge'}
      testId="daily-challenge-modal"
      maxWidthClass="max-w-[820px]"
      closeLabel={hi ? 'बंद करें' : 'Close'}
      headerRight={
        <div className="flex items-center gap-1.5">
          <span className={`${UI.chip} text-[#CBD5E1] hidden sm:inline-flex`}>
            <Flame className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{save.dailyStreak}</span>
          </span>
          <span data-testid="daily-countdown" className={`${UI.chip} text-[#38BDF8]`}>
            <Clock className="w-3.5 h-3.5" />
            <span>{formatCountdownMs(countdownMs)} UTC</span>
          </span>
        </div>
      }
      onClose={onClose}
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        {/* Left: Featured Challenge */}
        <div
          data-testid="featured-daily-card"
          className="sm:col-span-7 rounded-[10px] bg-[#181A29]/90 border border-[#7C3AED]/45 p-2.5 flex flex-col justify-between gap-2"
        >
          <div>
            <div className="flex items-center justify-between gap-2 text-[12px] font-semibold">
              <div className="flex items-center gap-1.5">
                <span className={difficultyMeta.color}>{difficultyMeta.label}</span>
                <span className="text-[#475569]">·</span>
                <span
                  data-testid="daily-status-label"
                  className={completed ? 'text-[#38BDF8]' : 'text-[#94A3B8]'}
                >
                  {completed ? (hi ? 'आज पूर्ण' : 'Completed') : hi ? 'सक्रिय' : 'Active'}
                </span>
              </div>
              {completed && <Check className="w-4 h-4 text-[#38BDF8]" />}
            </div>

            <h3
              data-testid="daily-challenge-title"
              className="font-display text-[16px] font-bold text-[#F8FAFC] mt-1 leading-tight"
            >
              {hi ? challenge.hindiTitle : challenge.title}
            </h3>
            <p className="text-[12px] text-[#94A3B8] mt-0.5 line-clamp-2">
              {hi ? challenge.hindiDescription : challenge.description}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <div className="p-1.5 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06] text-center">
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'नियम' : 'Rules'}</div>
              <div className="text-[12px] font-semibold text-[#F8FAFC] tabular-nums flex items-center justify-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-0.5">
                  <Clock className="w-3 h-3 text-[#38BDF8]" />
                  {challenge.maxTimeSec ?? 60}s
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <Heart className="w-3 h-3 text-[#F43F5E]" />
                  {challenge.maxLives ?? 3}
                </span>
              </div>
            </div>
            <div className="p-1.5 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06] text-center">
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'सर्वश्रेष्ठ' : 'Best'}</div>
              <div className="text-[13px] font-bold text-[#F8FAFC] tabular-nums mt-0.5">
                {bestTime !== null ? `${bestTime.toFixed(1)}s` : '--'}
              </div>
            </div>
            <div className="p-1.5 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06] text-center">
              <div className="text-[12px] text-[#94A3B8]">{hi ? 'इनाम' : 'Reward'}</div>
              <div className="text-[12px] font-semibold tabular-nums flex items-center justify-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-0.5 text-[#38BDF8]">
                  <Coins className="w-3 h-3" />+{challenge.rewardCoins}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[#A78BFA]">
                  <Gem className="w-3 h-3" />+{challenge.rewardGems ?? 3}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="play-daily-challenge-btn"
            onClick={() => onPlayChallenge(challenge)}
            className={`${UI.btnPrimary} w-full h-10`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {completed
                ? hi
                  ? 'फिर खेलें'
                  : 'REPLAY CHALLENGE'
                : hi
                  ? 'चुनौती खेलें'
                  : 'PLAY DAILY CHALLENGE'}
            </span>
          </button>
        </div>

        {/* Right: Exclusive Skin + Records */}
        <div className="sm:col-span-5 flex flex-col gap-2">
          <div className={`${UI.card} p-2 flex items-center justify-between gap-2`}>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-[8px] bg-[#7C3AED]/20 text-[#A78BFA] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-[#F8FAFC] truncate">
                  {hi ? chronoSkin.hindiName : chronoSkin.name}
                </div>
                <div className="text-[12px] text-[#94A3B8] truncate">
                  {chronoOwned ? (hi ? 'अनलॉक' : 'Unlocked') : hi ? '3 दैनिक पूर्ण करें' : 'Clear 3 Dailies'}
                </div>
              </div>
            </div>
            <span className="text-[12px] font-semibold tabular-nums text-[#38BDF8] shrink-0">
              {chronoOwned ? '✓' : `${chronoProgress}/3`}
            </span>
          </div>

          <div className={`${UI.card} p-2 flex-1 flex flex-col gap-1.5 min-h-0`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#F8FAFC]">
                <Trophy className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{hi ? 'रिकॉर्ड' : 'Records'}</span>
              </div>
              <div className="flex items-center bg-[#0E0F1A] rounded-[6px] border border-white/[0.08] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRecordsTab('local')}
                  className={`px-2 py-0.5 rounded-[4px] font-semibold cursor-pointer ${
                    recordsTab === 'local' ? 'bg-[#7C3AED] text-white' : 'text-[#94A3B8]'
                  }`}
                >
                  {hi ? 'लोकल' : 'Local'}
                </button>
                <button
                  type="button"
                  onClick={() => setRecordsTab('global')}
                  className={`px-2 py-0.5 rounded-[4px] font-semibold cursor-pointer ${
                    recordsTab === 'global' ? 'bg-[#7C3AED] text-white' : 'text-[#94A3B8]'
                  }`}
                >
                  {hi ? 'टॉप 5' : 'Top 5'}
                </button>
              </div>
            </div>
            {recordsTab === 'local' ? (
              localRecords.length === 0 ? (
                <p className="text-[12px] text-[#94A3B8]">
                  {hi ? 'पहला रिकॉर्ड बनाने के लिए खेलें।' : 'Finish today’s run to save a record.'}
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {localRecords.map((rec, idx) => (
                    <div
                      key={rec.id}
                      className="px-2 py-1 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px] tabular-nums"
                    >
                      <span className="text-[#CBD5E1] truncate">
                        #{idx + 1} {rec.challengeTitle ?? 'Daily'}
                      </span>
                      <span className="font-semibold text-[#38BDF8] shrink-0">
                        {rec.clearTimeSec !== undefined ? `${rec.clearTimeSec.toFixed(2)}s` : `${rec.score}`}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : !isOnline ? (
              <p className="text-[12px] text-[#94A3B8]">
                {hi ? 'ग्लोबल टॉप 5 देखने के लिए ऑनलाइन आएं।' : 'Go online to view global Top 5 times.'}
              </p>
            ) : globalRecords.length === 0 ? (
              <p className="text-[12px] text-[#94A3B8]">
                {hi ? `UTC ${effectiveDateKey}: अभी कोई समय दर्ज नहीं।` : `No global clears yet for ${effectiveDateKey} UTC.`}
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {globalRecords.map((rec, idx) => (
                  <div
                    key={rec.id}
                    className="px-2 py-1 rounded-[6px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-between gap-2 text-[12px] tabular-nums"
                  >
                    <span className="text-[#CBD5E1] truncate">
                      #{idx + 1} {rec.username}
                    </span>
                    <span className="font-semibold text-[#38BDF8] shrink-0">
                      {rec.displayValue}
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
