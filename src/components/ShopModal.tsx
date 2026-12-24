import React, { useState } from 'react';
import {
  Check,
  Clock,
  EyeOff,
  Flame,
  Heart,
  Lock,
  Magnet,
  Shield,
  Sparkles,
  Sword,
  TrendingUp,
  User,
  Wind,
  Zap,
} from 'lucide-react';
import { ABILITIES, SKINS, UPGRADES } from '../game/constants';
import {
  getEffectiveWeaponDamage,
  getUpgradeCost,
  getWeaponUpgradeCost,
  isMilestoneMetForSkin,
} from '../game/storage';
import type { AbilityId, SaveData, SkinId, UpgradeKey, WeaponId } from '../game/types';
import { WEAPONS } from '../game/v3data';
import { SkinPortrait, WeaponBladeThumb } from './GameIcons';
import { CurrencyChips, ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

type ShopTab = 'weapons' | 'heroes' | 'abilities' | 'upgrades';

interface ShopModalProps {
  save: SaveData;
  initialTab?: ShopTab;
  onBuyOrEquipWeapon: (weaponId: WeaponId) => void;
  onUpgradeWeapon: (weaponId: WeaponId) => void;
  onSelectOrBuySkin: (skinId: SkinId) => void;
  onUnlockOrEquipAbility: (abilityId: AbilityId) => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onClose: () => void;
}

const ABILITY_ICONS: Record<AbilityId, React.ComponentType<{ className?: string }>> = {
  double_jump: Wind,
  shadow_dash: Zap,
  shadow_shield: Shield,
  invisibility: EyeOff,
  time_slow: Clock,
};

const UPGRADE_ICONS: Record<UpgradeKey, React.ComponentType<{ className?: string }>> = {
  dash_mastery: Zap,
  shield_fortitude: Shield,
  phantom_veil: EyeOff,
  chrono_warp: Clock,
  vitality_core: Heart,
  treasure_magnet: Magnet,
};

export const ShopModal: React.FC<ShopModalProps> = ({
  save,
  initialTab = 'weapons',
  onBuyOrEquipWeapon,
  onUpgradeWeapon,
  onSelectOrBuySkin,
  onUnlockOrEquipAbility,
  onPurchaseUpgrade,
  onClose,
}) => {
  const [tab, setTab] = useState<ShopTab>(initialTab);
  const hi = save.language === 'hi';

  const tabs: ModalTabItem[] = [
    { id: 'weapons', label: hi ? 'अस्त्र' : 'Weapons', icon: <Sword className="w-4 h-4" />, testId: 'shop-tab-weapons' },
    { id: 'heroes', label: hi ? 'स्किन' : 'Skins', icon: <User className="w-4 h-4" />, testId: 'shop-tab-heroes' },
    { id: 'abilities', label: hi ? 'शक्तियाँ' : 'Abilities', icon: <Zap className="w-4 h-4" />, testId: 'shop-tab-abilities' },
    { id: 'upgrades', label: hi ? 'अपग्रेड' : 'Upgrades', icon: <Flame className="w-4 h-4" />, testId: 'shop-tab-upgrades' },
  ];

  return (
    <ModalShell
      title={hi ? 'शॉप' : 'Shop'}
      ariaLabel={hi ? 'शॉप' : 'Shop'}
      testId="shop-modal"
      maxWidthClass="max-w-[960px]"
      closeLabel={hi ? 'बंद करें' : 'Close shop'}
      headerRight={
        <CurrencyChips
          coins={save.totalCoins}
          embers={save.totalEmbers ?? 0}
          gems={save.totalGems}
        />
      }
      tabs={tabs}
      activeTabId={tab}
      onSelectTab={(id) => setTab(id as ShopTab)}
      onClose={onClose}
    >
      {tab === 'weapons' && (
        <div className="grid grid-cols-3 md:grid-cols-4 gap-1.5">
          {WEAPONS.map((w) => {
            const owned = save.ownedWeapons.includes(w.id);
            const equipped = save.equippedWeapon === w.id;
            const lvl = save.weaponLevels[w.id] ?? 1;
            const dmg = getEffectiveWeaponDamage(w.id, lvl);
            const isMax = lvl >= w.maxUpgradeLevel;
            const upgCost = getWeaponUpgradeCost(w.id, lvl);
            const canBuy = !w.isSecret && save.totalCoins >= w.costCoins && save.totalGems >= w.costGems;
            const canUpgrade =
              owned && !isMax && save.totalCoins >= upgCost.coins && save.totalGems >= upgCost.gems;

            return (
              <div
                key={w.id}
                data-testid={`shop-weapon-${w.id}`}
                className={`${equipped ? UI.cardActive : UI.card} p-2 flex flex-col justify-between gap-1.5 min-w-0`}
              >
                <div className="h-[58px] rounded-[8px] bg-[#0E0F1A] flex items-center justify-center px-2">
                  <WeaponBladeThumb
                    id={w.id}
                    bladeColor={w.bladeColor}
                    bladeGlow={w.bladeGlow}
                    hiltColor={w.hiltColor}
                    className="w-24 h-10"
                  />
                </div>

                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F8FAFC] truncate leading-tight">
                    {hi ? w.hindiName : w.name}
                  </div>
                  <div className="mt-1 inline-flex items-center h-[24px] px-2 rounded-full bg-[#0E0F1A] border border-white/[0.07] text-[12px] font-medium text-[#CBD5E1] tabular-nums max-w-full truncate">
                    {owned
                      ? `Lv.${lvl} · ${dmg} DMG`
                      : w.isSecret
                        ? hi
                          ? 'गुप्त'
                          : 'Secret'
                        : `${w.costCoins}c${w.costGems > 0 ? ` · ${w.costGems}g` : ''}`}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={equipped || (!owned && !canBuy)}
                    onClick={() => onBuyOrEquipWeapon(w.id)}
                    className={`flex-1 min-w-0 ${
                      equipped
                        ? UI.btnSecondarySm
                        : owned || canBuy
                          ? UI.btnPrimaryXs
                          : UI.btnDisabledSm
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                        <span className="truncate">{hi ? 'चयनित' : 'Equipped'}</span>
                      </>
                    ) : owned ? (
                      <span>{hi ? 'चुनें' : 'Equip'}</span>
                    ) : w.isSecret ? (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>{hi ? 'लॉक' : 'Locked'}</span>
                      </>
                    ) : (
                      <span>{hi ? 'खरीदें' : 'Buy'}</span>
                    )}
                  </button>

                  {owned && !isMax && (
                    <button
                      type="button"
                      disabled={!canUpgrade}
                      onClick={() => onUpgradeWeapon(w.id)}
                      title={`${upgCost.coins}c${upgCost.gems > 0 ? ` + ${upgCost.gems}g` : ''}`}
                      aria-label={`Upgrade ${w.name}`}
                      className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 transition-all ${
                        canUpgrade
                          ? 'bg-[#0284C7] hover:bg-[#0EA5E9] text-white cursor-pointer active:scale-[0.97]'
                          : 'bg-[#151724] border border-white/[0.06] text-[#64748B] cursor-not-allowed'
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'heroes' && (
        <div className="grid grid-cols-3 md:grid-cols-4 gap-1.5">
          {SKINS.map((skin) => {
            const owned = save.ownedSkins.includes(skin.id);
            const equipped = save.selectedSkin === skin.id;
            const milestoneReady = !owned && isMilestoneMetForSkin(save, skin);
            const canAfford = !skin.isSecret && save.totalCoins >= skin.cost;
            const canAct = !equipped && (owned || milestoneReady || canAfford);

            return (
              <div
                key={skin.id}
                data-testid={`shop-hero-${skin.id}`}
                className={`${equipped ? UI.cardActive : UI.card} p-2 flex flex-col justify-between gap-1.5 min-w-0`}
              >
                <div className="h-[62px] rounded-[8px] bg-[#0E0F1A] flex items-center justify-center">
                  <SkinPortrait skin={skin} size={50} />
                </div>

                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F8FAFC] truncate leading-tight">
                    {hi ? skin.hindiName : skin.name}
                  </div>
                  <div className="mt-1 inline-flex items-center h-[24px] px-2 rounded-full bg-[#0E0F1A] border border-white/[0.07] text-[12px] font-medium text-[#CBD5E1] tabular-nums max-w-full truncate">
                    {equipped
                      ? hi
                        ? 'चयनित'
                        : 'Equipped'
                      : owned
                        ? hi
                          ? 'अनलॉक'
                          : 'Owned'
                        : milestoneReady
                          ? hi
                            ? 'तैयार'
                            : 'Ready'
                          : skin.isSecret
                            ? hi
                              ? 'गुप्त'
                              : 'Secret'
                            : `${skin.cost}c`}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAct}
                  onClick={() => onSelectOrBuySkin(skin.id)}
                  className={`w-full ${
                    equipped
                      ? UI.btnSecondarySm
                      : canAct
                        ? UI.btnPrimaryXs
                        : UI.btnDisabledSm
                  }`}
                >
                  {equipped ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                      <span className="truncate">{hi ? 'चयनित' : 'Equipped'}</span>
                    </>
                  ) : owned ? (
                    <span>{hi ? 'चुनें' : 'Equip'}</span>
                  ) : milestoneReady ? (
                    <span>{hi ? 'दावा' : 'Claim'}</span>
                  ) : skin.isSecret ? (
                    <>
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{hi ? 'लॉक' : 'Locked'}</span>
                    </>
                  ) : (
                    <span>{hi ? 'खरीदें' : 'Buy'}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'abilities' && (
        <div className="grid grid-cols-3 md:grid-cols-4 gap-1.5">
          {ABILITIES.map((ab) => {
            const Icon = ABILITY_ICONS[ab.id] ?? Sparkles;
            const unlocked = save.unlockedAbilities.includes(ab.id);
            const equipped = ab.isSpecial && save.equippedSpecial === ab.id;
            const canAfford =
              save.totalCoins >= ab.unlockCostCoins && save.totalGems >= ab.unlockCostGems;

            return (
              <div
                key={ab.id}
                className={`${equipped ? UI.cardActive : UI.card} p-2 flex flex-col justify-between gap-1.5 min-w-0`}
              >
                <div className="h-[56px] rounded-[8px] bg-[#0E0F1A] flex items-center justify-center">
                  <Icon className="w-6 h-6 text-[#38BDF8]" />
                </div>

                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F8FAFC] truncate leading-tight">
                    {hi ? ab.hindiName : ab.name}
                  </div>
                  <div className="mt-1 inline-flex items-center h-[24px] px-2 rounded-full bg-[#0E0F1A] border border-white/[0.07] text-[12px] font-medium text-[#CBD5E1] tabular-nums max-w-full truncate">
                    {unlocked
                      ? ab.isSpecial
                        ? equipped
                          ? hi
                            ? 'सक्रिय'
                            : 'Active'
                          : hi
                            ? 'अनलॉक'
                            : 'Owned'
                        : hi
                          ? 'सक्रिय'
                          : 'Active'
                      : `${ab.unlockCostCoins}c${ab.unlockCostGems > 0 ? ` · ${ab.unlockCostGems}g` : ''}`}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={
                    (unlocked && (!ab.isSpecial || equipped)) || (!unlocked && !canAfford)
                  }
                  onClick={() => onUnlockOrEquipAbility(ab.id)}
                  className={`w-full ${
                    unlocked && (!ab.isSpecial || equipped)
                      ? UI.btnSecondarySm
                      : unlocked || canAfford
                        ? UI.btnPrimaryXs
                        : UI.btnDisabledSm
                  }`}
                >
                  {unlocked ? (
                    !ab.isSpecial || equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                        <span className="truncate">{hi ? 'सक्रिय' : 'Equipped'}</span>
                      </>
                    ) : (
                      <span>{hi ? 'चुनें' : 'Equip'}</span>
                    )
                  ) : (
                    <span>{hi ? 'खरीदें' : 'Buy'}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'upgrades' && (
        <div className="grid grid-cols-3 md:grid-cols-4 gap-1.5">
          {UPGRADES.map((upg) => {
            const Icon = UPGRADE_ICONS[upg.key] ?? Sparkles;
            const tier = save.upgrades[upg.key];
            const isMax = tier >= upg.maxLevel;
            const cost = getUpgradeCost(upg.key, tier);
            const canAfford =
              !isMax && save.totalCoins >= cost.coins && save.totalGems >= cost.gems;

            return (
              <div key={upg.key} className={`${UI.card} p-2 flex flex-col justify-between gap-1.5 min-w-0`}>
                <div className="h-[56px] rounded-[8px] bg-[#0E0F1A] flex items-center justify-center relative">
                  <Icon className="w-6 h-6 text-[#A78BFA]" />
                  <span className="absolute top-1 right-1.5 text-[12px] font-semibold text-[#38BDF8] tabular-nums">
                    {tier}/{upg.maxLevel}
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F8FAFC] truncate leading-tight">
                    {hi ? upg.hindiName : upg.name}
                  </div>
                  <div className="mt-1 inline-flex items-center h-[24px] px-2 rounded-full bg-[#0E0F1A] border border-white/[0.07] text-[12px] font-medium text-[#CBD5E1] tabular-nums max-w-full truncate">
                    {isMax
                      ? hi
                        ? 'अधिकतम'
                        : 'Maxed'
                      : `${cost.coins}c${cost.gems > 0 ? ` · ${cost.gems}g` : ''}`}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isMax || !canAfford}
                  onClick={() => onPurchaseUpgrade(upg.key)}
                  className={`w-full ${
                    isMax
                      ? UI.btnSecondarySm
                      : canAfford
                        ? UI.btnPrimaryXs
                        : UI.btnDisabledSm
                  }`}
                >
                  {isMax ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                      <span>MAX</span>
                    </>
                  ) : (
                    <span>{hi ? 'अपग्रेड' : 'Upgrade'}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ModalShell>
  );
};
