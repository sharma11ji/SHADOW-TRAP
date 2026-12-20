import type {
  ArmorDef,
  ArmorId,
  CraftingRecipeDef,
  DayNightState,
  DayPhase,
  DialogueChoiceDef,
  EndingId,
  InventoryItemDef,
  MagicSpellDef,
  MagicSpellId,
  MountDef,
  MountId,
  OpenWorldSaveState,
  QuestDef,
  QuestObjectiveKind,
  QuestRuntimeProgress,
  RegionId,
  StoryDecisionId,
  StoryEndingDef,
} from './openWorldTypes';
import type { SaveData, WeaponId } from './types';

export const DAY_CYCLE_DURATION_SEC = 240; // 4 real minutes per full 24h cycle

// ---- ITEMS, MATERIALS, POTIONS, RARE GEMS, KEYS & COLLECTIBLES ----

export const INVENTORY_ITEMS: InventoryItemDef[] = [
  // Potions & Consumables
  {
    id: 'health_potion',
    name: 'Crimson Vitality Potion',
    hindiName: 'स्वास्थ्य औषधि',
    category: 'potions',
    description: 'Restores 55 HP instantly during exploration or boss fights.',
    hindiDescription: 'तुरंत 55 HP वापस लाता है।',
    rarity: 'common',
    sellCoins: 15,
    buyCoins: 30,
    color: '#F43F5E',
    healHp: 55,
  },
  {
    id: 'greater_health_potion',
    name: 'Sunbloom Elixir',
    hindiName: 'महा स्वास्थ्य अमृत',
    category: 'potions',
    description: 'Restores 110 HP and clears stagger.',
    hindiDescription: '110 HP तुरंत भरता है।',
    rarity: 'rare',
    sellCoins: 35,
    buyCoins: 70,
    color: '#FB7185',
    healHp: 110,
  },
  {
    id: 'energy_potion',
    name: 'Aether Mana Tonic',
    hindiName: 'ऊर्जा औषधि',
    category: 'potions',
    description: 'Restores 65 Mana for Magic Abilities and special strikes.',
    hindiDescription: '65 मैना तुरंत भरता है।',
    rarity: 'common',
    sellCoins: 15,
    buyCoins: 30,
    color: '#38BDF8',
    restoreMana: 65,
  },
  {
    id: 'shadow_ward_draught',
    name: 'Shadow Ward Draught',
    hindiName: 'छाया रक्षा काढ़ा',
    category: 'potions',
    description: 'Boosts attack power by +35% for 25 seconds.',
    hindiDescription: '25 सेकंड के लिए हमले की शक्ति +35% बढ़ाता है।',
    rarity: 'epic',
    sellCoins: 45,
    buyCoins: 95,
    color: '#C084FC',
    buffKind: 'attack_boost',
    buffDurationSec: 25,
  },
  {
    id: 'lantern_elixir',
    name: 'Moonlight Lantern Elixir',
    hindiName: 'चंद्र प्रकाश अमृत',
    category: 'potions',
    description: 'Illuminates dark zones and grants +25% Defense for 35 seconds.',
    hindiDescription: 'अंधेरे क्षेत्रों में रक्षा +25% बढ़ाता है।',
    rarity: 'rare',
    sellCoins: 35,
    buyCoins: 75,
    color: '#FBBF24',
    buffKind: 'defense_boost',
    buffDurationSec: 35,
  },

  // Crafting Materials
  {
    id: 'forest_herb',
    name: 'Moonleaf Herb',
    hindiName: 'मूनलीफ जड़ी',
    category: 'materials',
    description: 'Luminescent herb gathered across the Dark Forest.',
    hindiDescription: 'डार्क फॉरेस्ट में मिलने वाली चमकदार जड़ी।',
    rarity: 'common',
    sellCoins: 8,
    buyCoins: 18,
    color: '#34D399',
  },
  {
    id: 'shadow_essence',
    name: 'Shadow Essence',
    hindiName: 'छाया तत्व',
    category: 'materials',
    description: 'Condensed dark mist dropped by Shadow monsters.',
    hindiDescription: 'शैडो राक्षसों से प्राप्त रहस्यमयी तत्व।',
    rarity: 'common',
    sellCoins: 12,
    buyCoins: 26,
    color: '#A855F7',
  },
  {
    id: 'iron_ore',
    name: 'Ruined Iron Ingot',
    hindiName: 'लोहे की ईंट',
    category: 'materials',
    description: 'Sturdy forged metal salvaged from the Abandoned Kingdom.',
    hindiDescription: 'खंडहर साम्राज्य से प्राप्त मजबूत धातु।',
    rarity: 'common',
    sellCoins: 14,
    buyCoins: 30,
    color: '#94A3B8',
  },
  {
    id: 'crystal_shard',
    name: 'Deep Crystal Shard',
    hindiName: 'क्रिस्टल टुकड़ा',
    category: 'materials',
    description: 'Resonant azure shard mined in the Underground Empire.',
    hindiDescription: 'भूमिगत साम्राज्य का चमकता क्रिस्टल।',
    rarity: 'rare',
    sellCoins: 24,
    buyCoins: 50,
    color: '#22D3EE',
  },
  {
    id: 'frost_core',
    name: 'Frostpeak Core',
    hindiName: 'हिम कोर',
    category: 'materials',
    description: 'Frozen arcane core from the Haunted Mountains.',
    hindiDescription: 'डरावने पहाड़ों का बर्फीला कोर।',
    rarity: 'epic',
    sellCoins: 34,
    buyCoins: 75,
    color: '#60A5FA',
  },
  {
    id: 'void_ember',
    name: 'Void Sovereign Ember',
    hindiName: 'शून्य अंगारा',
    category: 'materials',
    description: 'Blazing shard of the Shadow Realm itself.',
    hindiDescription: 'शैडो रियलम का दुर्लभ अंगारा।',
    rarity: 'legendary',
    sellCoins: 55,
    color: '#F43F5E',
  },

  // Rare Gems
  {
    id: 'lunar_opal',
    name: 'Lunar Opal',
    hindiName: 'चंद्र ओपल',
    category: 'rare_gems',
    description: 'A luminous night-forged gemstone prized by blacksmiths.',
    hindiDescription: 'रात में चमकने वाला दुर्लभ रत्न।',
    rarity: 'rare',
    sellCoins: 60,
    color: '#E879F9',
  },
  {
    id: 'crimson_ruby',
    name: 'Royal Blood Ruby',
    hindiName: 'शाही रूबी',
    category: 'rare_gems',
    description: 'Ancient crown jewel hidden inside kingdom vaults.',
    hindiDescription: 'प्राचीन शाही खजाने का रत्न।',
    rarity: 'epic',
    sellCoins: 95,
    color: '#FB7185',
  },
  {
    id: 'eclipse_diamond',
    name: 'Eclipse Prism Diamond',
    hindiName: 'ग्रहण हीरा',
    category: 'rare_gems',
    description: 'Legendary gemstone capable of channeling sovereign magic.',
    hindiDescription: 'पौराणिक शक्ति वाला ग्रहण हीरा।',
    rarity: 'legendary',
    sellCoins: 160,
    color: '#FDE047',
  },

  // Keys
  {
    id: 'forest_ruin_key',
    name: 'Mossbound Vault Key',
    hindiName: 'जंगल तहखाना चाबी',
    category: 'keys',
    description: 'Opens sealed treasure vaults in the Dark Forest.',
    hindiDescription: 'डार्क फॉरेस्ट के बंद खजाने खोलती है।',
    rarity: 'rare',
    sellCoins: 0,
    color: '#F59E0B',
  },
  {
    id: 'kingdom_gate_key',
    name: 'Citadel Seal Key',
    hindiName: 'गढ़ मुहर चाबी',
    category: 'keys',
    description: 'Unlocks royal chambers in the Abandoned Kingdom.',
    hindiDescription: 'खंडहर साम्राज्य के शाही कक्ष खोलती है।',
    rarity: 'rare',
    sellCoins: 0,
    color: '#FBBF24',
  },
  {
    id: 'shadow_sanctum_key',
    name: 'Shadow Throne Key',
    hindiName: 'छाया सिंहासन चाबी',
    category: 'keys',
    description: 'Grants passage to the Shadow King’s Inner Sanctum.',
    hindiDescription: 'शैडो किंग के अंतिम कक्ष का द्वार खोलती है।',
    rarity: 'legendary',
    sellCoins: 0,
    color: '#F43F5E',
  },

  // Collectibles & Region Relics
  {
    id: 'relic_sylvan_heart',
    name: 'Relic: Sylvan Heart',
    hindiName: 'अवशेष: वन हृदय',
    category: 'collectibles',
    description: 'Ancient emerald relic of the Dark Forest.',
    hindiDescription: 'डार्क फॉरेस्ट का प्राचीन अवशेष।',
    rarity: 'legendary',
    sellCoins: 0,
    color: '#10B981',
  },
  {
    id: 'relic_fallen_crown',
    name: 'Relic: Fallen Crown',
    hindiName: 'अवशेष: गिरा मुकुट',
    category: 'collectibles',
    description: 'Shattered signet of the Abandoned Kingdom.',
    hindiDescription: 'खंडहर साम्राज्य का शाही मुकुट।',
    rarity: 'legendary',
    sellCoins: 0,
    color: '#F59E0B',
  },
  {
    id: 'relic_abyss_compass',
    name: 'Relic: Abyssal Compass',
    hindiName: 'अवशेष: पाताल कंपास',
    category: 'collectibles',
    description: 'Crystal compass of the Underground Empire.',
    hindiDescription: 'भूमिगत साम्राज्य का क्रिस्टल कंपास।',
    rarity: 'legendary',
    sellCoins: 0,
    color: '#22D3EE',
  },
  {
    id: 'relic_frost_bell',
    name: 'Relic: Frostpeak Bell',
    hindiName: 'अवशेष: हिम घंटी',
    category: 'collectibles',
    description: 'Spirit bell from the Haunted Mountains.',
    hindiDescription: 'डरावने पहाड़ों की आत्मा घंटी।',
    rarity: 'legendary',
    sellCoins: 0,
    color: '#93C5FD',
  },
  {
    id: 'relic_eclipse_seal',
    name: 'Relic: Eclipse Seal',
    hindiName: 'अवशेष: ग्रहण मुहर',
    category: 'collectibles',
    description: 'Final sovereign seal of the Shadow Realm.',
    hindiDescription: 'शैडो रियलम की अंतिम मुहर।',
    rarity: 'legendary',
    sellCoins: 0,
    color: '#F43F5E',
  },
  {
    id: 'ancient_chronicle_page',
    name: 'Lost Kingdom Chronicle',
    hindiName: 'खोए राज्य की पांडुलिपि',
    category: 'collectibles',
    description: 'A hidden lore scroll chronicling the fall of the Lost Shadow Kingdom.',
    hindiDescription: 'खोए हुए शैडो किंगडम के इतिहास का पन्ना।',
    rarity: 'epic',
    sellCoins: 0,
    color: '#FDE047',
  },
];

