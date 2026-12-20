import React, { useState } from 'react';
import {
  Backpack,
  BookOpen,
  CheckCircle2,
  Footprints,
  Hammer,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import { OPEN_WORLD_QUESTS } from '../game/openWorldData';
import {
  advanceQuestObjectives,
  ARMOR_BY_ID,
  ARMORS,
  canCraftRecipe,
  completeQuest,
  CRAFTING_RECIPES,
  craftRecipe,
  createDefaultOpenWorldSave,
  getArmorStats,
  getMountStats,
  INVENTORY_ITEMS,
  ITEM_BY_ID,
  MOUNTS,
  STORY_ENDINGS,
  upgradeArmor,
  upgradeMount,
} from '../game/openWorldSystems';
import type { ArmorId, InventoryCategory, MountId, QuestCategory } from '../game/openWorldTypes';
import type { SaveData, WeaponId } from '../game/types';
import { WEAPON_BY_ID } from '../game/v3data';
import { CurrencyChips, ModalShell, type ModalTabItem } from './ModalShell';
import { UI } from './uiTokens';

interface InventoryCraftingModalProps {
  save: SaveData;
  initialTab?: 'inventory' | 'crafting' | 'mounts' | 'quests';
  onSaveChanged: (nextSave: SaveData) => void;
  onClose: () => void;
}

const INV_CATEGORIES: Array<{ id: 'all' | InventoryCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'weapons', label: 'Weapons' },
  { id: 'armor', label: 'Armor' },
  { id: 'potions', label: 'Potions' },
  { id: 'materials', label: 'Materials' },
  { id: 'rare_gems', label: 'Gems' },
  { id: 'keys', label: 'Keys' },
  { id: 'collectibles', label: 'Relics' },
];

const QUEST_CAT_LABELS: Record<QuestCategory, string> = {
  main_story: 'Main',
  side: 'Side',
  exploration: 'Explore',
  treasure_hunt: 'Hunt',
  boss_mission: 'Boss',
  daily_challenge: 'Daily',
};

