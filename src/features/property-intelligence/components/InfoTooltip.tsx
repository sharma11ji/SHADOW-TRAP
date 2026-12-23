import React, { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';

interface InfoTooltipProps {
  term: string;
  explanation: string;
}

/**
 * Accessible hover/focus/tap tooltip explaining financial & real-estate metrics.
 * Works cleanly on touch phones (tap toggles, outside click closes) and desktop.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({ term, explanation }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex items-center align-middle ml-1"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Explain ${term}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[#64748B] hover:text-[#0F5C4D] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5C4D] cursor-pointer"
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-60 rounded-lg bg-[#14191F] px-3 py-2 text-[12px] font-normal leading-snug text-[#F8FAFC] shadow-lg text-left pointer-events-none"
        >
          <span className="block font-semibold text-[#6EE7B7] mb-0.5">{term}</span>
          {explanation}
        </span>
      )}
    </span>
  );
};