export const ITEM_BY_ID: Record<string, InventoryItemDef> = Object.fromEntries(
  INVENTORY_ITEMS.map((item) => [item.id, item]),
);

// ---- ARMOR SETS ----

export const ARMORS: ArmorDef[] = [
  {
    id: 'wanderer_cloak',
    name: 'Lantern Wanderer Cloak',
    hindiName: 'लैंटर्न यात्री लबादा',
    description: 'Light woven cloak offering agile mobility and basic shadow protection.',
    defense: 8,
    bonusHp: 0,
    bonusMana: 10,
    bonusSpeedPct: 4,
    rarity: 'common',
    accentColor: '#F59E0B',
    maxUpgradeLevel: 5,
    perkLabel: '+4% Speed & Lantern Glow',
  },
  {
    id: 'forest_warden_mail',
    name: 'Forest Warden Mail',
    hindiName: 'वन रक्षक कवच',
    description: 'Reinforced bark-steel armor forged with Moonleaf Herbs.',
    defense: 18,
    bonusHp: 25,
    bonusMana: 15,
    bonusSpeedPct: 6,
    rarity: 'rare',
    accentColor: '#34D399',
    maxUpgradeLevel: 5,
    perkLabel: '+25 HP & Faster Mana Regen',
  },
  {
    id: 'kingdom_vanguard_plate',
    name: 'Kingdom Vanguard Plate',
    hindiName: 'साम्राज्य योद्धा कवच',
    description: 'Royal knight armor salvaged and reforged with Ruined Iron.',
    defense: 28,
    bonusHp: 50,
    bonusMana: 20,
    bonusSpeedPct: 2,
    rarity: 'epic',
    accentColor: '#FBBF24',
    maxUpgradeLevel: 5,
    perkLabel: '+50 HP & Heavy Stagger Resist',
  },
  {
    id: 'abyssal_crystal_aegis',
    name: 'Abyssal Crystal Aegis',
    hindiName: 'पाताल क्रिस्टल कवच',
    description: 'Arcane crystalline mail pulsing with Underground Empire energy.',
    defense: 36,
    bonusHp: 65,
    bonusMana: 45,
    bonusSpeedPct: 8,
    rarity: 'epic',
    accentColor: '#22D3EE',
    maxUpgradeLevel: 5,
    perkLabel: '+45 Mana & +15% Spell Power',
  },
  {
    id: 'shadow_sovereign_shroud',
    name: 'Shadow Sovereign Shroud',
    hindiName: 'छाया सम्राट कवच',
    description: 'Mythic royal regalia forged from Void Embers and Eclipse Diamonds.',
    defense: 46,
    bonusHp: 100,
    bonusMana: 60,
    bonusSpeedPct: 12,
    rarity: 'legendary',
    accentColor: '#F43F5E',
    maxUpgradeLevel: 5,
    perkLabel: '+100 HP, +12% Speed & Void Aura',
  },
];

export const ARMOR_BY_ID: Record<ArmorId, ArmorDef> = Object.fromEntries(
  ARMORS.map((a) => [a.id, a]),
) as Record<ArmorId, ArmorDef>;

// ---- CRAFTING RECIPES ----

