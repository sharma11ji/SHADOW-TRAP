import React from 'react';
import {
  Building2,
  Calendar,
  Compass,
  Globe,
  Hammer,
  Infinity as InfinityIcon,
  Skull,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { TROLL_TAGLINE } from '../game/troll/levels';
import { ModalShell } from './ModalShell';

interface ModesDrawerProps {
  language: 'en' | 'hi';
  dailyClearedToday?: boolean;
  endlessBestScore?: number;
  shadowRunnerBestScore?: number;
  onOpenShadowRunner?: () => void;
  onEnterOpenWorld: () => void;
  onOpenDaily: () => void;
  onOpenEndless: () => void;
  onOpenTrials: () => void;
  onOpenOnlineHub: () => void;
  onOpenLevelEditor: () => void;
  onOpenCommunity: () => void;
  onOpenTroll: () => void;
  onOpenRealty: () => void;
  onClose: () => void;
}

export const ModesDrawer: React.FC<ModesDrawerProps> = ({
  language,
  dailyClearedToday = false,
  endlessBestScore = 0,
  shadowRunnerBestScore = 0,
  onOpenShadowRunner,
  onEnterOpenWorld,
  onOpenDaily,
  onOpenEndless,
  onOpenTrials,
  onOpenOnlineHub,
  onOpenLevelEditor,
  onOpenCommunity,
  onOpenTroll,
  onOpenRealty,
  onClose,
}) => {
  const hi = language === 'hi';

  const modes: Array<{
    id: string;
    testId: string;
    label: string;
    meta: string;
    icon: React.ReactNode;
    accent: string;
    onClick: () => void;
  }> = [
    ...(onOpenShadowRunner
      ? [
          {
            id: 'shadow_runner',
            testId: 'drawer-shadow-runner',
            label: hi ? 'शैडो सर्फ़र्स' : 'Shadow Surfers',
            meta:
              shadowRunnerBestScore > 0
                ? `${shadowRunnerBestScore.toLocaleString()} pts`
                : hi
                  ? 'सबवे 3-लेन दौड़'
                  : 'Subway Endless',
            icon: <Zap className="w-4 h-4 text-[#FBBF24]" />,
            accent: 'hover:border-[#FBBF24]/75',
            onClick: onOpenShadowRunner,
          },
        ]
      : []),
    {
      id: 'open_world',
      testId: 'drawer-open-world',
      label: hi ? 'ओपन वर्ल्ड' : 'Open World',
      meta: hi ? '5 क्षेत्र · गुफा' : '5 Regions',
      icon: <Compass className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'hover:border-[#7C3AED]/60',
      onClick: onEnterOpenWorld,
    },
    {
      id: 'troll',
      testId: 'drawer-troll',
      label: hi ? 'ट्रॉल मोड' : 'Troll Mode',
      meta: hi ? 'हर लेवल झूठ' : 'Har level jhooth bolta hai',
      icon: <Skull className="w-4 h-4 text-[#f6c000]" />,
      accent: 'hover:border-[#f6c000]/75',
      onClick: onOpenTroll,
    },
    {
      id: 'realty',
      testId: 'drawer-realty-rush',
      label: hi ? 'रियल्टी रश' : 'Realty Rush',
      meta: hi ? 'प्रॉपर्टी टाइकून' : 'Property Tycoon',
      icon: <Building2 className="w-4 h-4 text-[#0f766e]" />,
      accent: 'hover:border-[#0f766e]/80',
      onClick: onOpenRealty,
    },
    {
      id: 'daily',
      testId: 'drawer-daily',
      label: hi ? 'दैनिक' : 'Daily Run',
      meta: dailyClearedToday ? (hi ? 'आज पूर्ण' : 'Cleared') : hi ? 'आज सक्रिय' : 'Active Today',
      icon: <Calendar className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'hover:border-[#38BDF8]/60',
      onClick: onOpenDaily,
    },
    {
      id: 'endless',
      testId: 'drawer-endless',
      label: hi ? 'अंतहीन' : 'Endless',
      meta: endlessBestScore > 0 ? `${endlessBestScore.toLocaleString()} pts` : hi ? 'उच्च स्कोर' : 'Best Score',
      icon: <InfinityIcon className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'hover:border-[#38BDF8]/60',
      onClick: onOpenEndless,
    },
    {
      id: 'trials',
      testId: 'drawer-trials',
      label: hi ? 'ट्रायल्स' : 'Trials',
      meta: hi ? 'बॉस · सर्वाइवल' : 'Boss · Arena',
      icon: <Swords className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'hover:border-[#7C3AED]/60',
      onClick: onOpenTrials,
    },
    {
      id: 'online',
      testId: 'drawer-online',
      label: hi ? 'ऑनलाइन' : 'Online',
      meta: hi ? 'PvP · को-ऑप' : 'PvP · Co-op',
      icon: <Globe className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'hover:border-[#38BDF8]/60',
      onClick: onOpenOnlineHub,
    },
    {
      id: 'community',
      testId: 'drawer-community',
      label: hi ? 'कम्युनिटी' : 'Community',
      meta: hi ? 'प्लेयर लेवल' : 'Creations',
      icon: <Trophy className="w-4 h-4 text-[#A78BFA]" />,
      accent: 'hover:border-[#7C3AED]/60',
      onClick: onOpenCommunity,
    },
    {
      id: 'editor',
      testId: 'drawer-editor',
      label: hi ? 'एडिटर' : 'Editor',
      meta: hi ? 'बनाएँ व शेयर' : 'Build & Share',
      icon: <Hammer className="w-4 h-4 text-[#38BDF8]" />,
      accent: 'hover:border-[#38BDF8]/60',
      onClick: onOpenLevelEditor,
    },
  ];

  return (
    <ModalShell
      title={hi ? 'मोड्स' : 'Modes'}
      ariaLabel={hi ? 'गेम मोड्स' : 'Game Modes'}
      testId="modes-drawer"
      maxWidthClass="max-w-[740px]"
      closeLabel={hi ? 'बंद करें' : 'Close'}
      onClose={onClose}
      onBackdropClick={onClose}
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            data-testid={m.testId}
            title={m.id === 'troll' ? TROLL_TAGLINE : undefined}
            onClick={m.onClick}
            className={`group flex flex-col items-start gap-1.5 p-2 rounded-[10px] bg-[#181A29]/90 border border-white/[0.08] ${m.accent} active:scale-[0.97] transition-all cursor-pointer text-left min-w-0`}
          >
            <div className="w-7 h-7 rounded-[7px] bg-white/[0.06] flex items-center justify-center shrink-0">
              {m.icon}
            </div>
            <div className="min-w-0 w-full">
              <div className="font-display text-[13px] font-bold text-[#F8FAFC] truncate leading-tight">
                {m.label}
              </div>
              <div className="text-[12px] text-[#94A3B8] leading-tight truncate mt-0.5">
                {m.meta}
              </div>
            </div>
          </button>
        ))}
      </div>
    </ModalShell>
  );
};
