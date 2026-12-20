import React, { useEffect, useState } from 'react';
import { ChevronRight, SkipForward } from 'lucide-react';
import type { Language, StoryChapterDef } from '../game/types';

interface StoryDialogueOverlayProps {
  chapter: StoryChapterDef;
  language: Language;
  onComplete: () => void;
}

export const StoryDialogueOverlay: React.FC<StoryDialogueOverlayProps> = ({
  chapter,
  language,
  onComplete,
}) => {
  const [lineIndex, setLineIndex] = useState(0);
  const hi = language === 'hi';
  const line = chapter.lines[lineIndex] ?? chapter.lines[0];
  const isLast = lineIndex >= chapter.lines.length - 1;

  const advance = () => {
    if (isLast) {
      onComplete();
    } else {
      setLineIndex((i) => i + 1);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onComplete();
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (lineIndex >= chapter.lines.length - 1) {
          onComplete();
        } else {
          setLineIndex((i) => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lineIndex, chapter.lines.length, onComplete]);

  return (
    <div
      data-testid="story-dialogue-overlay"
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:p-8 bg-[#04080D]/60"
      role="dialog"
      aria-modal="true"
      aria-label={chapter.title}
    >
      <div
        className="w-full max-w-2xl bg-[#0B151E] border-2 rounded-xl p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.88)]"
        style={{ borderColor: line.accentColor }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#94A9B8]">
              {hi ? chapter.hindiTitle : chapter.title}
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <h3
                className="font-display text-lg sm:text-xl font-bold"
                style={{ color: line.accentColor }}
              >
                {hi ? line.speakerHi : line.speaker}
              </h3>
              <span className="text-xs text-[#8DA4B4]">
                {hi ? line.roleHi : line.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="story-skip-btn"
            onClick={onComplete}
            className="px-2.5 py-1.5 rounded-lg bg-[#142430] hover:bg-[#1E3546] text-xs font-semibold text-[#B8CAD6] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>{hi ? 'छोड़ें' : 'Skip'}</span>
          </button>
        </div>

        <p className="mt-3 text-sm sm:text-base text-[#EEF3F6] leading-relaxed">
          “{hi ? line.textHi : line.text}”
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {chapter.lines.map((_, idx) => (
              <span
                key={idx}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: idx === lineIndex ? '22px' : '8px',
                  backgroundColor: idx === lineIndex ? line.accentColor : '#263B4A',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            data-testid="story-next-btn"
            onClick={advance}
            className="px-4 py-2 rounded-lg bg-[#F4B942] hover:bg-[#FACC5A] text-[#091117] font-bold text-xs sm:text-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>
              {isLast
                ? hi
                  ? 'युद्ध शुरू करें'
                  : 'Begin'
                : hi
                  ? 'अगला'
                  : 'Next'}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