export const CRAFTING_RECIPES: CraftingRecipeDef[] = [
  {
    id: 'craft_health_potion',
    name: 'Crimson Vitality Potion',
    hindiName: 'स्वास्थ्य औषधि बनाएं',
    outputCategory: 'potion',
    outputId: 'health_potion',
    outputQty: 2,
    description: 'Brew 2 Crimson Vitality Potions from Moonleaf Herbs.',
    requiredMaterials: { forest_herb: 2 },
    requiredCoins: 15,
    requiredGems: 0,
  },
  {
    id: 'craft_energy_potion',
    name: 'Aether Mana Tonic',
    hindiName: 'ऊर्जा औषधि बनाएं',
    outputCategory: 'potion',
    outputId: 'energy_potion',
    outputQty: 2,
    description: 'Distill 2 Aether Mana Tonics from Shadow Essence.',
    requiredMaterials: { shadow_essence: 2 },
    requiredCoins: 15,
    requiredGems: 0,
  },
  {
    id: 'craft_greater_health_potion',
    name: 'Sunbloom Elixir',
    hindiName: 'महा स्वास्थ्य अमृत',
    outputCategory: 'potion',
    outputId: 'greater_health_potion',
    outputQty: 1,
    description: 'Concentrated healing brew restoring 110 HP.',
    requiredMaterials: { forest_herb: 3, crystal_shard: 1 },
    requiredCoins: 35,
    requiredGems: 0,
  },
  {
    id: 'craft_shadow_ward',
    name: 'Shadow Ward Draught',
    hindiName: 'छाया रक्षा काढ़ा',
    outputCategory: 'special',
    outputId: 'shadow_ward_draught',
    outputQty: 1,
    description: 'Special combat elixir boosting attack damage by +35% for 25s.',
    requiredMaterials: { shadow_essence: 3, forest_herb: 1 },
    requiredCoins: 40,
    requiredGems: 0,
  },
  {
    id: 'craft_lantern_elixir',
    name: 'Moonlight Lantern Elixir',
    hindiName: 'चंद्र प्रकाश अमृत',
    outputCategory: 'special',
    outputId: 'lantern_elixir',
    outputQty: 1,
    description: 'Illuminates darkness and boosts Defense +25% for 35s.',
    requiredMaterials: { forest_herb: 2, iron_ore: 1 },
    requiredCoins: 35,
    requiredGems: 0,
  },
  {
    id: 'craft_forest_warden_mail',
    name: 'Forest Warden Mail',
    hindiName: 'वन रक्षक कवच गढ़ें',
    outputCategory: 'armor',
    outputId: 'forest_warden_mail',
    outputQty: 1,
    description: 'Forge sturdy Forest Warden Mail (+18% DEF, +25 HP).',
    requiredMaterials: { forest_herb: 3, shadow_essence: 2 },
    requiredCoins: 60,
    requiredGems: 0,
    requiresBlacksmith: true,
  },
  {
    id: 'craft_kingdom_vanguard_plate',
    name: 'Kingdom Vanguard Plate',
    hindiName: 'साम्राज्य कवच गढ़ें',
    outputCategory: 'armor',
    outputId: 'kingdom_vanguard_plate',
    outputQty: 1,
    description: 'Forge heavy royal Vanguard Plate (+28% DEF, +50 HP).',
    requiredMaterials: { iron_ore: 4, shadow_essence: 3 },
    requiredCoins: 140,
    requiredGems: 1,
    requiresBlacksmith: true,
  },
  {
    id: 'craft_abyssal_crystal_aegis',
    name: 'Abyssal Crystal Aegis',
    hindiName: 'क्रिस्टल कवच गढ़ें',
    outputCategory: 'armor',
    outputId: 'abyssal_crystal_aegis',
    outputQty: 1,
    description: 'Forge arcane Crystal Aegis (+36% DEF, +65 HP, +45 Mana).',
    requiredMaterials: { crystal_shard: 4, frost_core: 2 },
    requiredCoins: 240,
    requiredGems: 2,
    requiresBlacksmith: true,
  },
  {
    id: 'craft_shadow_sovereign_shroud',
    name: 'Shadow Sovereign Shroud',
    hindiName: 'छाया सम्राट कवच गढ़ें',
    outputCategory: 'armor',
    outputId: 'shadow_sovereign_shroud',
    outputQty: 1,
    description: 'Forge the mythic Sovereign Shroud (+46% DEF, +100 HP).',
    requiredMaterials: { void_ember: 3, frost_core: 2, eclipse_diamond: 1 },
    requiredCoins: 380,
    requiredGems: 4,
    requiresBlacksmith: true,
  },
  {
    id: 'craft_dark_blade',
    name: 'Forge Dark Blade',
    hindiName: 'डार्क ब्लेड गढ़ें',
    outputCategory: 'weapon',
    outputId: 'dark_blade',
    outputQty: 1,
    description: 'Smith the heavy armor-cleaving Dark Blade weapon.',
    requiredMaterials: { iron_ore: 3, shadow_essence: 3 },
    requiredCoins: 90,
    requiredGems: 0,
    requiresBlacksmith: true,
  },
  {
    id: 'craft_crystal_blade',
    name: 'Forge Crystal Blade',
    hindiName: 'क्रिस्टल ब्लेड गढ़ें',
    outputCategory: 'weapon',
    outputId: 'crystal_blade',
    outputQty: 1,
    description: 'Smith the swift Crystal Blade infused with deep shards.',
    requiredMaterials: { crystal_shard: 4, lunar_opal: 1 },
    requiredCoins: 160,
    requiredGems: 1,
    requiresBlacksmith: true,
  },
  {
    id: 'craft_flame_sword',
    name: 'Forge Flame Sword',
    hindiName: 'फ्लेम स्वॉर्ड गढ़ें',
    outputCategory: 'weapon',
    outputId: 'flame_sword',
    outputQty: 1,
    description: 'Smith the blazing Flame Sword to burn shadow beasts.',
    requiredMaterials: { iron_ore: 3, void_ember: 2, crimson_ruby: 1 },
    requiredCoins: 220,
    requiredGems: 2,
    requiresBlacksmith: true,
  },
];

// ---- MOUNTS ----

export const MOUNTS: MountDef[] = [
  {
    id: 'shadow_wolf',
    name: 'Shadow Wolf',
    hindiName: 'शैडो वुल्फ',
    description: 'Swift forest predator bonded in the Dark Forest. Boosts sprint speed and nimble leaps.',
    unlockQuestId: 'q_mount_shadow_wolf',
    unlockHint: 'Complete "Pack of the Moonlit Glade" quest in Dark Forest.',
    speedBonusPct: 40,
    jumpBonusPct: 14,
    dashCooldownMult: 0.78,
    primaryColor: '#475569',
    accentColor: '#38BDF8',
    maxLevel: 5,
  },
  {
    id: 'dark_horse',
    name: 'Dark Warhorse',
    hindiName: 'डार्क हॉर्स',
    description: 'Armored royal steed of the Abandoned Kingdom with relentless charge speed.',
    unlockQuestId: 'q_mount_dark_horse',
    unlockHint: 'Complete "Stallion of the Fallen Keep" quest in Abandoned Kingdom.',
    speedBonusPct: 56,
    jumpBonusPct: 18,
    dashCooldownMult: 0.72,
    primaryColor: '#27272A',
    accentColor: '#F59E0B',
    maxLevel: 5,
  },
  {
    id: 'phantom_beast',
    name: 'Phantom Beast',
    hindiName: 'फैंटम बीस्ट',
    description: 'Spectral winged chimera of the Haunted Mountains capable of soaring jumps.',
    unlockQuestId: 'q_mount_phantom_beast',
    unlockHint: 'Complete "Taming the Frostpeak Phantom" quest in Haunted Mountains.',
    speedBonusPct: 68,
    jumpBonusPct: 30,
    dashCooldownMult: 0.62,
    primaryColor: '#4C1D95',
    accentColor: '#E879F9',
    maxLevel: 5,
  },
];

export const MOUNT_BY_ID: Record<MountId, MountDef> = Object.fromEntries(
  MOUNTS.map((m) => [m.id, m]),
) as Record<MountId, MountDef>;

// ---- MAGIC ABILITIES ----

export const MAGIC_SPELLS: MagicSpellDef[] = [
  {
    id: 'shadow_bolt',
    name: 'Shadow Bolt',
    hindiName: 'छाया बाण',
    description: 'Fires piercing twin shadow lances that deal bonus damage to shadow-weak foes.',
    element: 'shadow',
    manaCost: 22,
    cooldownSec: 2.2,
    baseDamage: 48,
    color: '#A855F7',
    keyHint: 'R',
  },
  {
    id: 'frost_nova',
    name: 'Frost Nova',
    hindiName: 'हिम विस्फोट',
    description: 'Unleashes an expanding crystal-frost shockwave that staggers and chills nearby foes.',
    element: 'frost',
    manaCost: 34,
    cooldownSec: 4.5,
    baseDamage: 62,
    color: '#38BDF8',
    keyHint: 'R',
  },
  {
    id: 'soul_drain',
    name: 'Solar Flame Burst',
    hindiName: 'सूर्य अग्नि प्रहार',
    description: 'Scorches enemies with purifying fire and siphons +18 HP on hit.',
    element: 'fire',
    manaCost: 38,
    cooldownSec: 5.5,
    baseDamage: 74,
    color: '#FB923C',
    keyHint: 'R',
  },
];

export const MAGIC_BY_ID: Record<MagicSpellId, MagicSpellDef> = Object.fromEntries(
  MAGIC_SPELLS.map((s) => [s.id, s]),
) as Record<MagicSpellId, MagicSpellDef>;

// ---- STORY ENDINGS (3 Main + 1 Secret Ending) ----

