import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Coins,
  Grid2X2,
  Home,
  Lock,
  Move,
  Play,
  RotateCcw,
  Skull,
  Star,
  Trophy,
} from 'lucide-react';
import { soundEngine } from '../../game/audio';
import { TROLL_COIN_REWARD, TROLL_LEVELS, TROLL_TAGLINE } from '../../game/troll/levels';
import { trollAudio } from '../../game/troll/audio';
import {
  createDefaultTrollSave,
  getClearedTrollCount,
  getContinueTrollLevel,
  getTotalTrollStars,
  isTrollLevelUnlocked,
} from '../../game/troll/progression';
import type { TrollScreen, TrollTouchSettings } from '../../game/troll/types';
import type { SaveData } from '../../game/types';
import { CurrencyChips, ModalShell } from '../ModalShell';
import { UI } from '../uiTokens';
import { TrollGameView } from './TrollGameView';
import { TrollTouchCustomizer } from './TrollTouchCustomizer';

interface TrollModeShellProps {
  save: SaveData;
  initialScreen?: 'home' | 'select' | 'play';
  initialLevelIndex?: number;
  backHandlerRef: React.MutableRefObject<(() => boolean) | null>;
  onToggleMute: () => void;
  onUpdateTouchSettings: (settings: TrollTouchSettings) => void;
  onRecordDeath: () => void;
  onRecordClear: (
    levelNumber: number,
    elapsedSec: number,
    levelDeaths: number,
  ) => {
    coinsAwarded: number;
    starsEarned: 1 | 2 | 3;
    isNewBestTime: boolean;
    isNewBestDeaths: boolean;
    firstClear: boolean;
  };
  onExit: () => void;
}

interface ClearSummary {
  levelIndex: number;
  elapsedSec: number;
  levelDeaths: number;
  starsEarned: 1 | 2 | 3;
  coinsAwarded: number;
  isNewBestTime: boolean;
  firstClear: boolean;
}

function renderStars(count: number, sizeClass = 'w-4 h-4') {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={`${sizeClass} ${
            n <= count
              ? 'fill-[#f6c000] text-[#f6c000]'
              : 'fill-transparent text-[#475569]'
          }`}
        />
      ))}
    </span>
  );
}

