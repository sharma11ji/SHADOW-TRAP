import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { ENDING_BY_ID } from '../game/openWorldSystems';
import type { EndingId } from '../game/openWorldTypes';
import type { Language } from '../game/types';

interface StoryEndingModalProps {
  endingId: EndingId;
  language: Language;
  onContinueExploring: () => void;
  onReturnTitle: () => void;
}

export const StoryEndingModal: React.FC<StoryEndingModalProps> = ({
  endingId,
  language,
  onContinueExploring,
  onReturnTitle,
}) => {
  const ending = ENDING_BY_ID[endingId];
  const isHi = language === 'hi';

  return (
    <div
      data-testid="story-ending-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#0B101D] border-2 p-6 sm:p-8 text-center space-y-5 shadow-2xl"
        style={{ borderColor: ending.accentColor }}
      >
        <div
          className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center border-2"
          style={{ borderColor: ending.accentColor, backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
        >
          {ending.isSecret ? (
            <Sparkles className="w-8 h-8" style={{ color: ending.accentColor }} />
          ) : (
            <Crown className="w-8 h-8" style={{ color: ending.accentColor }} />
          )}
        </div>

        <div>
          <div className="text-xs font-black uppercase tracking-[0.25em] text-amber-300">
            {ending.subtitle}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
            {isHi ? ending.hindiTitle : ending.title}
          </h2>
        </div>

        <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl mx-auto">
          {isHi ? ending.hindiEpilogue : ending.epilogue}
        </p>

        <div className="inline-block px-4 py-1.5 rounded-xl bg-amber-950/70 border border-amber-400/50 text-xs font-black text-amber-200">
          Title Earned: {ending.rewardTitle}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onContinueExploring}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer"
          >
            {isHi ? 'दुनिया की खोज जारी रखें' : 'Continue Exploring Open World'}
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-sm cursor-pointer"
          >
            {isHi ? 'मुख्य मेनू' : 'Return to Title'}
          </button>
        </div>
      </div>
    </div>
  );
};