export const STORY_ENDINGS: StoryEndingDef[] = [
  {
    id: 'dawn_restorer',
    title: 'Dawn of the Restored Kingdom',
    hindiTitle: 'पुनर्जीवित साम्राज्य का सूर्योदय',
    subtitle: 'Ending I — Path of Light & Mercy',
    epilogue:
      'You shattered the Shadow King’s cursed crown and returned the five Lantern Relics to the land. Sunlight breaks over the Dark Forest and Abandoned Kingdom for the first time in a century, and the villagers rebuild beneath golden skies.',
    hindiEpilogue:
      'आपने शैडो किंग का शापित मुकुट तोड़ दिया और पाँचों अवशेषों से राज्य में फिर से सूर्योदय लौटा दिया।',
    accentColor: '#FBBF24',
    rewardTitle: 'Dawn Restorer',
  },
  {
    id: 'shadow_monarch',
    title: 'Ascension of the Shadow Monarch',
    hindiTitle: 'छाया सम्राट का आरोहण',
    subtitle: 'Ending II — Path of Absolute Power',
    epilogue:
      'Having claimed the fallen crown and harnessed the Void Throne, you absorb the Shadow King’s mantle. The realm kneels beneath an eternal crescent moon—safe from chaos, yet forever bound to your sovereign will.',
    hindiEpilogue:
      'आपने छाया सिंहासन की शक्ति अपना ली और पूरे राज्य के अजेय सम्राट बन गए।',
    accentColor: '#C084FC',
    rewardTitle: 'Shadow Monarch',
  },
  {
    id: 'balance_keeper',
    title: 'Keeper of the Twin Eclipse',
    hindiTitle: 'संतुलन के संरक्षक',
    subtitle: 'Ending III — Path of Twilight Harmony',
    epilogue:
      'Refusing both destruction and tyranny, you weave light and shadow into a living balance. Day and night cycle peacefully once more while ancient guardians watch beside mortals as equals.',
    hindiEpilogue:
      'प्रकाश और छाया के बीच संतुलन स्थापित कर आपने राज्य को नई शांति और जीवन दिया।',
    accentColor: '#38BDF8',
    rewardTitle: 'Eclipse Keeper',
  },
  {
    id: 'secret_true_kingdom',
    title: 'The Lost Shadow Kingdom Awakens',
    hindiTitle: 'खोए हुए शैडो किंगडम का पुनर्जागरण',
    subtitle: 'Secret Ending — True Sovereign of All Five Realms',
    epilogue:
      'Uniting all five Region Relics, clearing the ancient dungeons, earning the trust of the kingdom’s hidden allies, and vanquishing the Shadow King, you unveil the true origin of the Shadow Copy—healing the fractured soul of the Lost Kingdom forever.',
    hindiEpilogue:
      'सभी 5 अवशेष, छिपे रहस्यों और सभी साथियों के विश्वास के साथ आपने खोए हुए शैडो किंगडम का वास्तविक अभिशाप हमेशा के लिए मिटा दिया।',
    accentColor: '#F43F5E',
    isSecret: true,
    rewardTitle: 'True Kingdom Legend',
  },
];

export const ENDING_BY_ID: Record<EndingId, StoryEndingDef> = Object.fromEntries(
  STORY_ENDINGS.map((e) => [e.id, e]),
) as Record<EndingId, StoryEndingDef>;

// ---- DAY & NIGHT CYCLE COMPUTATION ----

export function getDayNightState(worldTimeSec: number): DayNightState {
  const wrapped = ((worldTimeSec % DAY_CYCLE_DURATION_SEC) + DAY_CYCLE_DURATION_SEC) % DAY_CYCLE_DURATION_SEC;
  const normalized = wrapped / DAY_CYCLE_DURATION_SEC; // 0.0 = 06:00 Sunrise
  const totalMinutes = Math.floor(((normalized * 24 + 6) % 24) * 60);
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;

  let phase: DayPhase = 'day';
  let skyTint = 'rgba(254, 243, 199, 0.06)';
  let ambientDarkness = 0.06;
  let label = 'Daytime';
  let hindiLabel = 'दिन';

  // 0.00 - 0.16 => Sunrise (06:00 - 09:50)
  // 0.16 - 0.54 => Daytime (09:50 - 18:55)
  // 0.54 - 0.70 => Sunset  (18:55 - 22:45)
  // 0.70 - 1.00 => Night   (22:45 - 06:00)
  if (normalized < 0.16) {
    phase = 'sunrise';
    const t = normalized / 0.16;
    ambientDarkness = 0.34 - t * 0.28;
    skyTint = 'rgba(251, 146, 60, 0.18)';
    label = 'Sunrise';
    hindiLabel = 'सूर्योदय';
  } else if (normalized < 0.54) {
    phase = 'day';
    ambientDarkness = 0.05;
    skyTint = 'rgba(254, 249, 195, 0.04)';
    label = 'Daytime';
    hindiLabel = 'दिन';
  } else if (normalized < 0.70) {
    phase = 'sunset';
    const t = (normalized - 0.54) / 0.16;
    ambientDarkness = 0.08 + t * 0.34;
    skyTint = 'rgba(244, 63, 94, 0.22)';
    label = 'Sunset';
    hindiLabel = 'सूर्यास्त';
  } else {
    phase = 'night';
    const t = (normalized - 0.70) / 0.30;
    const peak = Math.sin(t * Math.PI);
    ambientDarkness = 0.42 + peak * 0.18;
    skyTint = 'rgba(30, 27, 75, 0.42)';
    label = 'Night';
    hindiLabel = 'रात्रि';
  }

  const sunMoonAngle =
    phase === 'night'
      ? ((normalized - 0.70) / 0.30) * Math.PI
      : (normalized / 0.70) * Math.PI;

  return {
    worldTimeSec: wrapped,
    normalized,
    hour,
    minute,
    phase,
    isNight: phase === 'night',
    skyTint,
    ambientDarkness,
    sunMoonAngle,
    label,
    hindiLabel,
  };
}

// ---- DEFAULT STATE & SANITIZATION / MERGE ----

export function createDefaultOpenWorldSave(): OpenWorldSaveState {
  return {
    currentRegionId: 'dark_forest',
    currentZoneId: 'df_whispering_glade',
    lastShrineId: 'shrine_df_glade',
    worldTimeSec: 45, // Starts in crisp morning/daytime
    explorationXp: 0,
    unlockedRegions: ['dark_forest'],
    discoveredZones: ['df_whispering_glade'],
    discoveredShrines: ['shrine_df_glade'],
    discoveredHiddenLocations: [],
    openedChests: [],
    solvedPuzzles: [],
    clearedDungeons: [],
    defeatedRegionBosses: [],
    shadowKingDefeated: false,
    inventory: {
      health_potion: 3,
      energy_potion: 2,
      forest_herb: 2,
      shadow_essence: 1,
    },
    ownedArmors: ['wanderer_cloak'],
    equippedArmor: 'wanderer_cloak',
    armorLevels: { wanderer_cloak: 1 },
    unlockedMounts: [],
    activeMount: null,
    mountLevels: {},
    unlockedSpells: ['shadow_bolt', 'frost_nova', 'soul_drain'],
    equippedSpell: 'shadow_bolt',
    quests: {
      q_main_forest_awakening: {
        questId: 'q_main_forest_awakening',
        status: 'active',
        objectiveCounts: {},
        acceptedAt: new Date().toISOString(),
      },
    },
    trackedQuestId: 'q_main_forest_awakening',
    npcReputation: {},
    storyDecisions: {},
    unlockedEndings: [],
    collectiblesFound: [],
    worldEventsCompleted: 0,
    openWorldAchievements: [],
  };
}

const VALID_REGIONS = new Set<RegionId>([
  'dark_forest',
  'abandoned_kingdom',
  'underground_empire',
  'haunted_mountains',
  'shadow_realm',
]);
const VALID_ARMORS = new Set<ArmorId>(ARMORS.map((a) => a.id));
const VALID_MOUNTS = new Set<MountId>(MOUNTS.map((m) => m.id));
const VALID_SPELLS = new Set<MagicSpellId>(MAGIC_SPELLS.map((s) => s.id));
const VALID_ENDINGS = new Set<EndingId>(STORY_ENDINGS.map((e) => e.id));

