/**
 * Compact mobile battle-royale style UI tokens for SHADOW TRAP modals.
 * Dark glass panel: rgba(18,19,31,0.92), 1px solid rgba(255,255,255,0.08), radius 12px.
 * Palette: royal purple (#7C3AED) & electric blue (#38BDF8), crisp white text.
 * Min font: 12px. Body: 13px. Tap targets: 36-40px (32px compact card/icon actions).
 */

export const UI = {
  backdrop:
    'fixed inset-0 z-40 flex items-center justify-center p-1.5 sm:p-2 bg-[#06060B]/78 backdrop-blur-[2px]',
  panel:
    'w-full max-w-[96vw] max-h-[94dvh] flex flex-col bg-[#12131F]/[0.92] border border-white/[0.08] rounded-[12px] shadow-[0_14px_36px_rgba(0,0,0,0.6)] overflow-hidden text-[#F8FAFC]',
  panelHeader:
    'h-9 sm:h-10 shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-3 border-b border-white/[0.08] bg-[#0D0E18]/90',
  panelTitle:
    'font-display text-[15px] sm:text-[16px] font-bold tracking-wide text-[#F8FAFC] truncate leading-none',
  rail:
    'w-[104px] shrink-0 overflow-y-auto border-r border-white/[0.08] bg-[#0D0E18]/80 p-1 flex flex-col gap-1',
  railTabActive:
    'w-full min-h-[36px] px-1.5 py-1.5 rounded-[8px] bg-[#7C3AED] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] text-[12px] font-semibold leading-tight flex items-center gap-1 text-left cursor-pointer active:scale-[0.97] transition-all shrink-0',
  railTabIdle:
    'w-full min-h-[36px] px-1.5 py-1.5 rounded-[8px] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.05] text-[12px] font-medium leading-tight flex items-center gap-1 text-left cursor-pointer active:scale-[0.97] transition-all shrink-0',
  content: 'flex-1 min-w-0 min-h-0 overflow-y-auto p-2 sm:p-2.5',

  card:
    'bg-[#181A29]/90 border border-white/[0.08] rounded-[10px] transition-colors duration-150',
  cardActive:
    'bg-[#1D1C31]/95 border border-[#7C3AED]/70 rounded-[10px] transition-colors duration-150',

  // Compact Button System (no big glows, slight inner highlight on primary)
  btnPrimary:
    'h-10 px-[14px] rounded-[8px] bg-[#7C3AED] hover:bg-[#8B5CF6] active:scale-[0.97] text-white font-semibold text-[13px] tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]',
  btnPrimarySm:
    'h-9 px-[14px] rounded-[8px] bg-[#7C3AED] hover:bg-[#8B5CF6] active:scale-[0.97] text-white font-semibold text-[13px] tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]',
  btnPrimaryXs:
    'h-8 px-2.5 rounded-[8px] bg-[#7C3AED] hover:bg-[#8B5CF6] active:scale-[0.97] text-white font-semibold text-[12px] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0',
  btnSecondary:
    'h-9 px-3 rounded-[8px] bg-[#1A1C2B] hover:bg-[#23263A] active:scale-[0.97] border border-white/[0.1] text-[#F8FAFC] font-semibold text-[13px] tracking-wide transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]',
  btnSecondarySm:
    'h-8 px-2.5 rounded-[8px] bg-[#1A1C2B] hover:bg-[#23263A] active:scale-[0.97] border border-white/[0.1] text-[#E2E8F0] font-semibold text-[12px] transition-all duration-150 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0',
  btnAccentBlueSm:
    'h-9 px-3 rounded-[8px] bg-[#0284C7] hover:bg-[#0EA5E9] active:scale-[0.97] text-white font-semibold text-[13px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0',
  btnAccentBlueXs:
    'h-8 px-2.5 rounded-[8px] bg-[#0284C7] hover:bg-[#0EA5E9] active:scale-[0.97] text-white font-semibold text-[12px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0',
  btnDisabledSm:
    'h-8 px-2.5 rounded-[8px] bg-[#151724] border border-white/[0.06] text-[#64748B] font-semibold text-[12px] flex items-center justify-center gap-1 cursor-not-allowed whitespace-nowrap shrink-0',
  btnDangerSm:
    'h-8 px-2.5 rounded-[8px] bg-[#2D141C] hover:bg-[#3F1A26] active:scale-[0.97] border border-[#F43F5E]/40 text-[#FDA4AF] font-semibold text-[12px] transition-all duration-150 flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0',
  btnGoogle:
    'h-9 px-3.5 rounded-[8px] bg-white hover:bg-[#F1F5F9] active:scale-[0.97] text-[#0F172A] font-semibold text-[13px] border border-white/80 transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0',
  btnIcon:
    'w-8 h-8 rounded-[8px] bg-[#181A29] hover:bg-[#23263A] active:scale-[0.96] border border-white/[0.1] text-[#E2E8F0] hover:text-white flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]',
  chip:
    'h-[26px] px-2 rounded-full bg-[#181A29] border border-white/[0.09] inline-flex items-center gap-1 text-[12px] font-semibold tabular-nums whitespace-nowrap shrink-0',
  tabTrack:
    'flex items-center gap-1 p-0.5 rounded-[8px] bg-[#0D0E18] border border-white/[0.08]',
  tabActive:
    'h-8 px-2.5 rounded-[6px] bg-[#7C3AED] text-white text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 active:scale-[0.97]',
  tabIdle:
    'h-8 px-2.5 rounded-[6px] text-[#94A3B8] hover:text-white hover:bg-white/[0.05] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 active:scale-[0.97]',
} as const;