export const InventoryCraftingModal: React.FC<InventoryCraftingModalProps> = ({
  save,
  initialTab = 'inventory',
  onSaveChanged,
  onClose,
}) => {
  const isHi = save.language === 'hi';
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const [tab, setTab] = useState<'inventory' | 'crafting' | 'mounts' | 'quests'>(initialTab);
  const [catFilter, setCatFilter] = useState<'all' | InventoryCategory>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleEquipWeapon = (wId: WeaponId) => {
    onSaveChanged({ ...save, equippedWeapon: wId, lastSavedAt: new Date().toISOString() });
    setStatusMsg(`Equipped ${WEAPON_BY_ID[wId].name}`);
  };

  const handleEquipArmor = (aId: ArmorId) => {
    onSaveChanged({
      ...save,
      openWorld: { ...ow, equippedArmor: aId },
      lastSavedAt: new Date().toISOString(),
    });
    setStatusMsg(`Equipped ${ARMOR_BY_ID[aId].name}`);
  };

  const handleUpgradeArmor = (aId: ArmorId) => {
    const res = upgradeArmor(save, aId);
    if (res.success) {
      soundEngine.playEvents([{ type: 'craft_anvil' }]);
      onSaveChanged(res.nextSave);
      setStatusMsg(`Upgraded ${ARMOR_BY_ID[aId].name} to Lv.${res.nextSave.openWorld?.armorLevels[aId]}!`);
    } else if (res.reason) {
      setStatusMsg(res.reason);
    }
  };

  const handleCraft = (recipeId: string) => {
    const res = craftRecipe(save, recipeId);
    if (res.success) {
      soundEngine.playEvents([{ type: 'craft_anvil' }]);
      let nextSave = res.nextSave;
      if (nextSave.openWorld) {
        const qRes = advanceQuestObjectives(nextSave.openWorld, OPEN_WORLD_QUESTS, 'craft_item', recipeId, 1);
        nextSave = { ...nextSave, openWorld: qRes.nextOw };
      }
      onSaveChanged(nextSave);
      const rName = CRAFTING_RECIPES.find((r) => r.id === recipeId)?.name ?? 'Item';
      setStatusMsg(`Crafted ${rName}!`);
    } else if (res.reason) {
      setStatusMsg(res.reason);
    }
  };

  const handleToggleMount = (mId: MountId) => {
    const nextActive = ow.activeMount === mId ? null : mId;
    if (nextActive) soundEngine.playEvents([{ type: 'mount_summon' }]);
    onSaveChanged({
      ...save,
      openWorld: { ...ow, activeMount: nextActive },
      lastSavedAt: new Date().toISOString(),
    });
    setStatusMsg(nextActive ? `Summoned ${mId.replace('_', ' ')}` : 'Mount dismissed');
  };

  const handleUpgradeMount = (mId: MountId) => {
    const res = upgradeMount(save, mId);
    if (res.success) {
      soundEngine.playEvents([{ type: 'craft_anvil' }]);
      onSaveChanged(res.nextSave);
      setStatusMsg(`Upgraded mount to Lv.${res.nextSave.openWorld?.mountLevels[mId]}!`);
    } else if (res.reason) {
      setStatusMsg(res.reason);
    }
  };

  const handleTrackQuest = (questId: string) => {
    onSaveChanged({
      ...save,
      openWorld: { ...ow, trackedQuestId: questId },
    });
  };

  const handleTurnInQuest = (questId: string) => {
    const q = OPEN_WORLD_QUESTS.find((x) => x.id === questId);
    if (!q) return;
    const res = completeQuest(save, q);
    if (res.completed) {
      soundEngine.playEvents([{ type: 'victory' }]);
      onSaveChanged(res.nextSave);
      setStatusMsg(`Quest Complete! ${res.rewardSummary}`);
    }
  };

  const bagItems = INVENTORY_ITEMS.filter(
    (item) =>
      (ow.inventory[item.id] ?? 0) > 0 &&
      (catFilter === 'all' || item.category === catFilter),
  );

  const tabs: ModalTabItem[] = [
    { id: 'inventory', label: isHi ? 'बैग' : 'Bag', icon: <Backpack className="w-4 h-4" />, testId: 'ow-tab-inventory' },
    { id: 'crafting', label: isHi ? 'फोर्ज' : 'Forge', icon: <Hammer className="w-4 h-4" />, testId: 'ow-tab-crafting' },
    { id: 'mounts', label: isHi ? 'माउंट्स' : 'Mounts', icon: <Footprints className="w-4 h-4" />, testId: 'ow-tab-mounts' },
    { id: 'quests', label: isHi ? 'मिशन' : 'Quests', icon: <BookOpen className="w-4 h-4" />, testId: 'ow-tab-quests' },
  ];

  return (
    <ModalShell
      title={isHi ? 'बैग व फोर्ज' : 'Inventory & Forge'}
      testId="inventory-crafting-modal"
      maxWidthClass="max-w-[960px]"
      zIndexClass="z-50"
      closeLabel="Close Inventory and Forge"
      headerRight={
        <CurrencyChips
          coins={save.totalCoins}
          gems={save.totalGems}
          extra={
            <span className={`${UI.chip} text-[#38BDF8] hidden sm:inline-flex`}>
              Lv.{save.playerLevel}
            </span>
          }
        />
      }
      tabs={tabs}
      activeTabId={tab}
      onSelectTab={(id) => {
        setTab(id as typeof tab);
        setStatusMsg(null);
      }}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        {statusMsg && (
          <div className="px-2.5 py-1.5 rounded-[8px] bg-[#1D1C31] border border-[#7C3AED]/45 text-[12px] font-semibold text-[#E2E8F0]">
            {statusMsg}
          </div>
        )}

        {/* INVENTORY */}
        {tab === 'inventory' && (
          <>
            <div className="flex flex-wrap gap-1">
              {INV_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className={`h-7 px-2 rounded-[6px] text-[12px] font-semibold border cursor-pointer active:scale-[0.97] ${
                    catFilter === c.id
                      ? 'bg-[#7C3AED] border-[#A78BFA]/60 text-white'
                      : 'bg-[#181A29] border-white/[0.08] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {(catFilter === 'all' || catFilter === 'weapons') && (
              <div>
                <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#A78BFA] mb-1.5 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" /> Weapons ({save.ownedWeapons.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {save.ownedWeapons.map((wId) => {
                    const def = WEAPON_BY_ID[wId];
                    const active = save.equippedWeapon === wId;
                    return (
                      <div
                        key={wId}
                        className={`${active ? UI.cardActive : UI.card} p-2 flex items-center justify-between gap-2 min-w-0`}
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#F8FAFC] truncate">{def.name}</div>
                          <div className="text-[12px] text-[#94A3B8] tabular-nums">
                            Lv.{save.weaponLevels[wId] ?? 1} · {def.baseDamage} DMG
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleEquipWeapon(wId)}
                          className={active ? UI.btnSecondarySm : UI.btnPrimaryXs}
                        >
                          {active ? 'On' : 'Equip'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(catFilter === 'all' || catFilter === 'armor') && (
              <div>
                <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#38BDF8] mb-1.5 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" /> Armor ({ow.ownedArmors.length}/{ARMORS.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {ow.ownedArmors.map((aId) => {
                    const def = ARMOR_BY_ID[aId];
                    const lvl = ow.armorLevels[aId] ?? 1;
                    const st = getArmorStats(aId, lvl);
                    const active = ow.equippedArmor === aId;
                    return (
                      <div
                        key={aId}
                        className={`${active ? UI.cardActive : UI.card} p-2 flex items-center justify-between gap-2`}
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#F8FAFC] truncate">
                            {def.name} <span className="text-[#38BDF8]">Lv.{lvl}</span>
                          </div>
                          <div className="text-[12px] text-[#94A3B8] tabular-nums truncate">
                            DEF {st.defense}% · +{st.bonusHp}HP
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEquipArmor(aId)}
                            className={active ? UI.btnSecondarySm : UI.btnPrimaryXs}
                          >
                            {active ? 'On' : 'Equip'}
                          </button>
                          {lvl < def.maxUpgradeLevel && (
                            <button
                              type="button"
                              onClick={() => handleUpgradeArmor(aId)}
                              className={UI.btnAccentBlueXs}
                            >
                              {55 + lvl * 45}c
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {catFilter !== 'weapons' && catFilter !== 'armor' && (
              <div>
                <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1.5">
                  Bag ({bagItems.length})
                </h3>
                {bagItems.length === 0 ? (
                  <div className={`${UI.card} p-3 text-[12px] text-[#94A3B8]`}>
                    No items in this category yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {bagItems.map((item) => (
                      <div key={item.id} className={`${UI.card} p-2 flex items-start justify-between gap-1.5 min-w-0`}>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#F8FAFC] flex items-center gap-1.5 truncate">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                            <span className="truncate">{item.name}</span>
                          </div>
                          <div className="text-[12px] text-[#94A3B8] truncate">{item.description}</div>
                        </div>
                        <span className="h-[22px] px-1.5 rounded-full bg-[#0E0F1A] text-[12px] font-semibold text-[#38BDF8] tabular-nums shrink-0 inline-flex items-center">
                          ×{ow.inventory[item.id]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* CRAFTING FORGE */}
        {tab === 'crafting' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {CRAFTING_RECIPES.map((recipe) => {
              const check = canCraftRecipe(save, recipe.id);
              return (
                <div key={recipe.id} className={`${UI.card} p-2 flex flex-col justify-between gap-1.5`}>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#F8FAFC] truncate">{recipe.name}</span>
                      <span className="text-[12px] text-[#A78BFA] uppercase font-semibold shrink-0">
                        {recipe.outputCategory}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {Object.entries(recipe.requiredMaterials).map(([matId, need]) => {
                        const have = ow.inventory[matId] ?? 0;
                        return (
                          <span
                            key={matId}
                            className={`text-[12px] font-medium px-1.5 rounded bg-[#0E0F1A] border ${
                              have >= need ? 'border-[#38BDF8]/40 text-[#38BDF8]' : 'border-[#F43F5E]/35 text-[#FDA4AF]'
                            }`}
                          >
                            {ITEM_BY_ID[matId]?.name ?? matId} {have}/{need}
                          </span>
                        );
                      })}
                      <span className="text-[12px] font-medium px-1.5 rounded bg-[#0E0F1A] border border-white/[0.08] text-[#CBD5E1] tabular-nums">
                        {recipe.requiredCoins}c{recipe.requiredGems ? ` · ${recipe.requiredGems}g` : ''}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`craft-btn-${recipe.id}`}
                    disabled={!check.canCraft}
                    onClick={() => handleCraft(recipe.id)}
                    className={`w-full ${check.canCraft ? UI.btnPrimaryXs : UI.btnDisabledSm}`}
                  >
                    {check.canCraft ? `Forge${recipe.outputQty > 1 ? ` ×${recipe.outputQty}` : ''}` : check.reason}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* MOUNTS */}
        {tab === 'mounts' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {MOUNTS.map((m) => {
              const unlocked = ow.unlockedMounts.includes(m.id);
              const lvl = ow.mountLevels[m.id] ?? 1;
              const st = getMountStats(m.id, lvl);
              const active = ow.activeMount === m.id;
              return (
                <div
                  key={m.id}
                  className={`${active ? UI.cardActive : UI.card} p-2 flex flex-col justify-between gap-2 ${
                    !unlocked ? 'opacity-65' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="text-[13px] font-semibold text-[#F8FAFC] truncate">{m.name}</h3>
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: m.accentColor }} />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[12px] text-[#CBD5E1] tabular-nums">
                      <span className="text-[#38BDF8]">+{st.speedBonusPct}% SPD</span>
                      <span className="text-[#A78BFA]">+{st.jumpBonusPct}% JMP</span>
                    </div>
                    <div className="text-[12px] text-[#94A3B8] mt-0.5 tabular-nums">
                      {unlocked ? `Lv.${lvl}/${m.maxLevel}` : m.unlockHint}
                    </div>
                  </div>

                  {unlocked && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleMount(m.id)}
                        className={`flex-1 ${active ? UI.btnDangerSm : UI.btnPrimaryXs}`}
                      >
                        {active ? 'Dismiss' : 'Summon'}
                      </button>
                      {lvl < m.maxLevel && (
                        <button
                          type="button"
                          onClick={() => handleUpgradeMount(m.id)}
                          className={UI.btnAccentBlueXs}
                        >
                          {70 + lvl * 55}c
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* QUESTS */}
        {tab === 'quests' && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {OPEN_WORLD_QUESTS.map((q) => {
                const rt = ow.quests[q.id];
                const isTracked = ow.trackedQuestId === q.id;
                return (
                  <div
                    key={q.id}
                    className={`${rt?.status === 'ready_to_turn_in' ? UI.cardActive : UI.card} p-2 flex flex-col justify-between gap-1.5`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#F8FAFC] truncate">{q.title}</span>
                        <span className="text-[12px] font-semibold text-[#A78BFA] shrink-0">
                          {QUEST_CAT_LABELS[q.category]}
                        </span>
                      </div>
                      <div className="mt-1 space-y-0.5">
                        {q.objectives.map((obj) => {
                          const cur = rt?.objectiveCounts[obj.id] ?? 0;
                          return (
                            <div key={obj.id} className="text-[12px] flex justify-between gap-2 text-[#CBD5E1]">
                              <span className="truncate">{obj.label}</span>
                              <span className={cur >= obj.requiredCount ? 'text-[#38BDF8] font-semibold shrink-0' : 'text-[#94A3B8] shrink-0'}>
                                {rt?.status === 'completed' ? '✓' : `${cur}/${obj.requiredCount}`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06] text-[12px]">
                      <span className="text-[#CBD5E1] tabular-nums">+{q.rewards.xp} XP · +{q.rewards.coins}c</span>
                      {rt?.status === 'completed' ? (
                        <span className="flex items-center gap-1 text-[#38BDF8] font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Done
                        </span>
                      ) : rt?.status === 'ready_to_turn_in' ? (
                        <button type="button" onClick={() => handleTurnInQuest(q.id)} className={UI.btnPrimaryXs}>
                          Claim
                        </button>
                      ) : rt ? (
                        <button
                          type="button"
                          onClick={() => handleTrackQuest(q.id)}
                          className={isTracked ? UI.btnAccentBlueXs : UI.btnSecondarySm}
                        >
                          {isTracked ? 'Tracked' : 'Track'}
                        </button>
                      ) : (
                        <span className="text-[#64748B] truncate">{q.regionId.replace('_', ' ')}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`${UI.card} p-2`}>
              <div className="text-[12px] font-semibold text-[#A78BFA] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Endings ({ow.unlockedEndings.length}/{STORY_ENDINGS.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {STORY_ENDINGS.map((end) => {
                  const got = ow.unlockedEndings.includes(end.id);
                  return (
                    <div
                      key={end.id}
                      className={`p-1.5 rounded-[8px] border text-[12px] ${
                        got ? 'bg-[#1D1C31] border-[#7C3AED]/55 text-[#F8FAFC]' : 'bg-[#0E0F1A] border-white/[0.06] text-[#64748B]'
                      }`}
                    >
                      <div className="font-semibold truncate">{end.isSecret && !got ? '???' : end.title}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