export function sanitizeOpenWorldSave(raw?: Partial<OpenWorldSaveState> | null): OpenWorldSaveState {
  const def = createDefaultOpenWorldSave();
  if (!raw || typeof raw !== 'object') return def;

  const strArr = (v: unknown, fallback: string[] = []): string[] =>
    Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string'))) : fallback;

  const unlockedRegions: RegionId[] = Array.isArray(raw.unlockedRegions)
    ? Array.from(new Set(raw.unlockedRegions.filter((r): r is RegionId => VALID_REGIONS.has(r as RegionId))))
    : ['dark_forest'];
  if (!unlockedRegions.includes('dark_forest')) unlockedRegions.unshift('dark_forest');

  const currentRegionId: RegionId =
    raw.currentRegionId && VALID_REGIONS.has(raw.currentRegionId) ? raw.currentRegionId : 'dark_forest';

  const ownedArmors: ArmorId[] = Array.isArray(raw.ownedArmors)
    ? Array.from(new Set(raw.ownedArmors.filter((a): a is ArmorId => VALID_ARMORS.has(a as ArmorId))))
    : ['wanderer_cloak'];
  if (!ownedArmors.includes('wanderer_cloak')) ownedArmors.unshift('wanderer_cloak');

  const equippedArmor: ArmorId =
    raw.equippedArmor && ownedArmors.includes(raw.equippedArmor) ? raw.equippedArmor : 'wanderer_cloak';

  const armorLevels: Partial<Record<ArmorId, number>> = { wanderer_cloak: 1 };
  if (raw.armorLevels && typeof raw.armorLevels === 'object') {
    for (const [k, v] of Object.entries(raw.armorLevels)) {
      if (VALID_ARMORS.has(k as ArmorId)) {
        armorLevels[k as ArmorId] = Math.max(1, Math.min(5, Math.floor(Number(v) || 1)));
      }
    }
  }
  for (const a of ownedArmors) {
    if (!armorLevels[a]) armorLevels[a] = 1;
  }

  const unlockedMounts = Array.isArray(raw.unlockedMounts)
    ? Array.from(new Set(raw.unlockedMounts.filter((m): m is MountId => VALID_MOUNTS.has(m as MountId))))
    : [];

  const activeMount: MountId | null =
    raw.activeMount && unlockedMounts.includes(raw.activeMount) ? raw.activeMount : null;

  const mountLevels: Partial<Record<MountId, number>> = {};
  if (raw.mountLevels && typeof raw.mountLevels === 'object') {
    for (const [k, v] of Object.entries(raw.mountLevels)) {
      if (VALID_MOUNTS.has(k as MountId)) {
        mountLevels[k as MountId] = Math.max(1, Math.min(5, Math.floor(Number(v) || 1)));
      }
    }
  }
  for (const m of unlockedMounts) {
    if (!mountLevels[m]) mountLevels[m] = 1;
  }

  const unlockedSpells = Array.isArray(raw.unlockedSpells)
    ? Array.from(new Set(raw.unlockedSpells.filter((s): s is MagicSpellId => VALID_SPELLS.has(s as MagicSpellId))))
    : def.unlockedSpells;
  if (unlockedSpells.length === 0) unlockedSpells.push('shadow_bolt');

  const equippedSpell: MagicSpellId =
    raw.equippedSpell && unlockedSpells.includes(raw.equippedSpell) ? raw.equippedSpell : unlockedSpells[0];

  const inventory: Record<string, number> = {};
  if (raw.inventory && typeof raw.inventory === 'object') {
    for (const [k, v] of Object.entries(raw.inventory)) {
      const qty = Math.max(0, Math.floor(Number(v) || 0));
      if (qty > 0 && typeof k === 'string') inventory[k] = Math.min(999, qty);
    }
  } else {
    Object.assign(inventory, def.inventory);
  }

  const quests: Record<string, QuestRuntimeProgress> = {};
  if (raw.quests && typeof raw.quests === 'object') {
    for (const [qid, qval] of Object.entries(raw.quests)) {
      if (qval && typeof qval === 'object') {
        const q = qval as Partial<QuestRuntimeProgress>;
        const counts: Record<string, number> = {};
        if (q.objectiveCounts && typeof q.objectiveCounts === 'object') {
          for (const [ok, ov] of Object.entries(q.objectiveCounts)) {
            counts[ok] = Math.max(0, Math.floor(Number(ov) || 0));
          }
        }
        quests[qid] = {
          questId: qid,
          status:
            q.status === 'completed' || q.status === 'ready_to_turn_in' ? q.status : 'active',
          objectiveCounts: counts,
          acceptedAt: typeof q.acceptedAt === 'string' ? q.acceptedAt : new Date().toISOString(),
          completedAt: typeof q.completedAt === 'string' ? q.completedAt : undefined,
        };
      }
    }
  } else {
    Object.assign(quests, def.quests);
  }

  const npcReputation: Record<string, number> = {};
  if (raw.npcReputation && typeof raw.npcReputation === 'object') {
    for (const [nid, rep] of Object.entries(raw.npcReputation)) {
      npcReputation[nid] = Math.max(-50, Math.min(100, Math.round(Number(rep) || 0)));
    }
  }

  const storyDecisions: Partial<Record<StoryDecisionId, string>> = {};
  if (raw.storyDecisions && typeof raw.storyDecisions === 'object') {
    for (const [k, v] of Object.entries(raw.storyDecisions)) {
      if (typeof v === 'string') storyDecisions[k as StoryDecisionId] = v;
    }
  }

  const unlockedEndings = Array.isArray(raw.unlockedEndings)
    ? Array.from(new Set(raw.unlockedEndings.filter((e): e is EndingId => VALID_ENDINGS.has(e as EndingId))))
    : [];

  const discoveredZones = strArr(raw.discoveredZones, ['df_whispering_glade']);
  if (!discoveredZones.includes('df_whispering_glade')) discoveredZones.unshift('df_whispering_glade');

  const discoveredShrines = strArr(raw.discoveredShrines, ['shrine_df_glade']);
  if (!discoveredShrines.includes('shrine_df_glade')) discoveredShrines.unshift('shrine_df_glade');

  return {
    currentRegionId,
    currentZoneId: typeof raw.currentZoneId === 'string' && raw.currentZoneId ? raw.currentZoneId : 'df_whispering_glade',
    lastShrineId: typeof raw.lastShrineId === 'string' && raw.lastShrineId ? raw.lastShrineId : 'shrine_df_glade',
    worldTimeSec: Number.isFinite(Number(raw.worldTimeSec))
      ? ((Number(raw.worldTimeSec) % DAY_CYCLE_DURATION_SEC) + DAY_CYCLE_DURATION_SEC) % DAY_CYCLE_DURATION_SEC
      : def.worldTimeSec,
    explorationXp: Math.max(0, Math.floor(Number(raw.explorationXp) || 0)),
    unlockedRegions,
    discoveredZones,
    discoveredShrines,
    discoveredHiddenLocations: strArr(raw.discoveredHiddenLocations),
    openedChests: strArr(raw.openedChests),
    solvedPuzzles: strArr(raw.solvedPuzzles),
    clearedDungeons: strArr(raw.clearedDungeons),
    defeatedRegionBosses: strArr(raw.defeatedRegionBosses),
    shadowKingDefeated: Boolean(raw.shadowKingDefeated),
    inventory,
    ownedArmors,
    equippedArmor,
    armorLevels,
    unlockedMounts,
    activeMount,
    mountLevels,
    unlockedSpells,
    equippedSpell,
    quests,
    trackedQuestId: typeof raw.trackedQuestId === 'string' ? raw.trackedQuestId : null,
    npcReputation,
    storyDecisions,
    unlockedEndings,
    collectiblesFound: strArr(raw.collectiblesFound),
    worldEventsCompleted: Math.max(0, Math.floor(Number(raw.worldEventsCompleted) || 0)),
    openWorldAchievements: strArr(raw.openWorldAchievements),
  };
}

