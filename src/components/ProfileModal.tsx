import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  GitBranch,
  Globe,
  Lock,
  LogOut,
  Play,
  User,
} from 'lucide-react';
import { SKIN_BY_ID } from '../game/constants';
import type { PlayerAccountProfile } from '../game/onlineTypes';
import {
  getTotalStars,
  getXpForNextLevel,
  isSkillNodeUnlocked,
} from '../game/storage';
import type { SaveData, SkillNodeId, StoryChapterDef } from '../game/types';
import {
  getPlayerRank,
  SECRET_BOSS_DIALOGUE,
  SKILL_NODES,
  STORY_CHAPTERS,
} from '../game/v3data';
import type { AuthenticatedPlayer } from '../services/authSession';
import { SkinPortrait } from './GameIcons';
import { CurrencyChips, ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

type ProfileTab = 'stats' | 'skills' | 'story';

interface ProfileModalProps {
  save: SaveData;
  account: PlayerAccountProfile | null;
  firebaseUser?: AuthenticatedPlayer | null;
  onPurchaseSkillNode: (nodeId: SkillNodeId) => void;
  onReplayStoryChapter: (chapter: StoryChapterDef) => void;
  onOpenAchievements: () => void;
  onOpenOnlineAccount: () => void;
  onSignOut?: () => Promise<void>;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  save,
  account,
  firebaseUser = null,
  onPurchaseSkillNode,
  onReplayStoryChapter,
  onOpenAchievements,
  onOpenOnlineAccount,
  onSignOut,
  onClose,
}) => {
  const hi = save.language === 'hi';
  const [activeTab, setActiveTab] = useState<ProfileTab>('stats');
  const [signingOut, setSigningOut] = useState(false);

  const skin = SKIN_BY_ID[save.selectedSkin];
  const rank = getPlayerRank(save.playerLevel);
  const xpNeeded = getXpForNextLevel(save.playerLevel);
  const xpPct = Math.min(100, Math.round((save.xp / xpNeeded) * 100));
  const totalStars = getTotalStars(save);
  const displayName =
    account?.username ||
    firebaseUser?.displayName ||
    firebaseUser?.email?.split('@')[0] ||
    (hi ? rank.hindiTitle : rank.title);

  const handleLogoutClick = async () => {
    if (!onSignOut || signingOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
      onClose();
    } finally {
      setSigningOut(false);
    }
  };

  const tabs: ModalTabItem[] = [
    { id: 'stats', label: hi ? 'प्रोफ़ाइल' : 'Overview', icon: <User className="w-4 h-4" />, testId: 'profile-tab-stats' },
    { id: 'skills', label: hi ? 'स्किल्स' : 'Skills', icon: <GitBranch className="w-4 h-4" />, testId: 'profile-tab-skills' },
    { id: 'story', label: hi ? 'कहानी' : 'Story', icon: <BookOpen className="w-4 h-4" />, testId: 'profile-tab-story' },
    {
      id: 'awards',
      label: hi ? 'पुरस्कार' : 'Awards',
      icon: <Award className="w-4 h-4 text-[#A78BFA]" />,
      onClick: () => {
        onClose();
        onOpenAchievements();
      },
    },
    {
      id: 'cloud',
      label: hi ? 'क्लाउड' : 'Cloud',
      icon: <Globe className="w-4 h-4 text-[#38BDF8]" />,
      testId: 'open-account-btn',
      onClick: () => {
        onClose();
        onOpenOnlineAccount();
      },
    },
  ];

  if (onSignOut && firebaseUser) {
    tabs.push({
      id: 'logout',
      label: signingOut ? (hi ? 'रुको...' : 'Exit...') : hi ? 'लॉगआउट' : 'Log Out',
      icon: <LogOut className="w-4 h-4" />,
      tone: 'danger',
      disabled: signingOut,
      testId: 'profile-signout-btn',
      onClick: () => void handleLogoutClick(),
    });
  }

  return (
    <ModalShell
      title={hi ? 'प्रोफ़ाइल' : 'Profile'}
      ariaLabel={hi ? 'प्रोफ़ाइल' : 'Profile'}
      testId="profile-modal"
      maxWidthClass="max-w-[860px]"
      closeLabel={hi ? 'बंद करें' : 'Close profile'}
      headerRight={
        <CurrencyChips
          coins={save.totalCoins}
          embers={save.totalEmbers ?? 0}
          gems={save.totalGems}
        />
      }
      tabs={tabs}
      activeTabId={activeTab}
      onSelectTab={(id) => setActiveTab(id as ProfileTab)}
      onClose={onClose}
    >
      {/* Overview in 2 columns (avatar & stats left, progress right) */}
      {activeTab === 'stats' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className={`${UI.card} p-2.5 flex flex-col gap-2.5`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-12 h-12 rounded-[10px] bg-[#0E0F1A] border border-white/[0.06] flex items-center justify-center shrink-0">
                <SkinPortrait skin={skin} size={42} />
              </div>
              <div className="min-w-0">
                <div className="font-display text-[15px] font-bold text-[#F8FAFC] truncate">
                  {displayName}
                </div>
                {firebaseUser?.email && (
                  <div className="text-[12px] text-[#38BDF8] truncate">{firebaseUser.email}</div>
                )}
                <div className="text-[12px] text-[#94A3B8] tabular-nums">
                  {hi ? rank.hindiTitle : rank.title} · Lv.{save.playerLevel}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: hi ? 'लेवल पूर्ण' : 'Levels', value: Object.keys(save.completedLevels).length },
                { label: hi ? 'बॉस पराजित' : 'Bosses', value: save.bossesDefeated.length },
                { label: hi ? 'शत्रु पराजित' : 'Defeated', value: save.stats.enemiesDefeated },
                { label: hi ? 'कॉम्बो' : 'Max Combo', value: `${save.stats.maxCombo}×` },
              ].map((stat) => (
                <div key={stat.label} className="p-2 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06] text-center">
                  <div className="text-[12px] text-[#94A3B8] truncate">{stat.label}</div>
                  <div className="font-display text-[16px] font-bold text-[#F8FAFC] tabular-nums">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`${UI.card} p-2.5 flex flex-col justify-between gap-2.5`}>
            <div>
              <div className="flex items-center justify-between text-[13px] font-semibold text-[#F8FAFC]">
                <span>{hi ? 'रैंक प्रगति' : 'Progress'}</span>
                <span className="text-[#38BDF8] tabular-nums">Lv.{save.playerLevel}</span>
              </div>
              <div className="text-[12px] text-[#94A3B8] tabular-nums mt-0.5">
                {save.xp} / {xpNeeded} XP ({xpPct}%)
              </div>
              <div className="h-2 rounded-full bg-[#0E0F1A] overflow-hidden mt-1.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#38BDF8] transition-all"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div className="p-2 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06]">
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'कुल सितारे' : 'Total Stars'}</div>
                <div className="text-[15px] font-bold text-[#38BDF8] tabular-nums">{totalStars} ★</div>
              </div>
              <div className="p-2 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06]">
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'अनलॉक स्किन' : 'Skins'}</div>
                <div className="text-[15px] font-bold text-[#A78BFA] tabular-nums">{save.ownedSkins.length}</div>
              </div>
              <div className="p-2 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06]">
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'उपलब्धियाँ' : 'Awards'}</div>
                <div className="text-[15px] font-bold text-[#F8FAFC] tabular-nums">
                  {save.unlockedAchievements.length}
                </div>
              </div>
              <div className="p-2 rounded-[8px] bg-[#0E0F1A] border border-white/[0.06]">
                <div className="text-[12px] text-[#94A3B8]">{hi ? 'अस्त्र' : 'Weapons'}</div>
                <div className="text-[15px] font-bold text-[#F8FAFC] tabular-nums">
                  {save.ownedWeapons.length}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Skills in 2 columns */}
      {activeTab === 'skills' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {SKILL_NODES.map((node) => {
            const current = save.skillTree[node.id] ?? 0;
            const unlocked = isSkillNodeUnlocked(save, node.id);
            const maxed = current >= node.maxLevel;
            const coinCost = node.costCoins + current * 30;
            const gemCost = node.costGems + current;
            const canBuy =
              unlocked && !maxed && save.totalCoins >= coinCost && save.totalGems >= gemCost;

            return (
              <div
                key={node.id}
                data-testid={`skill-node-${node.id}`}
                className={`${maxed ? UI.cardActive : UI.card} p-2 flex items-center justify-between gap-2 min-w-0`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-semibold text-[#F8FAFC] truncate">
                      {hi ? node.hindiName : node.name}
                    </span>
                    <span className="text-[12px] font-semibold text-[#38BDF8] tabular-nums shrink-0">
                      {current}/{node.maxLevel}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#94A3B8] capitalize truncate">
                    {node.branch} · T{node.tier}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onPurchaseSkillNode(node.id)}
                  className={
                    maxed
                      ? UI.btnSecondarySm
                      : canBuy
                        ? UI.btnPrimaryXs
                        : UI.btnDisabledSm
                  }
                >
                  {maxed ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>MAX</span>
                    </>
                  ) : !unlocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>{hi ? 'लॉक' : 'Lock'}</span>
                    </>
                  ) : (
                    <span className="tabular-nums">
                      {coinCost}c·{gemCost}g
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Story in 2 columns */}
      {activeTab === 'story' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {[...STORY_CHAPTERS, SECRET_BOSS_DIALOGUE].map((ch) => {
            const reached =
              ch.chapterNumber === 6
                ? save.secretBossDefeated || save.storyChaptersSeen.includes(6)
                : save.unlockedLevel >= ch.triggerLevel ||
                  save.storyChaptersSeen.includes(ch.chapterNumber);
            return (
              <div
                key={ch.chapterNumber}
                className={`${UI.card} p-2 flex items-center justify-between gap-2 min-w-0`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F8FAFC] truncate">
                    {hi ? ch.hindiTitle : ch.title}
                  </div>
                  <div className="text-[12px] text-[#94A3B8] tabular-nums">
                    {hi ? `लेवल ${ch.triggerLevel}` : `Lv.${ch.triggerLevel}`}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!reached}
                  onClick={() => onReplayStoryChapter(ch)}
                  className={reached ? UI.btnSecondarySm : UI.btnDisabledSm}
                >
                  {reached ? <Play className="w-3.5 h-3.5 text-[#38BDF8]" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{reached ? (hi ? 'देखें' : 'Play') : hi ? 'लॉक' : 'Locked'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
};