export const TrollModeShell: React.FC<TrollModeShellProps> = ({
  save,
  initialScreen = 'home',
  initialLevelIndex,
  backHandlerRef,
  onToggleMute,
  onUpdateTouchSettings,
  onRecordDeath,
  onRecordClear,
  onExit,
}) => {
  const hi = save.language === 'hi';
  const trollSave = save.trollMode ?? createDefaultTrollSave();
  const totalLevels = TROLL_LEVELS.length;
  const maxStars = totalLevels * 3;
  const totalStars = getTotalTrollStars(trollSave);
  const clearedCount = getClearedTrollCount(trollSave);
  const continueLevel = getContinueTrollLevel(trollSave);

  const [screen, setScreen] = useState<TrollScreen>(initialScreen);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [levelIndex, setLevelIndex] = useState<number>(() =>
    initialLevelIndex !== undefined
      ? Math.max(0, Math.min(TROLL_LEVELS.length - 1, initialLevelIndex))
      : Math.max(0, continueLevel - 1),
  );
  const [runNonce, setRunNonce] = useState<number>(0);
  const [clearSummary, setClearSummary] = useState<ClearSummary | null>(null);

  // Silence main game's background music while in Troll Mode; dispose Troll Audio on exit
  useEffect(() => {
    soundEngine.stopMusic();
    return () => {
      trollAudio.stop();
      trollAudio.dispose();
      if (save.musicEnabled) {
        soundEngine.startMusic();
      }
    };
    // Only run on mount/unmount of TrollModeShell
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartLevel = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.min(TROLL_LEVELS.length - 1, idx));
    trollAudio.unlock();
    setLevelIndex(safeIdx);
    setRunNonce((n) => n + 1);
    setClearSummary(null);
    setScreen('play');
  }, []);

  const handleTogglePause = useCallback(() => {
    setScreen((prev) => (prev === 'play' ? 'pause' : prev === 'pause' ? 'play' : prev));
  }, []);

  const handleWin = useCallback(
    (result: { elapsedSec: number; levelDeaths: number }) => {
      const levelNumber = levelIndex + 1;
      const summary = onRecordClear(levelNumber, result.elapsedSec, result.levelDeaths);
      setClearSummary({
        levelIndex,
        elapsedSec: result.elapsedSec,
        levelDeaths: result.levelDeaths,
        starsEarned: summary.starsEarned,
        coinsAwarded: summary.coinsAwarded,
        isNewBestTime: summary.isNewBestTime,
        firstClear: summary.firstClear,
      });
      setScreen('clear');
    },
    [levelIndex, onRecordClear],
  );

  const handleNextAfterClear = useCallback(() => {
    if (levelIndex + 1 < TROLL_LEVELS.length) {
      handleStartLevel(levelIndex + 1);
    } else {
      setScreen('end');
    }
  }, [levelIndex, handleStartLevel]);

  // Android hardware back button handler
  useEffect(() => {
    backHandlerRef.current = () => {
      if (customizerOpen) {
        setCustomizerOpen(false);
        return true;
      }
      if (screen === 'play') {
        setScreen('pause');
        return true;
      }
      if (screen === 'pause') {
        setScreen('play');
        return true;
      }
      if (screen === 'select' || screen === 'clear' || screen === 'end') {
        onExit();
        return true;
      }
      // On Troll Home -> exit back to home switcher (page 2)
      onExit();
      return true;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [screen, customizerOpen, backHandlerRef, onExit]);

  const showGameCanvas = screen === 'play' || screen === 'pause' || screen === 'clear';
  const currentLevelDef = TROLL_LEVELS[Math.max(0, Math.min(totalLevels - 1, levelIndex))];

  return (
    <div data-testid="troll-mode-shell" className="fixed inset-0 z-30">
      {/* Live Troll Canvas stays mounted underneath Pause, Customizer & Level Complete */}
      {showGameCanvas && (
        <TrollGameView
          levelIndex={levelIndex}
          runNonce={runNonce}
          paused={screen !== 'play' || customizerOpen}
          hideControls={customizerOpen}
          save={save}
          onToggleMute={onToggleMute}
          onPause={handleTogglePause}
          onBackToMenu={() => setScreen('select')}
          onDeath={onRecordDeath}
          onWin={handleWin}
        />
      )}

      {/* TROLL HOME */}
      {screen === 'home' && (
        <ModalShell
          title={hi ? 'ट्रॉल मोड' : 'TROLL MODE'}
          ariaLabel="Troll Mode Home"
          testId="troll-home-screen"
          maxWidthClass="max-w-[660px]"
          zIndexClass="z-40"
          closeLabel={hi ? 'वापस जाएँ' : 'Back'}
          headerRight={<CurrencyChips coins={save.totalCoins} gems={save.totalGems} />}
          onClose={onExit}
        >
          <div className="flex flex-col gap-3">
            {/* Graph-paper notebook hero banner */}
            <div
              className="rounded-[12px] border-[2.5px] border-[#1b2a49] p-4 shadow-[0_4px_0_#1b2a49] text-[#1b2a49]"
              style={{
                backgroundColor: '#dde8ef',
                backgroundImage:
                  'linear-gradient(to right, rgba(194,209,219,0.85) 1px, transparent 1px), linear-gradient(to bottom, rgba(194,209,219,0.85) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#e0245e] text-[#f7fbfd] text-[12px] font-bold tracking-wide mb-1.5">
                    <Skull className="w-3.5 h-3.5" />
                    <span>{hi ? 'धोखा प्लेटफ़ॉर्मर' : 'Notebook Trap Mode'}</span>
                  </div>
                  <h3 className="font-display text-[22px] sm:text-[26px] font-black leading-tight text-[#1b2a49]">
                    {hi ? 'ट्रॉल मोड' : 'TROLL MODE'}
                  </h3>
                  <p className="text-[13px] sm:text-[14px] font-semibold text-[#1b2a49]/85 mt-1">
                    {TROLL_TAGLINE}
                  </p>
                </div>
                {/* Tiny hand-drawn exit door icon badge */}
                <div className="shrink-0 w-12 h-16 rounded-t-full bg-[#2bb673] border-[2.5px] border-[#1b2a49] relative shadow-[0_3px_0_#1b2a49]">
                  <span className="absolute right-2 top-1/2 w-2 h-2 rounded-full bg-[#f6c000] border border-[#1b2a49]" />
                </div>
              </div>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-2">
              <div className={`${UI.card} p-2.5 flex flex-col items-center text-center`}>
                <span className="text-[12px] text-[#94A3B8]">{hi ? 'स्टार्स' : 'Stars'}</span>
                <span
                  data-testid="troll-home-stars"
                  className="font-display text-[17px] font-bold text-[#f6c000] tabular-nums inline-flex items-center gap-1 mt-0.5"
                >
                  <Star className="w-4 h-4 fill-[#f6c000] text-[#f6c000]" />
                  {totalStars}/{maxStars}
                </span>
              </div>
              <div className={`${UI.card} p-2.5 flex flex-col items-center text-center`}>
                <span className="text-[12px] text-[#94A3B8]">{hi ? 'कुल मौतें' : 'Total Deaths'}</span>
                <span
                  data-testid="troll-home-deaths"
                  className="font-display text-[17px] font-bold text-[#ff5a8b] tabular-nums inline-flex items-center gap-1 mt-0.5"
                >
                  <Skull className="w-4 h-4" />
                  {trollSave.totalDeaths}
                </span>
              </div>
              <div className={`${UI.card} p-2.5 flex flex-col items-center text-center`}>
                <span className="text-[12px] text-[#94A3B8]">{hi ? 'पूर्ण' : 'Cleared'}</span>
                <span className="font-display text-[17px] font-bold text-[#2bb673] tabular-nums mt-0.5">
                  {clearedCount}/{totalLevels}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                data-testid="troll-home-back"
                onClick={onExit}
                className={UI.btnSecondary}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{hi ? 'वापस' : 'Back'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="troll-open-select"
                  onClick={() => setScreen('select')}
                  className={UI.btnSecondary}
                >
                  <Grid2X2 className="w-4 h-4 text-[#38BDF8]" />
                  <span>{hi ? 'लेवल चुनें' : 'Level Select'}</span>
                </button>
                <button
                  type="button"
                  data-testid="troll-home-play"
                  onClick={() => handleStartLevel(continueLevel - 1)}
                  className={UI.btnPrimary}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {clearedCount > 0 && clearedCount < totalLevels
                      ? `${hi ? 'जारी रखें' : 'Continue'} L${continueLevel}`
                      : clearedCount === totalLevels
                        ? hi
                          ? 'फिर खेलें'
                          : 'Play Again'
                        : hi
                          ? 'खेलें'
                          : 'Play Level 1'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {/* LEVEL SELECT */}
      {screen === 'select' && (
        <ModalShell
          title={hi ? 'ट्रॉल लेवल चुनें' : 'Troll Level Select'}
          ariaLabel="Troll Mode Level Select"
          testId="troll-select-screen"
          maxWidthClass="max-w-[780px]"
          zIndexClass="z-40"
          closeLabel={hi ? 'वापस' : 'Back'}
          headerRight={<CurrencyChips coins={save.totalCoins} gems={save.totalGems} />}
          onClose={() => setScreen('home')}
        >
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {TROLL_LEVELS.map((lvl, idx) => {
                const unlocked = isTrollLevelUnlocked(trollSave, lvl.id);
                const prog = trollSave.levels[lvl.id];
                const cleared = Boolean(prog?.cleared);
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!unlocked}
                    data-testid={`troll-level-card-${lvl.id}`}
                    onClick={() => {
                      if (unlocked) handleStartLevel(idx);
                    }}
                    className={`p-2.5 rounded-[10px] border text-left flex flex-col gap-1.5 transition-all ${
                      !unlocked
                        ? 'bg-[#121420]/70 border-white/[0.05] opacity-60 cursor-not-allowed'
                        : cleared
                          ? 'bg-[#182622]/90 border-[#2bb673]/55 hover:border-[#2bb673] cursor-pointer active:scale-[0.98]'
                          : 'bg-[#181A29]/90 border-white/[0.12] hover:border-[#f6c000]/75 cursor-pointer active:scale-[0.98]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="font-display text-[14px] font-bold text-[#F8FAFC] truncate">
                        {lvl.id}. {lvl.name}
                      </span>
                      {!unlocked ? (
                        <Lock className="w-4 h-4 text-[#64748B] shrink-0" />
                      ) : (
                        renderStars(prog?.stars ?? 0, 'w-3.5 h-3.5')
                      )}
                    </div>
                    <p className="text-[12px] text-[#94A3B8] line-clamp-1">{lvl.hint}</p>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06] text-[12px] tabular-nums w-full">
                      {cleared && prog ? (
                        <span className="text-[#c2d1db]">
                          {prog.bestTimeSec !== null ? `${prog.bestTimeSec.toFixed(1)}s` : '--'} ·{' '}
                          {prog.bestDeaths ?? 0} {hi ? 'मौत' : 'deaths'}
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">
                          {unlocked ? (hi ? 'अधूरा' : 'Not cleared') : hi ? 'लॉक' : 'Locked'}
                        </span>
                      )}
                      {prog?.coinRewardClaimed ? (
                        <span className="text-[#2bb673] font-semibold">✓</span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[#f6c000] font-semibold">
                          <Coins className="w-3 h-3" />+{TROLL_COIN_REWARD}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                data-testid="troll-select-back"
                onClick={() => setScreen('home')}
                className={UI.btnSecondary}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{hi ? 'वापस' : 'Back'}</span>
              </button>
              <span className="text-[12px] text-[#94A3B8] tabular-nums">
                {hi ? '3★ = 0 मौत · 2★ ≤ 3 मौत · 1★ = पूर्ण' : '3★ = 0 deaths · 2★ ≤ 3 deaths · 1★ = clear'}
              </span>
            </div>
          </div>
        </ModalShell>
      )}

      {/* PAUSE OVERLAY */}
      {screen === 'pause' && !customizerOpen && (
        <ModalShell
          title={`${hi ? 'रुका हुआ' : 'Paused'} · L${currentLevelDef.id}`}
          ariaLabel="Troll Mode Paused"
          testId="troll-pause-modal"
          maxWidthClass="max-w-[380px]"
          zIndexClass="z-50"
          closeLabel="Resume"
          onClose={() => setScreen('play')}
          onBackdropClick={() => setScreen('play')}
        >
          <div className="flex flex-col gap-2">
            <p className="text-[13px] text-[#94A3B8] text-center mb-1">
              {currentLevelDef.name} — {currentLevelDef.hint}
            </p>
            <button
              type="button"
              data-testid="troll-pause-resume"
              onClick={() => setScreen('play')}
              className={`${UI.btnPrimary} w-full`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{hi ? 'जारी रखें' : 'Resume'}</span>
            </button>
            <button
              type="button"
              data-testid="troll-pause-restart"
              onClick={() => handleStartLevel(levelIndex)}
              className={`${UI.btnSecondary} w-full`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>{hi ? 'फिर से शुरू' : 'Restart'}</span>
            </button>
            <button
              type="button"
              data-testid="troll-pause-customize"
              onClick={() => setCustomizerOpen(true)}
              className={`${UI.btnSecondary} w-full`}
            >
              <Move className="w-4 h-4 text-[#f6c000]" />
              <span>{hi ? 'कंट्रोल कस्टमाइज़ करें' : 'Customize Controls'}</span>
            </button>
            <button
              type="button"
              data-testid="troll-pause-select"
              onClick={() => setScreen('select')}
              className={`${UI.btnSecondary} w-full`}
            >
              <Grid2X2 className="w-4 h-4 text-[#38BDF8]" />
              <span>{hi ? 'लेवल चुनें' : 'Level Select'}</span>
            </button>
            <button
              type="button"
              data-testid="troll-pause-exit"
              onClick={onExit}
              className={`${UI.btnDangerSm} h-9 w-full`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{hi ? 'बाहर निकलें' : 'Exit'}</span>
            </button>
          </div>
        </ModalShell>
      )}

      {/* TROLL CONTROL CUSTOMIZER (live over the real paused level) */}
      {customizerOpen && (
        <TrollTouchCustomizer
          language={save.language}
          initialSettings={trollSave.touchSettings}
          previewLevelIndex={levelIndex}
          renderBackgroundPreview={!showGameCanvas}
          onSave={(next) => {
            onUpdateTouchSettings(next);
            setCustomizerOpen(false);
          }}
          onCancel={() => setCustomizerOpen(false)}
        />
      )}

      {/* LEVEL COMPLETE */}
      {screen === 'clear' && clearSummary && (
        <ModalShell
          title={`${hi ? 'लेवल पूर्ण!' : 'Level Complete!'} · L${clearSummary.levelIndex + 1}`}
          ariaLabel="Troll Mode Level Complete"
          testId="troll-clear-modal"
          maxWidthClass="max-w-[440px]"
          zIndexClass="z-50"
          closeLabel="Back to Level Select"
          onClose={() => setScreen('select')}
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="font-display text-[17px] font-bold text-[#F8FAFC]">
              {TROLL_LEVELS[clearSummary.levelIndex].name}
            </div>
            <div data-testid="troll-clear-stars">{renderStars(clearSummary.starsEarned, 'w-8 h-8')}</div>

            <div className="grid grid-cols-2 gap-2 w-full">
              <div className={`${UI.card} p-2.5`}>
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'समय' : 'Time'}</div>
                <div className="font-display text-[17px] font-bold text-[#38BDF8] tabular-nums">
                  {clearSummary.elapsedSec.toFixed(2)}s
                </div>
              </div>
              <div className={`${UI.card} p-2.5`}>
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'मौतें' : 'Deaths'}</div>
                <div className="font-display text-[17px] font-bold text-[#ff5a8b] tabular-nums">
                  {clearSummary.levelDeaths}
                </div>
              </div>
            </div>

            <div
              data-testid="troll-clear-coins"
              className={`w-full px-3 py-1.5 rounded-[8px] border text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                clearSummary.coinsAwarded > 0
                  ? 'bg-[#f6c000]/15 border-[#f6c000]/50 text-[#f6c000]'
                  : 'bg-white/[0.04] border-white/[0.08] text-[#94A3B8]'
              }`}
            >
              <Coins className="w-4 h-4" />
              {clearSummary.coinsAwarded > 0
                ? `+${clearSummary.coinsAwarded} ${hi ? 'कॉइन्स मिले (पहली जीत!)' : 'Coins Earned (First Clear!)'}`
                : hi
                  ? 'कॉइन्स पहले ही मिल चुके हैं'
                  : 'First-clear coins already claimed'}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 w-full pt-1">
              <button
                type="button"
                data-testid="troll-clear-select"
                onClick={() => setScreen('select')}
                className={UI.btnSecondary}
              >
                <Grid2X2 className="w-4 h-4" />
                <span>{hi ? 'लेवल्स' : 'Levels'}</span>
              </button>
              <button
                type="button"
                data-testid="troll-clear-replay"
                onClick={() => handleStartLevel(clearSummary.levelIndex)}
                className={UI.btnSecondary}
              >
                <RotateCcw className="w-4 h-4" />
                <span>{hi ? 'फिर खेलें' : 'Replay'}</span>
              </button>
              <button
                type="button"
                data-testid="troll-clear-next"
                onClick={handleNextAfterClear}
                className={UI.btnPrimary}
              >
                <span>
                  {clearSummary.levelIndex + 1 < TROLL_LEVELS.length
                    ? hi
                      ? 'अगला लेवल'
                      : 'Next'
                    : hi
                      ? 'परिणाम देखें'
                      : 'Finish'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* ALL LEVELS COMPLETE */}
      {screen === 'end' && (
        <ModalShell
          title={hi ? 'सभी ट्रॉल लेवल पूर्ण!' : 'All Troll Levels Complete!'}
          ariaLabel="Troll Mode Complete"
          testId="troll-end-screen"
          maxWidthClass="max-w-[460px]"
          zIndexClass="z-50"
          closeLabel="Back to Troll Home"
          onClose={() => setScreen('home')}
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#f6c000]/15 border border-[#f6c000]/50 flex items-center justify-center">
              <Trophy className="w-8 h-8 text-[#f6c000]" />
            </div>
            <h3 className="font-display text-[20px] font-black text-[#F8FAFC]">
              {hi ? 'तुमने हर धोखा जीत लिया!' : 'You outsmarted every trap!'}
            </h3>
            <p className="text-[13px] text-[#94A3B8]">{TROLL_TAGLINE}</p>

            <div className="grid grid-cols-2 gap-2 w-full">
              <div className={`${UI.card} p-2.5`}>
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'कुल स्टार्स' : 'Total Stars'}</div>
                <div className="font-display text-[18px] font-bold text-[#f6c000] tabular-nums">
                  {totalStars}/{maxStars}
                </div>
              </div>
              <div className={`${UI.card} p-2.5`}>
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'कुल मौतें' : 'Total Deaths'}</div>
                <div className="font-display text-[18px] font-bold text-[#ff5a8b] tabular-nums">
                  {trollSave.totalDeaths}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 w-full">
              <button
                type="button"
                data-testid="troll-end-home"
                onClick={() => setScreen('home')}
                className={UI.btnSecondary}
              >
                <Home className="w-4 h-4" />
                <span>{hi ? 'होम' : 'Home'}</span>
              </button>
              <button
                type="button"
                data-testid="troll-end-select"
                onClick={() => setScreen('select')}
                className={UI.btnSecondary}
              >
                <Grid2X2 className="w-4 h-4" />
                <span>{hi ? 'लेवल्स' : 'Level Select'}</span>
              </button>
              <button
                type="button"
                data-testid="troll-end-replay"
                onClick={() => handleStartLevel(0)}
                className={UI.btnPrimary}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{hi ? 'फिर खेलें' : 'Play Again'}</span>
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};