export function mergeOpenWorldSave(
  local: OpenWorldSaveState,
  cloud: OpenWorldSaveState,
): OpenWorldSaveState {
  const union = <T,>(a: T[], b: T[]): T[] => Array.from(new Set([...a, ...b]));
  const inventory: Record<string, number> = { ...cloud.inventory };
  for (const [k, v] of Object.entries(local.inventory)) {
    inventory[k] = Math.max(inventory[k] ?? 0, v);
  }
  const armorLevels: Partial<Record<ArmorId, number>> = { ...cloud.armorLevels };
  for (const [k, v] of Object.entries(local.armorLevels)) {
    const id = k as ArmorId;
    armorLevels[id] = Math.max(armorLevels[id] ?? 1, v ?? 1);
  }
  const mountLevels: Partial<Record<MountId, number>> = { ...cloud.mountLevels };
  for (const [k, v] of Object.entries(local.mountLevels)) {
    const id = k as MountId;
    mountLevels[id] = Math.max(mountLevels[id] ?? 1, v ?? 1);
  }
  const npcReputation: Record<string, number> = { ...cloud.npcReputation };
  for (const [k, v] of Object.entries(local.npcReputation)) {
    npcReputation[k] = Math.max(npcReputation[k] ?? 0, v);
  }
  const quests: Record<string, QuestRuntimeProgress> = { ...cloud.quests };
  for (const [qid, lq] of Object.entries(local.quests)) {
    const cq = quests[qid];
    if (!cq) {
      quests[qid] = lq;
    } else {
      const rank = (s: QuestRuntimeProgress['status']) => (s === 'completed' ? 3 : s === 'ready_to_turn_in' ? 2 : 1);
      const mergedCounts: Record<string, number> = { ...cq.objectiveCounts };
      for (const [ok, ov] of Object.entries(lq.objectiveCounts)) {
        mergedCounts[ok] = Math.max(mergedCounts[ok] ?? 0, ov);
      }
      quests[qid] = {
        ...(rank(lq.status) >= rank(cq.status) ? lq : cq),
        objectiveCounts: mergedCounts,
      };
    }
  }

  return sanitizeOpenWorldSave({
    ...local,
    explorationXp: Math.max(local.explorationXp, cloud.explorationXp),
    unlockedRegions: union(local.unlockedRegions, cloud.unlockedRegions),
    discoveredZones: union(local.discoveredZones, cloud.discoveredZones),
    discoveredShrines: union(local.discoveredShrines, cloud.discoveredShrines),
    discoveredHiddenLocations: union(local.discoveredHiddenLocations, cloud.discoveredHiddenLocations),
    openedChests: union(local.openedChests, cloud.openedChests),
    solvedPuzzles: union(local.solvedPuzzles, cloud.solvedPuzzles),
    clearedDungeons: union(local.clearedDungeons, cloud.clearedDungeons),
    defeatedRegionBosses: union(local.defeatedRegionBosses, cloud.defeatedRegionBosses),
    shadowKingDefeated: local.shadowKingDefeated || cloud.shadowKingDefeated,
    inventory,
    ownedArmors: union(local.ownedArmors, cloud.ownedArmors),
    armorLevels,
    unlockedMounts: union(local.unlockedMounts, cloud.unlockedMounts),
    mountLevels,
    unlockedSpells: union(local.unlockedSpells, cloud.unlockedSpells),
    quests,
    npcReputation,
    storyDecisions: { ...cloud.storyDecisions, ...local.storyDecisions },
    unlockedEndings: union(local.unlockedEndings, cloud.unlockedEndings),
    collectiblesFound: union(local.collectiblesFound, cloud.collectiblesFound),
    worldEventsCompleted: Math.max(local.worldEventsCompleted, cloud.worldEventsCompleted),
    openWorldAchievements: union(local.openWorldAchievements, cloud.openWorldAchievements),
  });
}

// ---- PURE INVENTORY, CRAFTING, ARMOR, MOUNT & COMBAT STAT HELPERS ----

export function getArmorStats(armorId: ArmorId, level = 1): {
  defense: number;
  bonusHp: number;
  bonusMana: number;
  bonusSpeedPct: number;
} {
  const def = ARMOR_BY_ID[armorId] ?? ARMORS[0];
  const lvl = Math.max(1, Math.min(def.maxUpgradeLevel, level));
  const extra = lvl - 1;
  return {
    defense: Math.min(68, def.defense + extra * 4),
    bonusHp: def.bonusHp + extra * 12,
    bonusMana: def.bonusMana + extra * 6,
    bonusSpeedPct: def.bonusSpeedPct + extra * 1,
  };
}

export function getMountStats(mountId: MountId, level = 1): {
  speedBonusPct: number;
  jumpBonusPct: number;
  dashCooldownMult: number;
} {
  const def = MOUNT_BY_ID[mountId] ?? MOUNTS[0];
  const lvl = Math.max(1, Math.min(def.maxLevel, level));
  const extra = lvl - 1;
  return {
    speedBonusPct: def.speedBonusPct + extra * 7,
    jumpBonusPct: def.jumpBonusPct + extra * 3,
    dashCooldownMult: Math.max(0.45, def.dashCooldownMult - extra * 0.04),
  };
}

export function addInventoryItems(
  ow: OpenWorldSaveState,
  items: Record<string, number>,
): OpenWorldSaveState {
  const nextInv = { ...ow.inventory };
  const collectibles = new Set(ow.collectiblesFound);
  for (const [id, qty] of Object.entries(items)) {
    if (qty <= 0) continue;
    nextInv[id] = Math.min(999, (nextInv[id] ?? 0) + Math.floor(qty));
    const def = ITEM_BY_ID[id];
    if (def?.category === 'collectibles') {
      collectibles.add(id);
    }
  }
  return {
    ...ow,
    inventory: nextInv,
    collectiblesFound: Array.from(collectibles),
  };
}

export function consumeInventoryItem(
  ow: OpenWorldSaveState,
  itemId: string,
  qty = 1,
): { nextOw: OpenWorldSaveState; consumed: boolean } {
  const have = ow.inventory[itemId] ?? 0;
  if (have < qty || qty <= 0) return { nextOw: ow, consumed: false };
  const nextInv = { ...ow.inventory };
  if (have - qty <= 0) {
    delete nextInv[itemId];
  } else {
    nextInv[itemId] = have - qty;
  }
  return { nextOw: { ...ow, inventory: nextInv }, consumed: true };
}

export function canCraftRecipe(save: SaveData, recipeId: string): { canCraft: boolean; reason?: string } {
  const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { canCraft: false, reason: 'Unknown recipe' };
  const ow = save.openWorld ?? createDefaultOpenWorldSave();

  if (recipe.outputCategory === 'armor' && ow.ownedArmors.includes(recipe.outputId as ArmorId)) {
    return { canCraft: false, reason: 'Armor already owned' };
  }
  if (recipe.outputCategory === 'weapon' && save.ownedWeapons.includes(recipe.outputId as WeaponId)) {
    return { canCraft: false, reason: 'Weapon already owned' };
  }
  if (save.totalCoins < recipe.requiredCoins) {
    return { canCraft: false, reason: `Need ${recipe.requiredCoins} coins` };
  }
  if (save.totalGems < recipe.requiredGems) {
    return { canCraft: false, reason: `Need ${recipe.requiredGems} gems` };
  }
  for (const [matId, needed] of Object.entries(recipe.requiredMaterials)) {
    const have = ow.inventory[matId] ?? 0;
    if (have < needed) {
      const matName = ITEM_BY_ID[matId]?.name ?? matId;
      return { canCraft: false, reason: `Need ${needed}× ${matName}` };
    }
  }
  return { canCraft: true };
}

export function craftRecipe(
  save: SaveData,
  recipeId: string,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const check = canCraftRecipe(save, recipeId);
  if (!check.canCraft) return { nextSave: save, success: false, reason: check.reason };
  const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId)!;
  let ow = save.openWorld ?? createDefaultOpenWorldSave();

  // Deduct materials
  for (const [matId, needed] of Object.entries(recipe.requiredMaterials)) {
    const res = consumeInventoryItem(ow, matId, needed);
    ow = res.nextOw;
  }

  let ownedWeapons = save.ownedWeapons;
  let equippedWeapon = save.equippedWeapon;
  let weaponLevels = save.weaponLevels;

  if (recipe.outputCategory === 'armor') {
    const armorId = recipe.outputId as ArmorId;
    ow = {
      ...ow,
      ownedArmors: Array.from(new Set([...ow.ownedArmors, armorId])),
      equippedArmor: armorId,
      armorLevels: { ...ow.armorLevels, [armorId]: ow.armorLevels[armorId] ?? 1 },
    };
  } else if (recipe.outputCategory === 'weapon') {
    const wId = recipe.outputId as WeaponId;
    ownedWeapons = Array.from(new Set([...save.ownedWeapons, wId]));
    equippedWeapon = wId;
    weaponLevels = { ...save.weaponLevels, [wId]: save.weaponLevels[wId] ?? 1 };
  } else {
    ow = addInventoryItems(ow, { [recipe.outputId]: recipe.outputQty });
  }

  return {
    nextSave: {
      ...save,
      totalCoins: save.totalCoins - recipe.requiredCoins,
      totalGems: save.totalGems - recipe.requiredGems,
      ownedWeapons,
      equippedWeapon,
      weaponLevels,
      openWorld: ow,
      lastSavedAt: new Date().toISOString(),
    },
    success: true,
  };
}

export function upgradeArmor(
  save: SaveData,
  armorId: ArmorId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  if (!ow.ownedArmors.includes(armorId)) {
    return { nextSave: save, success: false, reason: 'Armor not owned' };
  }
  const def = ARMOR_BY_ID[armorId];
  const current = ow.armorLevels[armorId] ?? 1;
  if (current >= def.maxUpgradeLevel) {
    return { nextSave: save, success: false, reason: 'Max armor level reached' };
  }
  const coinCost = 55 + current * 45;
  const essenceCost = current;
  if (save.totalCoins < coinCost) {
    return { nextSave: save, success: false, reason: `Need ${coinCost} coins` };
  }
  if ((ow.inventory.shadow_essence ?? 0) < essenceCost) {
    return { nextSave: save, success: false, reason: `Need ${essenceCost}× Shadow Essence` };
  }
  const { nextOw } = consumeInventoryItem(ow, 'shadow_essence', essenceCost);
  return {
    nextSave: {
      ...save,
      totalCoins: save.totalCoins - coinCost,
      openWorld: {
        ...nextOw,
        armorLevels: { ...nextOw.armorLevels, [armorId]: current + 1 },
      },
      lastSavedAt: new Date().toISOString(),
    },
    success: true,
  };
}

export function upgradeMount(
  save: SaveData,
  mountId: MountId,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  if (!ow.unlockedMounts.includes(mountId)) {
    return { nextSave: save, success: false, reason: 'Mount not unlocked' };
  }
  const def = MOUNT_BY_ID[mountId];
  const current = ow.mountLevels[mountId] ?? 1;
  if (current >= def.maxLevel) {
    return { nextSave: save, success: false, reason: 'Mount already max level' };
  }
  const coinCost = 70 + current * 55;
  if (save.totalCoins < coinCost) {
    return { nextSave: save, success: false, reason: `Need ${coinCost} coins` };
  }
  return {
    nextSave: {
      ...save,
      totalCoins: save.totalCoins - coinCost,
      openWorld: {
        ...ow,
        mountLevels: { ...ow.mountLevels, [mountId]: current + 1 },
      },
      lastSavedAt: new Date().toISOString(),
    },
    success: true,
  };
}

export function buyShopItem(
  save: SaveData,
  itemId: string,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const item = ITEM_BY_ID[itemId];
  if (!item || !item.buyCoins) return { nextSave: save, success: false, reason: 'Not for sale' };
  if (save.totalCoins < item.buyCoins) {
    return { nextSave: save, success: false, reason: `Need ${item.buyCoins} coins` };
  }
  const ow = addInventoryItems(save.openWorld ?? createDefaultOpenWorldSave(), { [itemId]: 1 });
  return {
    nextSave: {
      ...save,
      totalCoins: save.totalCoins - item.buyCoins,
      openWorld: ow,
      lastSavedAt: new Date().toISOString(),
    },
    success: true,
  };
}

export function sellShopItem(
  save: SaveData,
  itemId: string,
): { nextSave: SaveData; success: boolean; reason?: string } {
  const item = ITEM_BY_ID[itemId];
  if (!item || item.sellCoins <= 0) return { nextSave: save, success: false, reason: 'Cannot sell this item' };
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const { nextOw, consumed } = consumeInventoryItem(ow, itemId, 1);
  if (!consumed) return { nextSave: save, success: false, reason: 'None in inventory' };
  return {
    nextSave: {
      ...save,
      totalCoins: save.totalCoins + item.sellCoins,
      openWorld: nextOw,
      lastSavedAt: new Date().toISOString(),
    },
    success: true,
  };
}

// ---- QUEST ENGINE ----

export function acceptQuest(
  ow: OpenWorldSaveState,
  quest: QuestDef,
  isNight: boolean,
): { nextOw: OpenWorldSaveState; accepted: boolean; reason?: string } {
  if (ow.quests[quest.id]) {
    return { nextOw: ow, accepted: false, reason: 'Quest already accepted or completed' };
  }
  if (quest.nightOnly && !isNight) {
    return { nextOw: ow, accepted: false, reason: 'Available only during Night' };
  }
  if (quest.prerequisiteQuestId && ow.quests[quest.prerequisiteQuestId]?.status !== 'completed') {
    return { nextOw: ow, accepted: false, reason: 'Complete prerequisite quest first' };
  }
  const progress: QuestRuntimeProgress = {
    questId: quest.id,
    status: 'active',
    objectiveCounts: {},
    acceptedAt: new Date().toISOString(),
  };
  return {
    nextOw: {
      ...ow,
      quests: { ...ow.quests, [quest.id]: progress },
      trackedQuestId: ow.trackedQuestId ?? quest.id,
    },
    accepted: true,
  };
}

export function advanceQuestObjectives(
  ow: OpenWorldSaveState,
  allQuests: QuestDef[],
  kind: QuestObjectiveKind,
  targetId: string,
  delta = 1,
): { nextOw: OpenWorldSaveState; updatedQuestIds: string[]; readyQuestIds: string[] } {
  let changed = false;
  const nextQuests = { ...ow.quests };
  const updatedQuestIds: string[] = [];
  const readyQuestIds: string[] = [];

  for (const qDef of allQuests) {
    const rt = nextQuests[qDef.id];
    if (!rt || rt.status !== 'active') continue;
    let qChanged = false;
    const nextCounts = { ...rt.objectiveCounts };

    for (const obj of qDef.objectives) {
      if (obj.kind !== kind) continue;
      if (obj.targetId !== 'any' && obj.targetId !== targetId) continue;
      const prev = nextCounts[obj.id] ?? 0;
      if (prev < obj.requiredCount) {
        nextCounts[obj.id] = Math.min(obj.requiredCount, prev + delta);
        qChanged = true;
      }
    }

    if (qChanged) {
      changed = true;
      updatedQuestIds.push(qDef.id);
      const allMet = qDef.objectives.every((obj) => (nextCounts[obj.id] ?? 0) >= obj.requiredCount);
      nextQuests[qDef.id] = {
        ...rt,
        objectiveCounts: nextCounts,
        status: allMet ? 'ready_to_turn_in' : 'active',
      };
      if (allMet) readyQuestIds.push(qDef.id);
    }
  }

  if (!changed) return { nextOw: ow, updatedQuestIds: [], readyQuestIds: [] };
  return {
    nextOw: { ...ow, quests: nextQuests },
    updatedQuestIds,
    readyQuestIds,
  };
}

export function completeQuest(
  save: SaveData,
  quest: QuestDef,
): { nextSave: SaveData; completed: boolean; rewardSummary: string } {
  const ow = save.openWorld ?? createDefaultOpenWorldSave();
  const rt = ow.quests[quest.id];
  if (!rt || rt.status !== 'ready_to_turn_in') {
    return { nextSave: save, completed: false, rewardSummary: '' };
  }

  let nextOw: OpenWorldSaveState = {
    ...ow,
    explorationXp: ow.explorationXp + quest.rewards.xp,
    quests: {
      ...ow.quests,
      [quest.id]: {
        ...rt,
        status: 'completed',
        completedAt: new Date().toISOString(),
      },
    },
  };

  if (quest.rewards.items) {
    nextOw = addInventoryItems(nextOw, quest.rewards.items);
  }
  if (quest.rewards.reputationNpcId && quest.rewards.reputationDelta) {
    const prev = nextOw.npcReputation[quest.rewards.reputationNpcId] ?? 0;
    nextOw = {
      ...nextOw,
      npcReputation: {
        ...nextOw.npcReputation,
        [quest.rewards.reputationNpcId]: Math.max(-50, Math.min(100, prev + quest.rewards.reputationDelta)),
      },
    };
  }
  if (quest.rewards.unlockMountId && !nextOw.unlockedMounts.includes(quest.rewards.unlockMountId)) {
    nextOw = {
      ...nextOw,
      unlockedMounts: [...nextOw.unlockedMounts, quest.rewards.unlockMountId],
      mountLevels: { ...nextOw.mountLevels, [quest.rewards.unlockMountId]: 1 },
    };
  }
  if (quest.rewards.unlockRegionId && !nextOw.unlockedRegions.includes(quest.rewards.unlockRegionId)) {
    nextOw = {
      ...nextOw,
      unlockedRegions: [...nextOw.unlockedRegions, quest.rewards.unlockRegionId],
    };
  }
  if (quest.rewards.unlockArmorId && !nextOw.ownedArmors.includes(quest.rewards.unlockArmorId)) {
    nextOw = {
      ...nextOw,
      ownedArmors: [...nextOw.ownedArmors, quest.rewards.unlockArmorId],
      armorLevels: { ...nextOw.armorLevels, [quest.rewards.unlockArmorId]: 1 },
    };
  }

  // Pick next active quest to track
  if (nextOw.trackedQuestId === quest.id) {
    const nextActive = Object.values(nextOw.quests).find(
      (q) => q.status === 'active' || q.status === 'ready_to_turn_in',
    );
    nextOw = { ...nextOw, trackedQuestId: nextActive?.questId ?? null };
  }

  let ownedWeapons = save.ownedWeapons;
  let weaponLevels = save.weaponLevels;
  if (quest.rewards.unlockWeaponId && !ownedWeapons.includes(quest.rewards.unlockWeaponId)) {
    ownedWeapons = [...ownedWeapons, quest.rewards.unlockWeaponId];
    weaponLevels = { ...weaponLevels, [quest.rewards.unlockWeaponId]: 1 };
  }

  // Apply XP to player level
  let xp = save.xp + quest.rewards.xp;
  let playerLevel = save.playerLevel;
  let bonusCoins = 0;
  while (xp >= 100 + (playerLevel - 1) * 55) {
    xp -= 100 + (playerLevel - 1) * 55;
    playerLevel += 1;
    bonusCoins += 20;
  }

  const parts = [`+${quest.rewards.xp} XP`, `+${quest.rewards.coins} Coins`];
  if (quest.rewards.gems > 0) parts.push(`+${quest.rewards.gems} Gems`);
  if (quest.rewards.unlockMountId) parts.push(`Mount: ${MOUNT_BY_ID[quest.rewards.unlockMountId].name}`);
  if (quest.rewards.unlockRegionId) parts.push(`Region Unlocked!`);

  return {
    nextSave: {
      ...save,
      xp,
      playerLevel,
      totalCoins: save.totalCoins + quest.rewards.coins + bonusCoins,
      totalGems: save.totalGems + quest.rewards.gems,
      ownedWeapons,
      weaponLevels,
      openWorld: nextOw,
      lastSavedAt: new Date().toISOString(),
    },
    completed: true,
    rewardSummary: parts.join(' • '),
  };
}

export function applyDialogueChoice(
  save: SaveData,
  npcId: string,
  choice: DialogueChoiceDef,
  allQuests: QuestDef[],
  isNight: boolean,
): { nextSave: SaveData; message: string } {
  let nextSave = save;
  let ow = save.openWorld ?? createDefaultOpenWorldSave();
  const messages: string[] = [];

  if (choice.reputationDelta) {
    const prev = ow.npcReputation[npcId] ?? 0;
    ow = {
      ...ow,
      npcReputation: {
        ...ow.npcReputation,
        [npcId]: Math.max(-50, Math.min(100, prev + choice.reputationDelta)),
      },
    };
  }

  if (choice.storyDecision) {
    ow = {
      ...ow,
      storyDecisions: {
        ...ow.storyDecisions,
        [choice.storyDecision.decisionId]: choice.storyDecision.choiceValue,
      },
    };
    messages.push('Story Path Updated');
  }

  if (choice.grantItemId) {
    ow = addInventoryItems(ow, { [choice.grantItemId]: choice.grantItemQty ?? 1 });
  }

  nextSave = { ...nextSave, openWorld: ow };

  if (choice.acceptQuestId) {
    const q = allQuests.find((x) => x.id === choice.acceptQuestId);
    if (q) {
      const res = acceptQuest(ow, q, isNight);
      if (res.accepted) {
        ow = res.nextOw;
        nextSave = { ...nextSave, openWorld: ow };
        messages.push(`Accepted: ${q.title}`);
      } else if (res.reason) {
        messages.push(res.reason);
      }
    }
  }

  if (choice.completeQuestId) {
    const q = allQuests.find((x) => x.id === choice.completeQuestId);
    if (q) {
      const res = completeQuest(nextSave, q);
      if (res.completed) {
        nextSave = res.nextSave;
        messages.push(`Completed! ${res.rewardSummary}`);
      }
    }
  }

  return {
    nextSave: { ...nextSave, lastSavedAt: new Date().toISOString() },
    message: messages.join(' | ') || choice.response,
  };
}

// ---- FAST TRAVEL VALIDATION ----

export function canFastTravelTo(
  ow: OpenWorldSaveState,
  regionId: RegionId,
  shrineId: string,
): { allowed: boolean; reason?: string } {
  if (!ow.unlockedRegions.includes(regionId)) {
    return { allowed: false, reason: 'Region is still locked' };
  }
  if (!ow.discoveredShrines.includes(shrineId)) {
    return { allowed: false, reason: 'Discover this Fast Travel Shrine on foot first' };
  }
  return { allowed: true };
}

// ---- STORY ENDING EVALUATOR ----

export function evaluateStoryEnding(ow: OpenWorldSaveState): EndingId {
  const relics = [
    'relic_sylvan_heart',
    'relic_fallen_crown',
    'relic_abyss_compass',
    'relic_frost_bell',
    'relic_eclipse_seal',
  ];
  const relicsCount = relics.filter((r) => (ow.inventory[r] ?? 0) > 0 || ow.collectiblesFound.includes(r)).length;
  const totalRep = Object.values(ow.npcReputation).reduce((acc, v) => acc + Math.max(0, v), 0);

  // Secret True Ending: Defeated Shadow King + at least 4 relics (or all 5 bosses) + 4 dungeons cleared + high reputation/secrets
  if (
    ow.shadowKingDefeated &&
    (relicsCount >= 4 || ow.defeatedRegionBosses.length >= 5) &&
    ow.clearedDungeons.length >= 4 &&
    (totalRep >= 45 || ow.discoveredHiddenLocations.length >= 5)
  ) {
    return 'secret_true_kingdom';
  }

  const d1 = ow.storyDecisions.forest_spirit_pact;
  const d2 = ow.storyDecisions.kingdom_crown_fate;
  const d3 = ow.storyDecisions.shadow_throne_choice;

  let lightScore = 0;
  let shadowScore = 0;
  if (d1 === 'heal_grove') lightScore += 2;
  if (d1 === 'claim_essence') shadowScore += 2;
  if (d2 === 'restore_people') lightScore += 2;
  if (d2 === 'seize_crown') shadowScore += 2;
  if (d3 === 'shatter_throne') lightScore += 3;
  if (d3 === 'ascend_throne') shadowScore += 3;
  if (d3 === 'bind_eclipse') {
    lightScore += 1;
    shadowScore += 1;
  }

  if (shadowScore >= lightScore + 2) return 'shadow_monarch';
  if (lightScore >= shadowScore + 2) return 'dawn_restorer';
  return 'balance_keeper';
}

export function getReputationTier(rep: number): { label: string; color: string } {
  if (rep >= 60) return { label: 'Honored Champion', color: '#FDE047' };
  if (rep >= 25) return { label: 'Trusted Ally', color: '#34D399' };
  if (rep >= 5) return { label: 'Friendly', color: '#38BDF8' };
  if (rep <= -10) return { label: 'Distrusted', color: '#F43F5E' };
  return { label: 'Neutral', color: '#94A3B8' };
}
