import { TILE, TOTAL_LEVELS, WORLDS } from './constants';
import { SECRET_BOSS_LEVEL, STORY_MEMORIES } from './v3data';
import type {
  BossDef,
  BossKind,
  BreakableDef,
  CheckpointDef,
  CollectibleDef,
  DoorDef,
  EnemyDef,
  EnemyKind,
  EnvSwitchDef,
  HiddenWallDef,
  JumpPadDef,
  LevelDef,
  LeverDef,
  LightNodeDef,
  PlatformDef,
  PressurePlateDef,
  PushBlockDef,
  ShadowChallengeDef,
  ShadowZoneDef,
  SymbolPillarDef,
  TrapDef,
  WeatherKind,
  WorldId,
} from './types';

const LEVEL_HEIGHT = 768; // 16 tiles
const GROUND_Y = 624; // tile 13

const WORLD_LEVEL_TITLES: Record<WorldId, string[]> = {
  forest: [
    'Whispering Glade',
    'Mossy Cliffs',
    "Stalker's Hollow",
    'Canopy Crossing',
    'Heart of the Forest',
    'Bramble Descent',
    'Lantern Ridge',
    'Rootbound Shaft',
    'Misty Ravine',
    'Elder Gate',
  ],
  city: [
    'Broken Viaduct',
    'Sunken Plaza',
    'Rusted Belfry',
    'Ashen Rooftops',
    'Clockwork Spires',
    'Ivy Aqueduct',
    'Silent Market',
    'Watchman Pillars',
    'Collapse Alley',
    'Citadel Arch',
  ],
  underground: [
    'Echo Cavern',
    'Crystal Chasm',
    'Basalt Shaft',
    'Sunken Tunnels',
    'Obsidian Steps',
    'Dripping Vault',
    'Glimmer Bridge',
    'Abyssal Crossing',
    'Deep Kiln',
    'Core Passage',
  ],
  castle: [
    'Moonlit Cloister',
    'Crimson Gallery',
    'Iron Battlements',
    'Belfry Ascent',
    'Pendulum Hall',
    'Gargoyle Parapet',
    'Phantom Spire',
    'Crypt Stairwell',
    'Throne Antechamber',
    'Sovereign Gate',
  ],
  shadow: [
    'Eclipse Edge',
    'Fractured Monolith',
    'Void Causeway',
    'Mirror Gauntlet',
    'Dusk Citadel',
    'Chain Abyss',
    'Umbral Spire',
    'Twin Eclipse',
    'Threshold of Night',
    'The Final Seal',
  ],
};

const WORLD_BOSSES: Record<
  WorldId,
  {
    kind: BossKind;
    name: string;
    hindiName: string;
    title: string;
    hindiTitle: string;
    maxHp: number;
    accentColor: string;
  }
> = {
  forest: {
    kind: 'forest_warden',
    name: 'Thornbark Warden',
    hindiName: 'कंटक वन रक्षक',
    title: 'Rootbound Guardian of the Dark Forest',
    hindiTitle: 'अंधेरे जंगल का प्राचीन रक्षक',
    maxHp: 5,
    accentColor: '#34D399',
  },
  city: {
    kind: 'clockwork_reaper',
    name: 'Clockwork Reaper',
    hindiName: 'घड़ीसाज़ छाया दैत्य',
    title: 'Iron Executioner of the Fallen Spires',
    hindiTitle: 'खंडहर शहर का लौह शिकारी',
    maxHp: 6,
    accentColor: '#F59E0B',
  },
  underground: {
    kind: 'abyss_golem',
    name: 'Abyssal Golem',
    hindiName: 'पाताल पाषाण दानव',
    title: 'Colossus of the Sunken Crystal Deep',
    hindiTitle: 'अंधेरी सुरंग का महापाषाण दैत्य',
    maxHp: 7,
    accentColor: '#2DD4BF',
  },
  castle: {
    kind: 'vampire_sovereign',
    name: 'Crimson Sovereign',
    hindiName: 'रक्त महल सम्राट',
    title: 'Undying Lord of the Haunted Citadel',
    hindiTitle: 'डरावने महल का अमर सम्राट',
    maxHp: 8,
    accentColor: '#F43F5E',
  },
  shadow: {
    kind: 'eclipse_overlord',
    name: 'Eclipse Overlord',
    hindiName: 'ग्रहण महाछाया',
    title: 'Warden of the Eternal Shadow Trap',
    hindiTitle: 'अंतिम दुनिया का महास्वामी',
    maxHp: 10,
    accentColor: '#E879F9',
  },
};

const MEMORY_BY_LEVEL = new Map(STORY_MEMORIES.map((m) => [m.levelNumber, m]));

const TREASURE_ROOM_BY_LEVEL: Record<number, string> = {
  4: 'tr_forest',
  14: 'tr_city',
  24: 'tr_underground',
  34: 'tr_castle',
  44: 'tr_shadow',
};

const LEVEL_MECHANIC_NOTES: Record<number, { en: string; hi: string }> = {
  // World 1: THE AWAKENING (1-10)
  1: { en: 'Run, jump, static spikes & basic gaps', hi: 'दौड़, छलांग, कांटे और बुनियादी गड्ढे' },
  2: { en: 'Wall jumps, switches & timed spikes', hi: 'दीवार छलांग, स्विच और समयबद्ध कांटे' },
  3: { en: 'Cascade spike waves & aerial foes', hi: 'लहरदार कांटे और हवाई दुश्मन' },
  4: { en: 'Swinging pendulums & crumbling ledges', hi: 'झूलते पेंडुलम और टूटने वाले मंच' },
  5: { en: 'Rhythm spike gauntlet & sentinel trial', hi: 'लयबद्ध कांटे, अस्थायी चेकपॉइंट और प्रहरी परीक्षा' },
  6: { en: 'Moving platform combos & ceiling crushers', hi: 'चलते मंच और छत के क्रशर' },
  7: { en: 'Elevated lifts & stalker bridge ambushes', hi: 'ऊँची लिफ्ट और स्टॉकर पुल का घेराव' },
  8: { en: 'Dual wall shafts & temporary checkpoint', hi: 'दोहरी दीवारें और अस्थायी चेकपॉइंट' },
  9: { en: 'Multi-gap stamina & pendulum ascent', hi: 'लगातार छलांग और पेंडुलम चढ़ाई' },
  10: { en: 'World Boss: Thornbark Warden', hi: 'वर्ल्ड बॉस: कंटक वन रक्षक' },
  // World 2: THE DECEPTION (11-20)
  11: { en: 'Hidden proximity traps & viaduct leaps', hi: 'छिपे हुए जाल और ऊँचे पुल' },
  12: { en: 'Disappearing floors & crusher plazas', hi: 'गायब होने वाले फर्श और क्रशर चौक' },
  13: { en: 'Vanishing stones & belfry wall climbs', hi: 'मिटते पत्थर और मीनार की चढ़ाई' },
  14: { en: 'Fake safe zones & hidden treasure vault', hi: 'नकली सुरक्षित क्षेत्र और गुप्त खज़ाना' },
  15: { en: 'Illusion gauntlet: fake exit & vanishing floors', hi: 'मायाजाल परीक्षा: नकली द्वार और गायब फर्श' },
  16: { en: 'Aqueduct chasms & concealed snaps', hi: 'जलसेतु की खाइयाँ और छिपे झटके' },
  17: { en: 'Mirage exits & deceptive safe ledges', hi: 'भ्रामक निकास और धोखा देने वाले मंच' },
  18: { en: 'Watchman beams & temporary checkpoints', hi: 'प्रहरी किरणें और अस्थायी चेकपॉइंट' },
  19: { en: 'Collapsing alleys & triple-key deception', hi: 'ढहती गलियाँ और तिहरी चाबी का छलावा' },
  20: { en: 'World Boss: Clockwork Reaper', hi: 'वर्ल्ड बॉस: घड़ीसाज़ छाया दैत्य' },
  // World 3: THE HUNT (21-30)
  21: { en: 'Tracking crushers & reversing platforms', hi: 'पीछा करने वाले क्रशर और पलटते मंच' },
  22: { en: 'Moving shadow obstacles & crystal chasms', hi: 'चलती छाया बाधाएँ और क्रिस्टल खाई' },
  23: { en: 'Jump-reactive shifters & basalt chimneys', hi: 'छलांग से खिसकते मंच और चिमनी चढ़ाई' },
  24: { en: 'Proximity saws & sunken shadow tunnels', hi: 'समीप आने पर तेज़ आरा और गुप्त सुरंगें' },
  25: { en: 'Shadow hunt: reactive traps & moving shadows', hi: 'शिकार परीक्षा: प्रतिक्रियाशील जाल और चलती छाया' },
  26: { en: 'Sweeping lasers & twin crusher corridors', hi: 'लेज़र किरणें और दोहरे क्रशर गलियारे' },
  27: { en: 'Reversing bridges & timed shadow curtains', hi: 'पलटते पुल और समयबद्ध छाया पर्दे' },
  28: { en: 'Abyssal pendulums & synchronized lasers', hi: 'गहरे पेंडुलम और समन्वित लेज़र' },
  29: { en: 'Deep kiln multi-trap gauntlet', hi: 'भट्ठी का बहु-स्तरीय जाल चक्रव्यूह' },
  30: { en: 'World Boss: Abyssal Golem', hi: 'वर्ल्ड बॉस: पाताल पाषाण दानव' },
  // World 4: THE NIGHTMARE (31-40)
  31: { en: 'High-speed cascades & cloister ambushes', hi: 'तेज़ कांटा लहरें और मठ का घेराव' },
  32: { en: 'Multi-stage crushers & temp checkpoints', hi: 'बहु-चरणीय क्रशर और अस्थायी चेकपॉइंट' },
  33: { en: 'Narrow battlements & phantom lasers', hi: 'सँकरी प्राचीर और प्रेत लेज़र' },
  34: { en: 'Belfry spire ascent & fake safe ledges', hi: 'मीनार चढ़ाई और नकली सुरक्षित मंच' },
  35: { en: 'Cataclysm trial: shifting gravity & traps', hi: 'महाप्रलय परीक्षा: बदलता वातावरण और जाल' },
  36: { en: 'Parapet shadow waves & tight timing', hi: 'मुंडेर छाया तरंगें और सटीक समय' },
  37: { en: 'Environment phase shifts & twin towers', hi: 'वातावरण परिवर्तन और दोहरी मीनारें' },
  38: { en: 'Crypt labyrinth & reversing lifts', hi: 'तहखाना चक्रव्यूह और पलटती लिफ्ट' },
  39: { en: 'Throne antechamber full-arsenal hazards', hi: 'सिंहासन कक्ष की सभी खतरनाक परीक्षाएँ' },
  40: { en: 'World Boss: Crimson Sovereign', hi: 'वर्ल्ड बॉस: रक्त महल सम्राट' },
  // World 5: THE FINAL SHADOW (41-50)
  41: { en: 'Eclipse lifts & master trap sequencing', hi: 'ग्रहण लिफ्ट और कठिन जाल क्रम' },
  42: { en: 'Fractured monolith & moving shadow walls', hi: 'टूटा एकाश्म और चलती छाया दीवारें' },
  43: { en: 'Shifting void causeway & vanishing steps', hi: 'बदलता शून्य मार्ग और मिटती सीढ़ियाँ' },
  44: { en: 'Mirror gauntlet & hidden memory chamber', hi: 'दर्पण परीक्षा और गुप्त स्मृति कक्ष' },
  45: { en: 'Eclipse crucible: all-mechanic gauntlet', hi: 'ग्रहण अग्निपरीक्षा: सभी तंत्रों का संगम' },
  46: { en: 'Chain abyss pendulums & reactive saws', hi: 'श्रृंखला खाई के पेंडुलम और तेज़ आरे' },
  47: { en: 'Umbral spire & elite shadow guardians', hi: 'छाया शिखर और कुलीन रक्षक' },
  48: { en: 'Twin eclipse boss-style trap arena', hi: 'दोहरा ग्रहण: बॉस-शैली जाल अखाड़ा' },
  49: { en: 'Threshold of night ultimate precision run', hi: 'रात्रि की दहलीज: सर्वोच्च सटीकता दौड़' },
  50: { en: 'Final Boss: Eclipse Overlord', hi: 'अंतिम बॉस: ग्रहण महाछाया' },
};

export function getLevelRole(levelNumber: number): 'standard' | 'special_challenge' | 'milestone_boss' {
  if (levelNumber === SECRET_BOSS_LEVEL || levelNumber % 10 === 0) return 'milestone_boss';
  if (levelNumber % 5 === 0) return 'special_challenge';
  return 'standard';
}

function getWorldForLevel(levelNumber: number) {
  if (levelNumber === SECRET_BOSS_LEVEL) return WORLDS[4];
  const idx = Math.min(WORLDS.length - 1, Math.floor((levelNumber - 1) / 10));
  return WORLDS[idx];
}

function getWeatherForLevel(worldId: WorldId, stageInWorld: number): WeatherKind {
  if (worldId === 'forest') {
    if (stageInWorld === 2 || stageInWorld === 8) return 'wind';
    if (stageInWorld === 3) return 'light_rain';
    if (stageInWorld === 7) return 'rain';
    if (stageInWorld === 6 || stageInWorld === 9) return 'fog';
    if (stageInWorld === 10) return 'thunderstorm';
    return 'clear';
  }
  if (worldId === 'city') {
    if (stageInWorld === 5 || stageInWorld === 10) return 'thunderstorm';
    if (stageInWorld === 9) return 'heavy_rain';
    if (stageInWorld % 3 === 0) return 'wind';
    if (stageInWorld % 2 === 0) return 'light_rain';
    return 'fog';
  }
  if (worldId === 'underground') {
    return stageInWorld % 3 === 0 ? 'ash' : 'fog';
  }
  if (worldId === 'castle') {
    if (stageInWorld === 1 || stageInWorld === 4 || stageInWorld === 7) return 'snow';
    if (stageInWorld === 3 || stageInWorld === 8) return 'heavy_rain';
    if (stageInWorld === 5 || stageInWorld === 9 || stageInWorld === 10) return 'thunderstorm';
    return 'wind';
  }
  if (stageInWorld === 3 || stageInWorld === 7) return 'wind';
  return stageInWorld % 2 === 0 ? 'thunderstorm' : 'ash';
}

// ============================================================================
// HANDCRAFTED FLAGSHIP LEVELS 1 - 5 (DARK FOREST) — UPGRADED FOR V3.0
// ============================================================================

function buildLevel1(): LevelDef {
  return {
    number: 1,
    worldId: 'forest',
    worldIndex: 0,
    stageInWorld: 1,
    title: WORLD_LEVEL_TITLES.forest[0],
    archetype: 'glade_intro',
    weather: 'clear',
    parTimeSec: 32,
    hindiHint: 'दौड़ें, कूदें, तलवार [F] चलाएँ, चाबी लें और Shadow Copy से बचें',
    width: 2304,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: 3.3,
    platforms: [
      { id: 'p1', x: 0, y: GROUND_Y, w: 432, h: 160, kind: 'solid' },
      { id: 'p2', x: 544, y: 576, w: 336, h: 208, kind: 'solid' },
      { id: 'p3', x: 960, y: GROUND_Y, w: 480, h: 160, kind: 'solid' },
      { id: 'p4', x: 1056, y: 492, w: 220, h: 32, kind: 'solid' },
      { id: 'p5', x: 1008, y: 528, w: 48, h: 96, kind: 'solid' },
      { id: 'p6', x: 1520, y: 576, w: 420, h: 208, kind: 'solid' },
      { id: 'p7', x: 1968, y: 528, w: 336, h: 256, kind: 'solid' },
    ],
    hiddenWalls: [{ id: 'hw1', x: 960, y: 528, w: 48, h: 96 }],
    jumpPads: [{ id: 'jp1', x: 1308, y: GROUND_Y - 14, w: 48, power: -820 }],
    breakables: [
      { id: 'br1', kind: 'crate', x: 312, y: GROUND_Y - 38, w: 38, h: 38, hp: 18, loot: 'coins' },
      { id: 'br2', kind: 'crystal', x: 1188, y: 492 - 42, w: 34, h: 42, hp: 20, loot: 'energy' },
      { id: 'br3', kind: 'urn', x: 1580, y: 576 - 36, w: 32, h: 36, hp: 16, loot: 'heart' },
    ],
    switches: [
      { id: 'sw1', x: 824, y: 576 - 24, opensSecret: true },
    ],
    traps: [{ id: 't1', kind: 'spikes', x: 688, y: 556, w: 64, h: 20 }],
    enemies: [
      { id: 'e1', kind: 'hunter', x: 1220, y: GROUND_Y - 38, patrolMinX: 1080, patrolMaxX: 1390, speed: 102, maxHp: 38 },
      { id: 'e2', kind: 'prowler', x: 1740, y: 576 - 36, patrolMinX: 1620, patrolMaxX: 1880, speed: 92, maxHp: 34 },
    ],
    keys: [{ id: 'k1', x: 1164, y: 446 }],
    coins: [
      { id: 'c1', x: 472, y: 536 },
      { id: 'c2', x: 506, y: 524 },
      { id: 'c3', x: 720, y: 500 },
      { id: 'c4', x: 984, y: 584, secret: true },
      { id: 'c5', x: 1120, y: 452 },
      { id: 'c6', x: 1210, y: 452 },
      { id: 'c7', x: 1476, y: 524 },
      { id: 'c8', x: 1750, y: 516 },
    ],
    gems: [
      { id: 'g1', x: 984, y: 554, secret: true },
      { id: 'g2', x: 1332, y: 448 },
    ],
    checkpoints: [{ id: 'cp1', x: 1368, y: GROUND_Y }],
    exitGate: { x: 2136, y: 528 - 96, w: 68, h: 96 },
  };
}

function buildLevel2(): LevelDef {
  return {
    number: 2,
    worldId: 'forest',
    worldIndex: 0,
    stageInWorld: 2,
    title: WORLD_LEVEL_TITLES.forest[1],
    archetype: 'wall_cliff_ascent',
    weather: 'clear',
    parTimeSec: 36,
    hindiHint: 'दीवारों पर चढ़ें, भारी वार [G] से दुश्मनों को तोड़ें',
    width: 2544,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: 3.05,
    platforms: [
      { id: 'p1', x: 0, y: GROUND_Y, w: 384, h: 160, kind: 'solid' },
      { id: 'p2', x: 480, y: GROUND_Y, w: 432, h: 160, kind: 'solid' },
      { id: 'p3', x: 576, y: 240, w: 48, h: 288, kind: 'solid' },
      { id: 'p4', x: 792, y: 312, w: 48, h: 312, kind: 'solid' },
      { id: 'p5', x: 792, y: 312, w: 576, h: 40, kind: 'solid' },
      { id: 'p6', x: 480, y: 528, w: 96, h: 24, kind: 'solid' },
      { id: 'p7', x: 1440, y: 456, w: 384, h: 328, kind: 'solid' },
      { id: 'p8', x: 1920, y: 528, w: 288, h: 256, kind: 'solid' },
      { id: 'p9', x: 2064, y: 288, w: 48, h: 156, kind: 'solid' },
      { id: 'p10', x: 1872, y: 348, w: 144, h: 28, kind: 'solid' },
      { id: 'p11', x: 2256, y: 480, w: 288, h: 304, kind: 'solid' },
      { id: 'pg1', x: 2256, y: 364, w: 28, h: 116, kind: 'gate_barrier', switchId: 'sw2' },
    ],
    hiddenWalls: [{ id: 'hw1', x: 576, y: 528, w: 48, h: 96 }],
    jumpPads: [{ id: 'jp1', x: 1968, y: 528 - 14, w: 48, power: -840 }],
    breakables: [
      { id: 'br1', kind: 'crate', x: 876, y: 312 - 38, w: 38, h: 38, hp: 20, loot: 'coins' },
      { id: 'br2', kind: 'crystal', x: 1580, y: 456 - 42, w: 34, h: 42, hp: 22, loot: 'energy' },
    ],
    switches: [
      { id: 'sw2', x: 2144, y: 528 - 24, targetPlatformId: 'pg1' },
    ],
    traps: [
      { id: 't1', kind: 'timed_spikes', x: 1008, y: 292, w: 80, h: 20, period: 3.0, cycleOffset: 0 },
      { id: 't2', kind: 'spikes', x: 1680, y: 436, w: 64, h: 20 },
    ],
    enemies: [
      { id: 'e1', kind: 'prowler', x: 1180, y: 312 - 36, patrolMinX: 1104, patrolMaxX: 1320, speed: 105, maxHp: 38 },
      { id: 'e2', kind: 'archer', x: 1756, y: 456 - 38, patrolMinX: 1580, patrolMaxX: 1790, speed: 84, maxHp: 34 },
    ],
    keys: [{ id: 'k1', x: 1936, y: 300 }],
    coins: [
      { id: 'c1', x: 660, y: 530 },
      { id: 'c2', x: 744, y: 450 },
      { id: 'c3', x: 660, y: 370 },
      { id: 'c4', x: 744, y: 290 },
      { id: 'c5', x: 516, y: 584, secret: true },
      { id: 'c6', x: 548, y: 584, secret: true },
      { id: 'c7', x: 1048, y: 244 },
      { id: 'c8', x: 1220, y: 260 },
      { id: 'c9', x: 2016, y: 472 },
    ],
    gems: [
      { id: 'g1', x: 532, y: 556, secret: true },
      { id: 'g2', x: 1296, y: 240 },
    ],
    checkpoints: [{ id: 'cp1', x: 1524, y: 456 }],
    exitGate: { x: 2376, y: 480 - 96, w: 68, h: 96 },
  };
}

function buildLevel3(): LevelDef {
  return {
    number: 3,
    worldId: 'forest',
    worldIndex: 0,
    stageInWorld: 3,
    title: WORLD_LEVEL_TITLES.forest[2],
    archetype: 'stalker_hollow',
    weather: 'rain',
    parTimeSec: 40,
    hindiHint: 'हवाई दुश्मनों पर एयर स्लैश और ग्राउंड स्लैम चलाएँ',
    width: 2784,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: 2.85,
    platforms: [
      { id: 'p1', x: 0, y: GROUND_Y, w: 384, h: 160, kind: 'solid' },
      { id: 'p2', x: 480, y: GROUND_Y, w: 672, h: 160, kind: 'solid' },
      { id: 'p3', x: 576, y: 480, w: 480, h: 32, kind: 'solid' },
      { id: 'p4', x: 432, y: 540, w: 110, h: 28, kind: 'solid' },
      { id: 'p5', x: 1248, y: 576, w: 384, h: 208, kind: 'solid' },
      { id: 'p6', x: 1728, y: 528, w: 528, h: 36, kind: 'solid' },
      { id: 'p7', x: 1872, y: 648, w: 288, h: 120, kind: 'solid' },
      { id: 'p8', x: 1728, y: 564, w: 48, h: 204, kind: 'solid' },
      { id: 'p9', x: 2352, y: 480, w: 432, h: 304, kind: 'solid' },
      { id: 'p10', x: 2256, y: 576, w: 96, h: 28, kind: 'solid' },
    ],
    hiddenWalls: [{ id: 'hw1', x: 2112, y: 564, w: 48, h: 84 }],
    jumpPads: [{ id: 'jp1', x: 1476, y: 576 - 14, w: 48, power: -830 }],
    breakables: [
      { id: 'br1', kind: 'crate', x: 524, y: GROUND_Y - 38, w: 38, h: 38, hp: 20, loot: 'coins' },
      { id: 'br2', kind: 'urn', x: 1390, y: 576 - 36, w: 32, h: 36, hp: 18, loot: 'heart' },
      { id: 'br3', kind: 'crystal', x: 2020, y: 648 - 42, w: 34, h: 42, hp: 24, loot: 'gem' },
    ],
    traps: [
      { id: 't1', kind: 'timed_spikes', x: 648, y: GROUND_Y - 20, w: 84, h: 20, period: 2.8, cycleOffset: 0 },
      { id: 't2', kind: 'timed_spikes', x: 888, y: GROUND_Y - 20, w: 84, h: 20, period: 2.8, cycleOffset: 1.4 },
      { id: 't3', kind: 'spikes', x: 1940, y: 508, w: 72, h: 20 },
    ],
    enemies: [
      { id: 'e1', kind: 'stalker', x: 820, y: 480 - 38, patrolMinX: 600, patrolMaxX: 1020, speed: 110, maxHp: 42 },
      { id: 'e2', kind: 'demon', x: 1960, y: 332, patrolMinX: 1760, patrolMaxX: 2200, speed: 120, maxHp: 44 },
      { id: 'e3', kind: 'hunter', x: 2480, y: 480 - 38, patrolMinX: 2380, patrolMaxX: 2560, speed: 118, maxHp: 42 },
    ],
    keys: [{ id: 'k1', x: 800, y: GROUND_Y - 52 }],
    coins: [
      { id: 'c1', x: 640, y: 428 },
      { id: 'c2', x: 760, y: 428 },
      { id: 'c3', x: 880, y: 428 },
      { id: 'c4', x: 1460, y: 520 },
      { id: 'c5', x: 1840, y: 472 },
      { id: 'c6', x: 2080, y: 472 },
      { id: 'c7', x: 1940, y: 606, secret: true },
      { id: 'c8', x: 2000, y: 606, secret: true },
      { id: 'c9', x: 2060, y: 606, secret: true },
    ],
    gems: [
      { id: 'g1', x: 1996, y: 584, secret: true },
      { id: 'g2', x: 1500, y: 420 },
    ],
    checkpoints: [{ id: 'cp1', x: 1344, y: 576 }],
    exitGate: { x: 2616, y: 480 - 96, w: 68, h: 96 },
  };
}

function buildLevel4(): LevelDef {
  return {
    number: 4,
    worldId: 'forest',
    worldIndex: 0,
    stageInWorld: 4,
    title: WORLD_LEVEL_TITLES.forest[3],
    archetype: 'canopy_pendulum',
    weather: 'fog',
    parTimeSec: 44,
    hindiHint: 'गुप्त दीवार के पीछे छिपी प्रथम स्मृति और खज़ाना कक्ष खोजें',
    width: 2976,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: 2.65,
    platforms: [
      { id: 'p1', x: 0, y: GROUND_Y, w: 384, h: 160, kind: 'solid' },
      { id: 'p2', x: 468, y: 600, w: 132, h: 28, kind: 'crumble' },
      { id: 'p3', x: 684, y: 564, w: 132, h: 28, kind: 'crumble' },
      { id: 'p4', x: 900, y: 528, w: 336, h: 256, kind: 'solid' },
      { id: 'p5', x: 948, y: 312, w: 48, h: 144, kind: 'solid' },
      { id: 'p6', x: 1128, y: 264, w: 48, h: 192, kind: 'solid' },
      { id: 'p7', x: 1080, y: 264, w: 144, h: 28, kind: 'solid' },
      { id: 'p8', x: 1344, y: 528, w: 360, h: 256, kind: 'solid' },
      { id: 'p9', x: 1800, y: 528, w: 576, h: 40, kind: 'solid' },
      { id: 'p10', x: 1584, y: 408, w: 120, h: 28, kind: 'solid' },
      { id: 'p11', x: 2448, y: 492, w: 132, h: 28, kind: 'crumble' },
      { id: 'p12', x: 2640, y: 456, w: 336, h: 328, kind: 'solid' },
      { id: 'p13', x: 2424, y: 360, w: 144, h: 28, kind: 'solid' },
    ],
    hiddenWalls: [{ id: 'hw1', x: 1584, y: 436, w: 48, h: 92, treasureRoomId: 'tr_forest' }],
    jumpPads: [{ id: 'jp1', x: 1368, y: 528 - 14, w: 48, power: -840 }],
    breakables: [
      { id: 'br1', kind: 'crate', x: 1648, y: 528 - 38, w: 38, h: 38, hp: 20, loot: 'gem' },
      { id: 'br2', kind: 'crystal', x: 1860, y: 528 - 42, w: 34, h: 42, hp: 24, loot: 'energy' },
    ],
    traps: [
      {
        id: 't1',
        kind: 'pendulum',
        x: 1968,
        y: 260,
        w: 36,
        h: 36,
        armLength: 205,
        swingAngle: 0.78,
        period: 2.6,
        cycleOffset: 0,
      },
      {
        id: 't2',
        kind: 'pendulum',
        x: 2208,
        y: 260,
        w: 36,
        h: 36,
        armLength: 205,
        swingAngle: 0.78,
        period: 2.6,
        cycleOffset: 1.3,
      },
      { id: 't3', kind: 'timed_spikes', x: 1020, y: 508, w: 72, h: 20, period: 2.8, cycleOffset: 0.5 },
    ],
    enemies: [
      { id: 'e1', kind: 'swooper', x: 750, y: 360, patrolMinX: 520, patrolMaxX: 900, speed: 125, maxHp: 38 },
      { id: 'e2', kind: 'guardian', x: 2100, y: 528 - 42, patrolMinX: 1860, patrolMaxX: 2320, speed: 78, maxHp: 64 },
    ],
    keys: [
      { id: 'k1', x: 1152, y: 218 },
      { id: 'k2', x: 2496, y: 312 },
    ],
    memoryOrb: { id: 'mem_orb_4', x: 1670, y: 472, secret: true, memoryId: 'mem_forest' },
    coins: [
      { id: 'c1', x: 534, y: 552 },
      { id: 'c2', x: 750, y: 516 },
      { id: 'c3', x: 1056, y: 380 },
      { id: 'c4', x: 1656, y: 484, secret: true },
      { id: 'c5', x: 1684, y: 484, secret: true },
      { id: 'c6', x: 1968, y: 472 },
      { id: 'c7', x: 2208, y: 472 },
      { id: 'c8', x: 2514, y: 444 },
    ],
    gems: [
      { id: 'g1', x: 1670, y: 444, secret: true },
      { id: 'g2', x: 2088, y: 400 },
    ],
    checkpoints: [{ id: 'cp1', x: 1440, y: 528 }],
    exitGate: { x: 2808, y: 456 - 96, w: 68, h: 96 },
  };
}

function buildLevel5(): LevelDef {
  return {
    number: 5,
    worldId: 'forest',
    worldIndex: 0,
    stageInWorld: 5,
    title: WORLD_LEVEL_TITLES.forest[4],
    archetype: 'forest_heart_gauntlet',
    weather: 'rain',
    parTimeSec: 48,
    hindiHint: 'अदृश्य Assassin और Sentinel से बचकर 2 चाबियाँ खोजें',
    width: 3264,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: 2.45,
    platforms: [
      { id: 'p1', x: 0, y: GROUND_Y, w: 384, h: 160, kind: 'solid' },
      { id: 'p2', x: 480, y: 576, w: 480, h: 208, kind: 'solid' },
      { id: 'p3', x: 1056, y: 576, w: 288, h: 208, kind: 'solid' },
      { id: 'p4', x: 1056, y: 240, w: 48, h: 240, kind: 'solid' },
      { id: 'p5', x: 1272, y: 288, w: 48, h: 288, kind: 'solid' },
      { id: 'p6', x: 1272, y: 288, w: 288, h: 36, kind: 'solid' },
      { id: 'p7', x: 1632, y: 480, w: 360, h: 304, kind: 'solid' },
      { id: 'p8', x: 2076, y: 480, w: 132, h: 28, kind: 'crumble' },
      { id: 'p9', x: 2292, y: 456, w: 132, h: 28, kind: 'crumble' },
      { id: 'p10', x: 2496, y: 480, w: 432, h: 304, kind: 'solid' },
      { id: 'p11', x: 2640, y: 348, w: 192, h: 28, kind: 'solid' },
      { id: 'p12', x: 1776, y: 360, w: 168, h: 28, kind: 'solid' },
      { id: 'p13', x: 2976, y: 432, w: 288, h: 352, kind: 'solid' },
    ],
    hiddenWalls: [{ id: 'hw1', x: 1776, y: 388, w: 48, h: 92 }],
    jumpPads: [{ id: 'jp1', x: 2544, y: 480 - 14, w: 48, power: -840 }],
    breakables: [
      { id: 'br1', kind: 'crate', x: 540, y: 576 - 38, w: 38, h: 38, hp: 20, loot: 'coins' },
      { id: 'br2', kind: 'crystal', x: 1676, y: 480 - 42, w: 34, h: 42, hp: 24, loot: 'energy' },
      { id: 'br3', kind: 'urn', x: 2600, y: 480 - 36, w: 32, h: 36, hp: 18, loot: 'heart' },
    ],
    traps: [
      { id: 't1', kind: 'timed_spikes', x: 624, y: 556, w: 80, h: 20, period: 2.5, cycleOffset: 0 },
      {
        id: 't2',
        kind: 'pendulum',
        x: 1416,
        y: 96,
        w: 36,
        h: 36,
        armLength: 145,
        swingAngle: 0.72,
        period: 2.4,
        cycleOffset: 0.4,
      },
      { id: 't3', kind: 'timed_spikes', x: 2640, y: 460, w: 84, h: 20, period: 2.4, cycleOffset: 1.1 },
    ],
    enemies: [
      {
        id: 'e1',
        kind: 'crusher',
        x: 820,
        y: 350,
        patrolMinX: 820,
        patrolMaxX: 820,
        ceilingY: 350,
        floorY: 576 - 42,
        maxHp: 56,
      },
      { id: 'e2', kind: 'assassin', x: 1840, y: 480 - 38, patrolMinX: 1660, patrolMaxX: 1940, speed: 128, maxHp: 46 },
      { id: 'e3', kind: 'swooper', x: 2200, y: 290, patrolMinX: 2040, patrolMaxX: 2440, speed: 135, maxHp: 40 },
      { id: 'e4', kind: 'sentinel', x: 2832, y: 480 - 44, patrolMinX: 2832, patrolMaxX: 2832, speed: 0, maxHp: 50 },
    ],
    keys: [
      { id: 'k1', x: 1488, y: 240 },
      { id: 'k2', x: 2736, y: 300 },
    ],
    coins: [
      { id: 'c1', x: 664, y: 500 },
      { id: 'c2', x: 1140, y: 470 },
      { id: 'c3', x: 1212, y: 390 },
      { id: 'c4', x: 1140, y: 310 },
      { id: 'c5', x: 1854, y: 432, secret: true },
      { id: 'c6', x: 1894, y: 432, secret: true },
      { id: 'c7', x: 1934, y: 432, secret: true },
      { id: 'c8', x: 2142, y: 432 },
      { id: 'c9', x: 2358, y: 408 },
      { id: 'c10', x: 2736, y: 420 },
    ],
    gems: [
      { id: 'g1', x: 1894, y: 404, secret: true },
      { id: 'g2', x: 1416, y: 238 },
      { id: 'g3', x: 2568, y: 330 },
    ],
    checkpoints: [{ id: 'cp1', x: 1704, y: 480 }],
    exitGate: { x: 3108, y: 432 - 96, w: 68, h: 96 },
  };
}

// ============================================================================
// 5 BESPOKE WORLD BOSS ARENAS (LEVELS 10, 20, 30, 40, 50)
// ============================================================================

function buildBossLevel(levelNumber: number): LevelDef {
  const world = getWorldForLevel(levelNumber);
  const meta = WORLD_BOSSES[world.id];
  const arenaStartX = 640;
  const arenaWidth = 1080;
  const arenaFloorY = 600;
  const exitX = arenaStartX + arenaWidth + 140;

  const platforms: PlatformDef[] = [
    { id: 'bp1', x: 0, y: GROUND_Y, w: 560, h: 160, kind: 'solid' },
    { id: 'bp2', x: arenaStartX, y: arenaFloorY, w: arenaWidth, h: 184, kind: 'solid' },
    { id: 'bp3', x: arenaStartX - 36, y: 180, w: 36, h: 310, kind: 'solid' },
    { id: 'bp4', x: arenaStartX + arenaWidth + 60, y: 552, w: 360, h: 232, kind: 'solid' },
  ];

  if (world.id === 'forest') {
    platforms.push(
      { id: 'ba1', x: arenaStartX + 150, y: 480, w: 180, h: 28, kind: 'solid' },
      { id: 'ba2', x: arenaStartX + 450, y: 408, w: 180, h: 28, kind: 'solid' },
      { id: 'ba3', x: arenaStartX + 750, y: 480, w: 180, h: 28, kind: 'solid' },
    );
  } else if (world.id === 'city') {
    platforms.push(
      { id: 'ba1', x: arenaStartX + 160, y: 468, w: 150, h: 26, kind: 'moving', moveDx: 0, moveDy: 48, moveSpeed: 1.5 },
      { id: 'ba2', x: arenaStartX + 460, y: 456, w: 160, h: 28, kind: 'solid' },
      { id: 'ba3', x: arenaStartX + 770, y: 468, w: 150, h: 26, kind: 'moving', moveDx: 0, moveDy: -48, moveSpeed: 1.5 },
    );
  } else if (world.id === 'underground') {
    platforms.push(
      { id: 'ba1', x: arenaStartX + 140, y: 492, w: 140, h: 28, kind: 'crumble' },
      { id: 'ba2', x: arenaStartX + 370, y: 420, w: 340, h: 28, kind: 'solid' },
      { id: 'ba3', x: arenaStartX + 800, y: 492, w: 140, h: 28, kind: 'crumble' },
    );
  } else if (world.id === 'castle') {
    platforms.push(
      { id: 'ba1', x: arenaStartX + 120, y: 472, w: 170, h: 28, kind: 'solid' },
      { id: 'ba2', x: arenaStartX + 440, y: 384, w: 200, h: 28, kind: 'solid' },
      { id: 'ba3', x: arenaStartX + 790, y: 472, w: 170, h: 28, kind: 'solid' },
      { id: 'ba4', x: arenaStartX + 290, y: 312, w: 110, h: 24, kind: 'solid' },
      { id: 'ba5', x: arenaStartX + 680, y: 312, w: 110, h: 24, kind: 'solid' },
    );
  } else {
    platforms.push(
      { id: 'ba1', x: arenaStartX + 130, y: 480, w: 156, h: 26, kind: 'moving', moveDx: 40, moveDy: 0, moveSpeed: 1.4 },
      { id: 'ba2', x: arenaStartX + 462, y: 396, w: 156, h: 28, kind: 'solid' },
      { id: 'ba3', x: arenaStartX + 794, y: 480, w: 156, h: 26, kind: 'moving', moveDx: -40, moveDy: 0, moveSpeed: 1.4 },
    );
  }

  const traps: TrapDef[] =
    world.index >= 3
      ? [
          {
            id: 'bt1',
            kind: 'timed_spikes',
            x: arenaStartX + 480,
            y: arenaFloorY - 20,
            w: 120,
            h: 20,
            period: 3.4,
            cycleOffset: 1.0,
          },
        ]
      : [];

  const boss: BossDef = {
    id: `boss_${world.id}`,
    kind: meta.kind,
    name: meta.name,
    hindiName: meta.hindiName,
    title: meta.title,
    hindiTitle: meta.hindiTitle,
    maxHp: meta.maxHp,
    x: arenaStartX + arenaWidth - 220,
    y: arenaFloorY - 88,
    arenaMinX: arenaStartX + 36,
    arenaMaxX: arenaStartX + arenaWidth - 110,
    floorY: arenaFloorY,
    accentColor: meta.accentColor,
  };

  return {
    number: levelNumber,
    worldId: world.id,
    worldIndex: world.index,
    stageInWorld: 10,
    title: WORLD_LEVEL_TITLES[world.id][9],
    archetype: `boss_${world.id}`,
    weather: getWeatherForLevel(world.id, 10),
    parTimeSec: 58 + world.index * 8,
    hindiHint: `${meta.name} पर तलवार से वार करें, कूदें या चमकती Seal सक्रिय करें!`,
    width: exitX + 290,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: Math.max(2.6, 3.6 - world.index * 0.2),
    platforms,
    hiddenWalls: [{ id: 'hw1', x: 240, y: GROUND_Y - 92, w: 48, h: 92 }],
    jumpPads: [
      { id: 'bjp1', x: arenaStartX + 76, y: arenaFloorY - 14, w: 48, power: -860 },
      { id: 'bjp2', x: arenaStartX + arenaWidth - 124, y: arenaFloorY - 14, w: 48, power: -860 },
    ],
    breakables: [
      { id: 'bbr1', kind: 'crystal', x: arenaStartX + 210, y: arenaFloorY - 42, w: 34, h: 42, hp: 20, loot: 'energy' },
      { id: 'bbr2', kind: 'urn', x: arenaStartX + arenaWidth - 250, y: arenaFloorY - 36, w: 32, h: 36, hp: 18, loot: 'heart' },
    ],
    traps,
    enemies: [],
    boss,
    keys: [{ id: 'k1', x: 460, y: GROUND_Y - 56 }],
    coins: [
      { id: 'c1', x: 264, y: GROUND_Y - 40, secret: true },
      { id: 'c2', x: 312, y: GROUND_Y - 40, secret: true },
      { id: 'c3', x: arenaStartX + 240, y: 420 },
      { id: 'c4', x: arenaStartX + 540, y: 340 },
      { id: 'c5', x: arenaStartX + 840, y: 420 },
      { id: 'c6', x: exitX - 24, y: 496 },
    ],
    gems: [
      { id: 'g1', x: 288, y: GROUND_Y - 72, secret: true },
      { id: 'g2', x: arenaStartX + 540, y: 274 },
    ],
    checkpoints: [{ id: 'cp1', x: 496, y: GROUND_Y }],
    exitGate: { x: exitX + 60, y: 552 - 96, w: 68, h: 96 },
  };
}

// ============================================================================
// SECRET FINAL BOSS SANCTUM (LEVEL 51 — "THE ANCIENT ARCHITECT")
// ============================================================================

export function buildSecretFinalBossLevel(): LevelDef {
  const arenaStartX = 620;
  const arenaWidth = 1160;
  const arenaFloorY = 600;
  const exitX = arenaStartX + arenaWidth + 130;

  return {
    number: SECRET_BOSS_LEVEL,
    worldId: 'shadow',
    worldIndex: 4,
    stageInWorld: 11,
    title: 'Sanctum of the Ancient Architect',
    archetype: 'secret_final_boss',
    weather: 'thunderstorm',
    parTimeSec: 110,
    hindiHint: 'क्रिस्टल तोड़ें, रून स्विच दबाएँ और प्राचीन शिल्पी के क्रिटिकल क्षण में प्रहार करें!',
    width: exitX + 290,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay: 2.8,
    platforms: [
      { id: 'sbp1', x: 0, y: GROUND_Y, w: 540, h: 160, kind: 'solid' },
      { id: 'sbp2', x: arenaStartX, y: arenaFloorY, w: arenaWidth, h: 184, kind: 'solid' },
      { id: 'sbp3', x: arenaStartX - 36, y: 160, w: 36, h: 330, kind: 'solid' },
      { id: 'sba1', x: arenaStartX + 130, y: 468, w: 170, h: 26, kind: 'moving', moveDx: 0, moveDy: -42, moveSpeed: 1.4 },
      { id: 'sba2', x: arenaStartX + 480, y: 380, w: 200, h: 28, kind: 'solid' },
      { id: 'sba3', x: arenaStartX + 860, y: 468, w: 170, h: 26, kind: 'moving', moveDx: 0, moveDy: 42, moveSpeed: 1.4 },
      { id: 'sbp4', x: arenaStartX + arenaWidth + 56, y: 552, w: 340, h: 232, kind: 'solid' },
    ],
    hiddenWalls: [{ id: 'hw1', x: 240, y: GROUND_Y - 92, w: 48, h: 92 }],
    jumpPads: [
      { id: 'sbjp1', x: arenaStartX + 64, y: arenaFloorY - 14, w: 48, power: -880 },
      { id: 'sbjp2', x: arenaStartX + arenaWidth - 112, y: arenaFloorY - 14, w: 48, power: -880 },
    ],
    breakables: [
      { id: 'sbbr1', kind: 'crystal', x: arenaStartX + 220, y: arenaFloorY - 42, w: 34, h: 42, hp: 22, loot: 'energy' },
      { id: 'sbbr2', kind: 'crystal', x: arenaStartX + 564, y: 380 - 42, w: 34, h: 42, hp: 22, loot: 'energy' },
      { id: 'sbbr3', kind: 'urn', x: arenaStartX + arenaWidth - 240, y: arenaFloorY - 36, w: 32, h: 36, hp: 18, loot: 'heart' },
    ],
    switches: [
      { id: 'sbsw1', x: arenaStartX + 190, y: arenaFloorY - 24 },
      { id: 'sbsw2', x: arenaStartX + arenaWidth - 210, y: arenaFloorY - 24 },
    ],
    traps: [
      {
        id: 'sbt1',
        kind: 'sawblade',
        x: arenaStartX + 360,
        y: arenaFloorY - 28,
        w: 36,
        h: 36,
        moveDx: 120,
        moveDy: 0,
        period: 3.4,
      },
    ],
    enemies: [],
    boss: {
      id: 'boss_ancient_architect',
      kind: 'ancient_architect',
      name: 'The Ancient Architect',
      hindiName: 'प्राचीन शिल्पी',
      title: 'True Mastermind of the Eternal Shadow Trap',
      hindiTitle: 'अनंत शैडो ट्रैप का आदि निर्माता',
      maxHp: 12,
      x: arenaStartX + arenaWidth - 240,
      y: arenaFloorY - 96,
      arenaMinX: arenaStartX + 40,
      arenaMaxX: arenaStartX + arenaWidth - 120,
      floorY: arenaFloorY,
      accentColor: '#FDE047',
      isSecretBoss: true,
    },
    keys: [],
    coins: [
      { id: 'sbc1', x: 264, y: GROUND_Y - 40, secret: true },
      { id: 'sbc2', x: arenaStartX + 540, y: 324 },
      { id: 'sbc3', x: arenaStartX + 620, y: 324 },
    ],
    gems: [
      { id: 'sbg1', x: 288, y: GROUND_Y - 72, secret: true },
      { id: 'sbg2', x: arenaStartX + 580, y: 276 },
    ],
    checkpoints: [{ id: 'cp1', x: 472, y: GROUND_Y }],
    exitGate: { x: exitX + 60, y: 552 - 96, w: 68, h: 96 },
  };
}

// ============================================================================
// SURVIVAL MODE ARENA BUILDER
// ============================================================================

export function buildSurvivalArenaLevel(worldId: WorldId = 'shadow'): LevelDef {
  const world = WORLDS.find((w) => w.id === worldId) ?? WORLDS[4];
  const arenaW = 1440;
  const floorY = 612;

  return {
    number: 99,
    worldId: world.id,
    worldIndex: world.index,
    stageInWorld: 1,
    title: 'Endless Shadow Arena',
    archetype: 'survival_arena',
    weather: world.id === 'forest' ? 'rain' : world.id === 'castle' ? 'thunderstorm' : 'ash',
    parTimeSec: 120,
    hindiHint: 'लगातार आने वाली शैडो वेव्स को पराजित करें और शैडो योद्धा बनें!',
    width: arenaW,
    height: LEVEL_HEIGHT,
    spawnX: arenaW * 0.5 - 16,
    spawnY: floorY - 46,
    shadowDelay: 4.5,
    platforms: [
      { id: 'sp_floor', x: 0, y: floorY, w: arenaW, h: 180, kind: 'solid' },
      { id: 'sp_wall_l', x: 0, y: 120, w: 36, h: floorY - 120, kind: 'solid' },
      { id: 'sp_wall_r', x: arenaW - 36, y: 120, w: 36, h: floorY - 120, kind: 'solid' },
      { id: 'sp_l1', x: 160, y: 492, w: 220, h: 26, kind: 'solid' },
      { id: 'sp_r1', x: arenaW - 380, y: 492, w: 220, h: 26, kind: 'solid' },
      { id: 'sp_mid', x: arenaW * 0.5 - 160, y: 396, w: 320, h: 28, kind: 'solid' },
      { id: 'sp_hi_l', x: 240, y: 300, w: 150, h: 24, kind: 'solid' },
      { id: 'sp_hi_r', x: arenaW - 390, y: 300, w: 150, h: 24, kind: 'solid' },
    ],
    hiddenWalls: [],
    jumpPads: [
      { id: 'sjp1', x: 76, y: floorY - 14, w: 48, power: -860 },
      { id: 'sjp2', x: arenaW - 124, y: floorY - 14, w: 48, power: -860 },
    ],
    breakables: [
      { id: 'sbr1', kind: 'crystal', x: 240, y: 492 - 42, w: 34, h: 42, hp: 20, loot: 'energy' },
      { id: 'sbr2', kind: 'urn', x: arenaW * 0.5 - 16, y: 396 - 36, w: 32, h: 36, hp: 18, loot: 'heart' },
      { id: 'sbr3', kind: 'crystal', x: arenaW - 280, y: 492 - 42, w: 34, h: 42, hp: 20, loot: 'energy' },
    ],
    traps: [],
    enemies: [
      { id: 'sv_init_1', kind: 'hunter', x: 220, y: floorY - 38, patrolMinX: 60, patrolMaxX: arenaW - 96, speed: 112, maxHp: 42 },
      { id: 'sv_init_2', kind: 'archer', x: arenaW - 260, y: floorY - 38, patrolMinX: 60, patrolMaxX: arenaW - 96, speed: 92, maxHp: 38 },
      { id: 'sv_init_3', kind: 'demon', x: arenaW * 0.5, y: 240, patrolMinX: 120, patrolMaxX: arenaW - 120, speed: 126, maxHp: 44 },
    ],
    keys: [],
    coins: [
      { id: 'svc1', x: 270, y: 444 },
      { id: 'svc2', x: arenaW * 0.5, y: 348 },
      { id: 'svc3', x: arenaW - 270, y: 444 },
    ],
    gems: [
      { id: 'svg1', x: 315, y: 252 },
      { id: 'svg2', x: arenaW - 315, y: 252 },
    ],
    checkpoints: [],
    exitGate: { x: -400, y: -400, w: 1, h: 1 },
  };
}

// ============================================================================
// SHADOW CHALLENGE MODIFIER WRAPPER (NON-MUTATING CLONE)
// ============================================================================

export function applyShadowChallengeModifiers(
  baseLevel: LevelDef,
  challenge: ShadowChallengeDef,
): LevelDef {
  const cloned: LevelDef = {
    ...baseLevel,
    platforms: baseLevel.platforms.map((p) => ({ ...p })),
    hiddenWalls: baseLevel.hiddenWalls.map((h) => ({ ...h })),
    jumpPads: (baseLevel.jumpPads ?? []).map((j) => ({ ...j })),
    breakables: (baseLevel.breakables ?? []).map((b) => ({ ...b })),
    switches: (baseLevel.switches ?? []).map((s) => ({ ...s })),
    traps: baseLevel.traps.map((t) => ({ ...t })),
    enemies: baseLevel.enemies.map((e) => ({ ...e })),
    keys: baseLevel.keys.map((k) => ({ ...k })),
    coins: baseLevel.coins.map((c) => ({ ...c })),
    gems: (baseLevel.gems ?? []).map((g) => ({ ...g })),
    checkpoints: baseLevel.checkpoints.map((cp) => ({ ...cp })),
    shadowZones: (baseLevel.shadowZones ?? []).map((sz) => ({ ...sz })),
    doors: (baseLevel.doors ?? []).map((d) => ({ ...d })),
    levers: (baseLevel.levers ?? []).map((lv) => ({ ...lv })),
    pressurePlates: (baseLevel.pressurePlates ?? []).map((pp) => ({ ...pp })),
    pushBlocks: (baseLevel.pushBlocks ?? []).map((pb) => ({ ...pb })),
    lightNodes: (baseLevel.lightNodes ?? []).map((ln) => ({ ...ln })),
    symbolPillars: (baseLevel.symbolPillars ?? []).map((sp) => ({ ...sp })),
    exitGate: { ...baseLevel.exitGate },
  };

  if (challenge.restriction === 'swift_shadow') {
    cloned.shadowDelay = Math.max(1.25, cloned.shadowDelay - 0.8);
  }
  if (challenge.restriction === 'extra_traps') {
    // Add 2 moving sawblade traps on wide solid platforms away from spawn
    let added = 0;
    for (const plat of cloned.platforms) {
      if (added >= 2) break;
      if (plat.kind === 'solid' && plat.w >= 320 && plat.x > 460) {
        cloned.traps.push({
          id: `sc_saw_${added + 1}`,
          kind: 'sawblade',
          x: plat.x + plat.w * 0.5,
          y: plat.y - 26,
          w: 34,
          h: 34,
          moveDx: Math.min(96, plat.w * 0.25),
          moveDy: 0,
          period: 2.6,
        });
        added++;
      }
    }
  }
  if (challenge.restriction === 'melee_trial') {
    // Boost enemies slightly & add an aggressive Elite Shadow Warrior near midpoint
    const midPlat = cloned.platforms.find((p) => p.kind === 'solid' && p.w >= 300 && p.x > 600);
    if (midPlat) {
      cloned.enemies.push({
        id: 'sc_elite_1',
        kind: 'elite_warrior',
        x: midPlat.x + midPlat.w * 0.55,
        y: midPlat.y - 42,
        patrolMinX: midPlat.x + 36,
        patrolMaxX: midPlat.x + midPlat.w - 60,
        speed: 126,
        maxHp: 78,
      });
    }
  }

  return cloned;
}

// ============================================================================
// 40 DISTINCT ARCHITECTURAL LEVEL BLUEPRINTS (LEVELS 6-9, 11-19, 21-29, 31-39, 41-49)
// ============================================================================

type ChamberKind =
  | 'spike_deck'
  | 'wall_chimney'
  | 'crumble_chasm'
  | 'pendulum_hall'
  | 'sentinel_keep'
  | 'split_vault'
  | 'moving_lifts'
  | 'crusher_corridor'
  | 'stalker_bridge'
  | 'splitter_basin'
  | 'stair_ascent'
  | 'twin_towers';

interface StageRecipe {
  archetype: string;
  chambers: ChamberKind[];
  elevationBias: number;
  keyCount: number;
  shadowOffset: number;
}

const DISTINCT_RECIPES: Record<number, StageRecipe> = {
  // World 1: Dark Forest (6-9)
  6: { archetype: 'bramble_crusher', chambers: ['spike_deck', 'crusher_corridor', 'wall_chimney', 'split_vault'], elevationBias: 0, keyCount: 1, shadowOffset: 0 },
  7: { archetype: 'lantern_lifts', chambers: ['moving_lifts', 'stalker_bridge', 'crumble_chasm', 'pendulum_hall'], elevationBias: -24, keyCount: 2, shadowOffset: -0.05 },
  8: { archetype: 'root_towers', chambers: ['twin_towers', 'splitter_basin', 'wall_chimney', 'sentinel_keep'], elevationBias: -48, keyCount: 2, shadowOffset: -0.1 },
  9: { archetype: 'misty_ravine', chambers: ['crumble_chasm', 'pendulum_hall', 'crusher_corridor', 'stalker_bridge', 'stair_ascent'], elevationBias: 0, keyCount: 2, shadowOffset: -0.15 },

  // World 2: Abandoned City (11-19)
  11: { archetype: 'viaduct_arches', chambers: ['moving_lifts', 'pendulum_hall', 'split_vault', 'stalker_bridge'], elevationBias: -24, keyCount: 2, shadowOffset: 0 },
  12: { archetype: 'sunken_plaza', chambers: ['splitter_basin', 'crusher_corridor', 'stair_ascent', 'sentinel_keep'], elevationBias: 48, keyCount: 2, shadowOffset: 0 },
  13: { archetype: 'rusted_belfry', chambers: ['wall_chimney', 'twin_towers', 'crumble_chasm', 'pendulum_hall'], elevationBias: -48, keyCount: 2, shadowOffset: -0.05 },
  14: { archetype: 'ashen_rooftops', chambers: ['stair_ascent', 'moving_lifts', 'stalker_bridge', 'splitter_basin', 'spike_deck'], elevationBias: -48, keyCount: 2, shadowOffset: -0.05 },
  15: { archetype: 'clockwork_spires', chambers: ['pendulum_hall', 'moving_lifts', 'crusher_corridor', 'twin_towers', 'sentinel_keep'], elevationBias: 0, keyCount: 2, shadowOffset: -0.1 },
  16: { archetype: 'ivy_aqueduct', chambers: ['crumble_chasm', 'splitter_basin', 'moving_lifts', 'split_vault', 'stalker_bridge'], elevationBias: 24, keyCount: 2, shadowOffset: -0.1 },
  17: { archetype: 'silent_market', chambers: ['split_vault', 'crusher_corridor', 'stalker_bridge', 'sentinel_keep', 'crumble_chasm'], elevationBias: 0, keyCount: 2, shadowOffset: -0.12 },
  18: { archetype: 'watchman_pillars', chambers: ['twin_towers', 'sentinel_keep', 'pendulum_hall', 'wall_chimney', 'moving_lifts'], elevationBias: -48, keyCount: 2, shadowOffset: -0.15 },
  19: { archetype: 'collapse_alley', chambers: ['crumble_chasm', 'crusher_corridor', 'moving_lifts', 'splitter_basin', 'stalker_bridge'], elevationBias: 24, keyCount: 3, shadowOffset: -0.18 },

  // World 3: Underground (21-29)
  21: { archetype: 'echo_cavern', chambers: ['crusher_corridor', 'split_vault', 'splitter_basin', 'wall_chimney', 'spike_deck'], elevationBias: 48, keyCount: 2, shadowOffset: 0 },
  22: { archetype: 'crystal_chasm', chambers: ['moving_lifts', 'crumble_chasm', 'stalker_bridge', 'twin_towers', 'pendulum_hall'], elevationBias: 0, keyCount: 2, shadowOffset: 0 },
  23: { archetype: 'basalt_shaft', chambers: ['wall_chimney', 'crusher_corridor', 'stair_ascent', 'sentinel_keep', 'split_vault'], elevationBias: -48, keyCount: 2, shadowOffset: -0.05 },
  24: { archetype: 'sunken_tunnels', chambers: ['splitter_basin', 'stalker_bridge', 'crusher_corridor', 'crumble_chasm', 'moving_lifts'], elevationBias: 48, keyCount: 2, shadowOffset: -0.05 },
  25: { archetype: 'obsidian_steps', chambers: ['stair_ascent', 'twin_towers', 'pendulum_hall', 'sentinel_keep', 'splitter_basin'], elevationBias: -24, keyCount: 2, shadowOffset: -0.08 },
  26: { archetype: 'dripping_vault', chambers: ['split_vault', 'crusher_corridor', 'moving_lifts', 'stalker_bridge', 'crusher_corridor'], elevationBias: 24, keyCount: 2, shadowOffset: -0.1 },
  27: { archetype: 'glimmer_bridge', chambers: ['crumble_chasm', 'moving_lifts', 'sentinel_keep', 'splitter_basin', 'wall_chimney'], elevationBias: 0, keyCount: 3, shadowOffset: -0.12 },
  28: { archetype: 'abyssal_crossing', chambers: ['pendulum_hall', 'crumble_chasm', 'stalker_bridge', 'twin_towers', 'crusher_corridor'], elevationBias: 24, keyCount: 3, shadowOffset: -0.15 },
  29: { archetype: 'deep_kiln', chambers: ['splitter_basin', 'sentinel_keep', 'moving_lifts', 'pendulum_hall', 'stair_ascent', 'stalker_bridge'], elevationBias: 0, keyCount: 3, shadowOffset: -0.18 },

  // World 4: Haunted Castle (31-39)
  31: { archetype: 'moonlit_cloister', chambers: ['pendulum_hall', 'stalker_bridge', 'split_vault', 'wall_chimney', 'sentinel_keep'], elevationBias: 0, keyCount: 2, shadowOffset: 0 },
  32: { archetype: 'crimson_gallery', chambers: ['crusher_corridor', 'splitter_basin', 'pendulum_hall', 'moving_lifts', 'stalker_bridge'], elevationBias: 0, keyCount: 2, shadowOffset: -0.04 },
  33: { archetype: 'iron_battlements', chambers: ['stair_ascent', 'sentinel_keep', 'crumble_chasm', 'twin_towers', 'pendulum_hall'], elevationBias: -48, keyCount: 2, shadowOffset: -0.06 },
  34: { archetype: 'belfry_ascent', chambers: ['wall_chimney', 'twin_towers', 'moving_lifts', 'crusher_corridor', 'stalker_bridge'], elevationBias: -48, keyCount: 2, shadowOffset: -0.08 },
  35: { archetype: 'pendulum_cathedral', chambers: ['pendulum_hall', 'crumble_chasm', 'pendulum_hall', 'splitter_basin', 'sentinel_keep'], elevationBias: 0, keyCount: 3, shadowOffset: -0.1 },
  36: { archetype: 'gargoyle_parapet', chambers: ['stalker_bridge', 'moving_lifts', 'twin_towers', 'crumble_chasm', 'sentinel_keep', 'spike_deck'], elevationBias: -24, keyCount: 3, shadowOffset: -0.12 },
  37: { archetype: 'phantom_spire', chambers: ['twin_towers', 'stalker_bridge', 'crusher_corridor', 'moving_lifts', 'wall_chimney', 'splitter_basin'], elevationBias: -48, keyCount: 3, shadowOffset: -0.14 },
  38: { archetype: 'crypt_stairwell', chambers: ['splitter_basin', 'crusher_corridor', 'split_vault', 'pendulum_hall', 'stalker_bridge', 'sentinel_keep'], elevationBias: 48, keyCount: 3, shadowOffset: -0.16 },
  39: { archetype: 'throne_antechamber', chambers: ['sentinel_keep', 'pendulum_hall', 'crumble_chasm', 'crusher_corridor', 'twin_towers', 'stalker_bridge'], elevationBias: 0, keyCount: 3, shadowOffset: -0.18 },

  // World 5: Shadow World (41-49)
  41: { archetype: 'eclipse_edge', chambers: ['moving_lifts', 'stalker_bridge', 'crumble_chasm', 'sentinel_keep', 'pendulum_hall', 'splitter_basin'], elevationBias: 0, keyCount: 2, shadowOffset: -0.04 },
  42: { archetype: 'fractured_monolith', chambers: ['twin_towers', 'crusher_corridor', 'moving_lifts', 'stalker_bridge', 'crumble_chasm', 'sentinel_keep'], elevationBias: -48, keyCount: 2, shadowOffset: -0.06 },
  43: { archetype: 'void_causeway', chambers: ['crumble_chasm', 'splitter_basin', 'pendulum_hall', 'moving_lifts', 'crusher_corridor', 'stalker_bridge'], elevationBias: 24, keyCount: 3, shadowOffset: -0.08 },
  44: { archetype: 'mirror_gauntlet', chambers: ['split_vault', 'stalker_bridge', 'wall_chimney', 'sentinel_keep', 'crumble_chasm', 'pendulum_hall'], elevationBias: 0, keyCount: 3, shadowOffset: -0.1 },
  45: { archetype: 'dusk_citadel', chambers: ['stair_ascent', 'crusher_corridor', 'twin_towers', 'splitter_basin', 'pendulum_hall', 'sentinel_keep'], elevationBias: -24, keyCount: 3, shadowOffset: -0.12 },
  46: { archetype: 'chain_abyss', chambers: ['pendulum_hall', 'moving_lifts', 'crumble_chasm', 'stalker_bridge', 'crusher_corridor', 'twin_towers'], elevationBias: 24, keyCount: 3, shadowOffset: -0.14 },
  47: { archetype: 'umbral_spire', chambers: ['wall_chimney', 'sentinel_keep', 'splitter_basin', 'twin_towers', 'moving_lifts', 'stalker_bridge'], elevationBias: -48, keyCount: 3, shadowOffset: -0.16 },
  48: { archetype: 'twin_eclipse', chambers: ['stalker_bridge', 'crusher_corridor', 'pendulum_hall', 'crumble_chasm', 'splitter_basin', 'sentinel_keep'], elevationBias: 0, keyCount: 3, shadowOffset: -0.18 },
  49: { archetype: 'threshold_of_night', chambers: ['twin_towers', 'moving_lifts', 'crusher_corridor', 'pendulum_hall', 'stalker_bridge', 'sentinel_keep'], elevationBias: -24, keyCount: 3, shadowOffset: -0.2 },
};

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function pickGroundEnemyKind(levelNumber: number, rng: () => number): EnemyKind {
  const r = rng();
  if (levelNumber >= 31) {
    if (r < 0.22) return 'elite_warrior';
    if (r < 0.42) return 'assassin';
    if (r < 0.62) return 'guardian';
    if (r < 0.78) return 'archer';
    if (r < 0.9) return 'hunter';
    return 'stalker';
  }
  if (levelNumber >= 21) {
    if (r < 0.22) return 'assassin';
    if (r < 0.44) return 'guardian';
    if (r < 0.64) return 'archer';
    if (r < 0.82) return 'hunter';
    return 'stalker';
  }
  if (levelNumber >= 11) {
    if (r < 0.26) return 'guardian';
    if (r < 0.52) return 'archer';
    if (r < 0.78) return 'hunter';
    return 'prowler';
  }
  return r < 0.5 ? 'hunter' : r < 0.78 ? 'archer' : 'prowler';
}

function buildDistinctLevel(levelNumber: number): LevelDef {
  const world = getWorldForLevel(levelNumber);
  const stageInWorld = ((levelNumber - 1) % 10) + 1;
  const recipe = DISTINCT_RECIPES[levelNumber];
  const rng = seededRandom(levelNumber * 1299709 + world.index * 104729 + 73);

  const platforms: PlatformDef[] = [];
  const hiddenWalls: HiddenWallDef[] = [];
  const jumpPads: JumpPadDef[] = [];
  const breakables: BreakableDef[] = [];
  const switches: EnvSwitchDef[] = [];
  const traps: TrapDef[] = [];
  const enemies: EnemyDef[] = [];
  const keys: CollectibleDef[] = [];
  const coins: CollectibleDef[] = [];
  const gems: CollectibleDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  let memoryOrb: CollectibleDef | undefined;

  let pIdx = 1;
  let tIdx = 1;
  let eIdx = 1;
  let cIdx = 1;
  let kIdx = 1;
  let gIdx = 1;
  let jpIdx = 1;
  let brIdx = 1;
  let swIdx = 1;

  const difficulty = (levelNumber - 1) / (TOTAL_LEVELS - 1);
  const shadowDelay = Number(
    Math.max(1.8, 3.05 - difficulty * 1.05 + (recipe?.shadowOffset ?? 0)).toFixed(2),
  );
  const chambers: ChamberKind[] = recipe?.chambers ?? [
    'spike_deck',
    'wall_chimney',
    'crumble_chasm',
    'pendulum_hall',
  ];
  const targetKeys = recipe?.keyCount ?? 2;
  const enemySpeedBase = 104 + Math.round(difficulty * 72);
  const treasureRoomId = TREASURE_ROOM_BY_LEVEL[levelNumber];
  const memoryMeta = MEMORY_BY_LEVEL.get(levelNumber);

  platforms.push({
    id: `p${pIdx++}`,
    x: 0,
    y: GROUND_Y,
    w: 360,
    h: 160,
    kind: 'solid',
  });
  breakables.push({
    id: `br${brIdx++}`,
    kind: world.id === 'underground' ? 'crystal' : 'crate',
    x: 268,
    y: GROUND_Y - 38,
    w: 36,
    h: 38,
    hp: 20,
    loot: 'coins',
  });

  let curX = 360;
  let curY = GROUND_Y;
  let placedSecret = false;
  const checkpointAfterSegment = Math.floor(chambers.length / 2) - 1;

  const keySegments = new Set<number>();
  for (let i = 0; i < targetKeys; i++) {
    const segIdx = Math.min(chambers.length - 1, Math.floor(((i + 1) * chambers.length) / (targetKeys + 0.35)));
    keySegments.add(segIdx);
  }
  while (keySegments.size < targetKeys) {
    keySegments.add(Math.floor(rng() * chambers.length));
  }

  for (let s = 0; s < chambers.length; s++) {
    const segType = chambers[s];
    const hasKey = keySegments.has(s);
    const gap = 92 + Math.floor(rng() * 34);
    curX += gap;

    const rawDy = ((Math.floor(rng() * 3) - 1) * 48) + ((recipe?.elevationBias ?? 0) * (s % 2 === 0 ? 0.5 : 0));
    curY = Math.max(384, Math.min(GROUND_Y, Math.round((curY + rawDy) / 24) * 24));

    if (segType === 'wall_chimney') {
      const baseFloorY = Math.max(528, Math.min(GROUND_Y, curY + 48));
      const topY = Math.max(264, baseFloorY - 240);
      platforms.push({ id: `p${pIdx++}`, x: curX, y: baseFloorY, w: 312, h: LEVEL_HEIGHT - baseFloorY + 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 48, y: topY - 48, w: 48, h: baseFloorY - topY - 48, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 264, y: topY, w: 48, h: baseFloorY - topY, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 264, y: topY, w: 264, h: 36, kind: 'solid' });

      coins.push({ id: `c${cIdx++}`, x: curX + 136, y: baseFloorY - 64 });
      coins.push({ id: `c${cIdx++}`, x: curX + 220, y: baseFloorY - 140 });
      coins.push({ id: `c${cIdx++}`, x: curX + 136, y: baseFloorY - 210 });

      if (!placedSecret) {
        placedSecret = true;
        hiddenWalls.push({ id: 'hw1', x: curX + 48, y: baseFloorY - 96, w: 48, h: 96, treasureRoomId });
        coins.push({ id: `c${cIdx++}`, x: curX + 18, y: baseFloorY - 40, secret: true });
        coins.push({ id: `c${cIdx++}`, x: curX + 70, y: baseFloorY - 40, secret: true });
        gems.push({ id: `g${gIdx++}`, x: curX + 44, y: baseFloorY - 68, secret: true });
        if (memoryMeta && !memoryOrb) {
          memoryOrb = { id: `mem_${levelNumber}`, x: curX + 44, y: baseFloorY - 38, secret: true, memoryId: memoryMeta.id };
        }
      }
      if (jumpPads.length < 2) {
        jumpPads.push({ id: `jp${jpIdx++}`, x: curX + 168, y: baseFloorY - 14, w: 48, power: -860 });
      }
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 420, y: topY - 48 });
      enemies.push({
        id: `e${eIdx++}`,
        kind: pickGroundEnemyKind(levelNumber, rng),
        x: curX + 400,
        y: topY - 40,
        patrolMinX: curX + 324,
        patrolMaxX: curX + 492,
        speed: enemySpeedBase,
      });
      curX += 528;
      curY = topY;
    } else if (segType === 'twin_towers') {
      const floorY = Math.max(552, Math.min(GROUND_Y, curY + 48));
      platforms.push({ id: `p${pIdx++}`, x: curX, y: floorY, w: 576, h: LEVEL_HEIGHT - floorY + 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 96, y: floorY - 156, w: 48, h: 156, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 288, y: floorY - 216, w: 48, h: 216, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 288, y: floorY - 216, w: 240, h: 32, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 168, y: floorY - 108, w: 96, h: 26, kind: 'solid' });

      traps.push({ id: `t${tIdx++}`, kind: 'spikes', x: curX + 176, y: floorY - 20, w: 80, h: 20 });
      enemies.push({
        id: `e${eIdx++}`,
        kind: levelNumber >= 12 ? 'demon' : 'swooper',
        x: curX + 380,
        y: floorY - 310,
        patrolMinX: curX + 200,
        patrolMaxX: curX + 520,
        speed: enemySpeedBase + 12,
      });
      breakables.push({
        id: `br${brIdx++}`,
        kind: 'crystal',
        x: curX + 340,
        y: floorY - 216 - 42,
        w: 34,
        h: 42,
        hp: 22,
        loot: 'energy',
      });
      coins.push({ id: `c${cIdx++}`, x: curX + 216, y: floorY - 152 });
      coins.push({ id: `c${cIdx++}`, x: curX + 410, y: floorY - 262 });
      if (jumpPads.length < 2) {
        jumpPads.push({ id: `jp${jpIdx++}`, x: curX + 26, y: floorY - 14, w: 48, power: -850 });
      }
      if (gems.length < 3) {
        gems.push({ id: `g${gIdx++}`, x: curX + 360, y: floorY - 270 });
      }
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 468, y: floorY - 266 });
      curX += 576;
      curY = floorY - 144;
    } else if (segType === 'moving_lifts') {
      const startY = Math.max(432, Math.min(GROUND_Y, curY));
      platforms.push({
        id: `p${pIdx++}`,
        x: curX,
        y: startY,
        w: 136,
        h: 26,
        kind: 'moving',
        moveDx: 0,
        moveDy: -54,
        moveSpeed: 1.55 + difficulty * 0.4,
      });
      platforms.push({
        id: `p${pIdx++}`,
        x: curX + 216,
        y: startY - 36,
        w: 136,
        h: 26,
        kind: 'moving',
        moveDx: 48,
        moveDy: 0,
        moveSpeed: 1.45 + difficulty * 0.35,
      });
      platforms.push({
        id: `p${pIdx++}`,
        x: curX + 448,
        y: startY - 24,
        w: 216,
        h: LEVEL_HEIGHT - (startY - 24) + 40,
        kind: 'solid',
      });
      coins.push({ id: `c${cIdx++}`, x: curX + 68, y: startY - 72 });
      coins.push({ id: `c${cIdx++}`, x: curX + 284, y: startY - 96 });
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 540, y: startY - 76 });
      enemies.push({
        id: `e${eIdx++}`,
        kind: levelNumber >= 18 ? 'demon' : 'swooper',
        x: curX + 260,
        y: Math.max(160, startY - 190),
        patrolMinX: curX + 40,
        patrolMaxX: curX + 440,
        speed: enemySpeedBase + 10,
      });
      curX += 664;
      curY = startY - 24;
    } else if (segType === 'crusher_corridor') {
      const floorY = Math.max(504, Math.min(GROUND_Y, curY + 24));
      const w = 552;
      platforms.push({ id: `p${pIdx++}`, x: curX, y: floorY, w, h: LEVEL_HEIGHT - floorY + 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 48, y: floorY - 248, w: w - 96, h: 32, kind: 'solid' });

      const count = difficulty > 0.35 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const cx = curX + (count === 1 ? 260 : 156 + i * 216);
        enemies.push({
          id: `e${eIdx++}`,
          kind: 'crusher',
          x: cx,
          y: floorY - 216,
          patrolMinX: cx,
          patrolMaxX: cx,
          ceilingY: floorY - 216,
          floorY: floorY - 42,
        });
        coins.push({ id: `c${cIdx++}`, x: cx + 22, y: floorY - 46 });
      }
      if (hasKey) {
        keys.push({ id: `k${kIdx++}`, x: curX + w - 96, y: floorY - 56 });
      }
      curX += w;
      curY = floorY;
    } else if (segType === 'stalker_bridge') {
      const floorY = Math.max(456, Math.min(GROUND_Y, curY));
      const w = 552;
      platforms.push({ id: `p${pIdx++}`, x: curX, y: floorY, w, h: 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 168, y: floorY - 96, w: 216, h: 26, kind: 'solid' });
      enemies.push({
        id: `e${eIdx++}`,
        kind: levelNumber >= 24 ? 'assassin' : levelNumber >= 14 ? 'guardian' : 'stalker',
        x: curX + 340,
        y: floorY - 40,
        patrolMinX: curX + 48,
        patrolMaxX: curX + w - 48,
        speed: enemySpeedBase + 12,
      });
      traps.push({
        id: `t${tIdx++}`,
        kind: levelNumber >= 15 && s % 2 === 1 ? 'sawblade' : 'timed_spikes',
        x: curX + 236,
        y: floorY - (levelNumber >= 15 && s % 2 === 1 ? 26 : 20),
        w: levelNumber >= 15 && s % 2 === 1 ? 34 : 80,
        h: levelNumber >= 15 && s % 2 === 1 ? 34 : 20,
        moveDx: 72,
        period: Math.max(2.0, 2.7 - difficulty * 0.5),
        cycleOffset: 0.4,
      });
      coins.push({ id: `c${cIdx++}`, x: curX + 230, y: floorY - 140 });
      coins.push({ id: `c${cIdx++}`, x: curX + 320, y: floorY - 140 });
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 276, y: floorY - 148 });
      curX += w;
      curY = floorY;
    } else if (segType === 'splitter_basin') {
      const floorY = Math.max(528, Math.min(GROUND_Y, curY + 24));
      const w = 576;
      platforms.push({ id: `p${pIdx++}`, x: curX, y: floorY, w, h: LEVEL_HEIGHT - floorY + 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 96, y: floorY - 84, w: 132, h: 26, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 336, y: floorY - 84, w: 132, h: 26, kind: 'solid' });
      enemies.push({
        id: `e${eIdx++}`,
        kind: levelNumber >= 30 ? 'elite_warrior' : levelNumber >= 16 ? 'archer' : 'splitter',
        x: curX + 420,
        y: floorY - 40,
        patrolMinX: curX + 180,
        patrolMaxX: curX + w - 60,
        speed: enemySpeedBase - 4,
      });
      breakables.push({
        id: `br${brIdx++}`,
        kind: 'urn',
        x: curX + 148,
        y: floorY - 84 - 36,
        w: 32,
        h: 36,
        hp: 18,
        loot: 'heart',
      });
      coins.push({ id: `c${cIdx++}`, x: curX + 162, y: floorY - 128 });
      coins.push({ id: `c${cIdx++}`, x: curX + 402, y: floorY - 128 });
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 280, y: floorY - 56 });
      curX += w;
      curY = floorY;
    } else if (segType === 'stair_ascent') {
      const baseY = Math.max(528, Math.min(GROUND_Y, curY + 48));
      for (let step = 0; step < 3; step++) {
        const sy = baseY - step * 60;
        platforms.push({
          id: `p${pIdx++}`,
          x: curX + step * 184,
          y: sy,
          w: 148,
          h: LEVEL_HEIGHT - sy + 40,
          kind: 'solid',
        });
        coins.push({ id: `c${cIdx++}`, x: curX + step * 184 + 74, y: sy - 46 });
        if (step === 1) {
          traps.push({
            id: `t${tIdx++}`,
            kind: 'timed_spikes',
            x: curX + step * 184 + 36,
            y: sy - 20,
            w: 72,
            h: 20,
            period: 2.5,
            cycleOffset: 0.3,
          });
        }
      }
      if (hasKey) {
        keys.push({ id: `k${kIdx++}`, x: curX + 2 * 184 + 74, y: baseY - 120 - 52 });
      }
      curX += 530;
      curY = baseY - 120;
    } else if (segType === 'crumble_chasm') {
      const count = 2 + (difficulty > 0.45 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        platforms.push({ id: `p${pIdx++}`, x: curX, y: curY, w: 132, h: 28, kind: 'crumble' });
        coins.push({ id: `c${cIdx++}`, x: curX + 66, y: curY - 48 });
        if (hasKey && i === Math.floor(count / 2)) {
          keys.push({ id: `k${kIdx++}`, x: curX + 66, y: curY - 92 });
        }
        curX += 216;
        curY = Math.max(384, Math.min(GROUND_Y, curY + (i % 2 === 0 ? -24 : 24)));
      }
      enemies.push({
        id: `e${eIdx++}`,
        kind: levelNumber >= 20 ? 'demon' : 'swooper',
        x: curX - 200,
        y: Math.max(180, curY - 170),
        patrolMinX: curX - 380,
        patrolMaxX: curX - 40,
        speed: enemySpeedBase + 15,
      });
      platforms.push({ id: `p${pIdx++}`, x: curX, y: curY, w: 240, h: LEVEL_HEIGHT - curY + 40, kind: 'solid' });
      curX += 240;
    } else if (segType === 'pendulum_hall') {
      const w = 528;
      const hallY = Math.max(456, Math.min(GROUND_Y, curY));
      platforms.push({ id: `p${pIdx++}`, x: curX, y: hallY, w, h: LEVEL_HEIGHT - hallY + 40, kind: 'solid' });
      const pendCount = difficulty > 0.3 ? 2 : 1;
      for (let i = 0; i < pendCount; i++) {
        const px = curX + (pendCount === 1 ? w * 0.5 : 168 + i * 216);
        traps.push({
          id: `t${tIdx++}`,
          kind: 'pendulum',
          x: px,
          y: hallY - 252,
          w: 36,
          h: 36,
          armLength: 196,
          swingAngle: 0.72 + difficulty * 0.14,
          period: Math.max(1.9, 2.7 - difficulty * 0.6),
          cycleOffset: i * 1.15,
        });
        coins.push({ id: `c${cIdx++}`, x: px, y: hallY - 56 });
      }
      if (hasKey) {
        platforms.push({ id: `p${pIdx++}`, x: curX + 200, y: hallY - 96, w: 128, h: 26, kind: 'solid' });
        keys.push({ id: `k${kIdx++}`, x: curX + 264, y: hallY - 144 });
      }
      curX += w;
      curY = hallY;
    } else if (segType === 'sentinel_keep') {
      const w = 576;
      const deckY = Math.max(432, Math.min(GROUND_Y, curY));
      platforms.push({ id: `p${pIdx++}`, x: curX, y: deckY, w, h: LEVEL_HEIGHT - deckY + 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 168, y: deckY - 96, w: 192, h: 28, kind: 'solid' });
      enemies.push({
        id: `e${eIdx++}`,
        kind: levelNumber >= 25 ? 'archer' : 'sentinel',
        x: curX + w - 72,
        y: deckY - 44,
        patrolMinX: curX + w - 160,
        patrolMaxX: curX + w - 56,
        speed: levelNumber >= 25 ? 88 : 0,
      });
      traps.push({
        id: `t${tIdx++}`,
        kind: 'timed_spikes',
        x: curX + 240,
        y: deckY - 20,
        w: 80,
        h: 20,
        period: Math.max(2.0, 2.8 - difficulty * 0.6),
        cycleOffset: 0.4,
      });
      coins.push({ id: `c${cIdx++}`, x: curX + 220, y: deckY - 140 });
      coins.push({ id: `c${cIdx++}`, x: curX + 300, y: deckY - 140 });
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 264, y: deckY - 152 });
      curX += w;
      curY = deckY;
    } else if (segType === 'split_vault') {
      const w = 576;
      const floorY = Math.max(528, Math.min(GROUND_Y, curY + 24));
      platforms.push({ id: `p${pIdx++}`, x: curX, y: floorY, w, h: LEVEL_HEIGHT - floorY + 40, kind: 'solid' });
      platforms.push({ id: `p${pIdx++}`, x: curX + 96, y: floorY - 108, w: 384, h: 28, kind: 'solid' });
      enemies.push({
        id: `e${eIdx++}`,
        kind: pickGroundEnemyKind(levelNumber, rng),
        x: curX + 280,
        y: floorY - 108 - 40,
        patrolMinX: curX + 120,
        patrolMaxX: curX + 440,
        speed: enemySpeedBase + 10,
      });
      traps.push({
        id: `t${tIdx++}`,
        kind: 'timed_spikes',
        x: curX + 220,
        y: floorY - 20,
        w: 84,
        h: 20,
        period: Math.max(2.0, 2.7 - difficulty * 0.5),
        cycleOffset: 0,
      });
      if (!placedSecret) {
        placedSecret = true;
        platforms.push({ id: `p${pIdx++}`, x: curX + 432, y: floorY - 108, w: 96, h: 28, kind: 'solid' });
        hiddenWalls.push({ id: 'hw1', x: curX + 432, y: floorY - 80, w: 48, h: 80, treasureRoomId });
        coins.push({ id: `c${cIdx++}`, x: curX + 496, y: floorY - 40, secret: true });
        coins.push({ id: `c${cIdx++}`, x: curX + 528, y: floorY - 40, secret: true });
        gems.push({ id: `g${gIdx++}`, x: curX + 512, y: floorY - 68, secret: true });
        if (memoryMeta && !memoryOrb) {
          memoryOrb = { id: `mem_${levelNumber}`, x: curX + 512, y: floorY - 38, secret: true, memoryId: memoryMeta.id };
        }
      }
      if (jumpPads.length < 2) {
        jumpPads.push({ id: `jp${jpIdx++}`, x: curX + 36, y: floorY - 14, w: 48, power: -820 });
      }
      if (hasKey) keys.push({ id: `k${kIdx++}`, x: curX + 340, y: floorY - 48 });
      coins.push({ id: `c${cIdx++}`, x: curX + 210, y: floorY - 156 });
      coins.push({ id: `c${cIdx++}`, x: curX + 330, y: floorY - 156 });
      curX += w;
      curY = floorY;
    } else {
      const w = 480;
      platforms.push({ id: `p${pIdx++}`, x: curX, y: curY, w, h: LEVEL_HEIGHT - curY + 40, kind: 'solid' });
      traps.push({
        id: `t${tIdx++}`,
        kind: rng() > 0.45 ? 'timed_spikes' : 'spikes',
        x: curX + 144,
        y: curY - 20,
        w: 72,
        h: 20,
        period: Math.max(2.0, 2.8 - difficulty * 0.5),
        cycleOffset: 0.2,
      });
      enemies.push({
        id: `e${eIdx++}`,
        kind: pickGroundEnemyKind(levelNumber, rng),
        x: curX + 340,
        y: curY - 40,
        patrolMinX: curX + 240,
        patrolMaxX: curX + w - 40,
        speed: enemySpeedBase,
      });
      coins.push({ id: `c${cIdx++}`, x: curX + 180, y: curY - 80 });
      coins.push({ id: `c${cIdx++}`, x: curX + 320, y: curY - 52 });
      if (hasKey) {
        platforms.push({ id: `p${pIdx++}`, x: curX + 264, y: curY - 96, w: 120, h: 26, kind: 'solid' });
        keys.push({ id: `k${kIdx++}`, x: curX + 324, y: curY - 144 });
      }
      curX += w;
    }

    if (s === checkpointAfterSegment) {
      curX += 84;
      const cpY = Math.max(432, Math.min(GROUND_Y, curY));
      platforms.push({ id: `p${pIdx++}`, x: curX, y: cpY, w: 288, h: LEVEL_HEIGHT - cpY + 40, kind: 'solid' });
      checkpoints.push({ id: 'cp1', x: curX + 144, y: cpY });
      breakables.push({
        id: `br${brIdx++}`,
        kind: 'crystal',
        x: curX + 86,
        y: cpY - 42,
        w: 34,
        h: 42,
        hp: 20,
        loot: 'energy',
      });
      if (!placedSecret) {
        placedSecret = true;
        platforms.push({ id: `p${pIdx++}`, x: curX + 168, y: cpY - 108, w: 120, h: 26, kind: 'solid' });
        hiddenWalls.push({ id: 'hw1', x: curX + 192, y: cpY - 82, w: 48, h: 82, treasureRoomId });
        coins.push({ id: `c${cIdx++}`, x: curX + 252, y: cpY - 36, secret: true });
        coins.push({ id: `c${cIdx++}`, x: curX + 272, y: cpY - 36, secret: true });
        gems.push({ id: `g${gIdx++}`, x: curX + 262, y: cpY - 68, secret: true });
        if (memoryMeta && !memoryOrb) {
          memoryOrb = { id: `mem_${levelNumber}`, x: curX + 262, y: cpY - 38, secret: true, memoryId: memoryMeta.id };
        }
      }
      if (switches.length === 0) {
        switches.push({ id: `sw${swIdx++}`, x: curX + 22, y: cpY - 24, opensSecret: true });
      }
      if (jumpPads.length === 0) {
        jumpPads.push({ id: `jp${jpIdx++}`, x: curX + 52, y: cpY - 14, w: 48, power: -830 });
      }
      curX += 288;
      curY = cpY;
    }
  }

  // Final Exit Gate terrace
  curX += 96;
  const exitY = Math.max(432, Math.min(GROUND_Y, curY));
  const exitTerraceW = 336;
  platforms.push({ id: `p${pIdx++}`, x: curX, y: exitY, w: exitTerraceW, h: LEVEL_HEIGHT - exitY + 40, kind: 'solid' });

  if (keys.length === 0) {
    keys.push({ id: 'k1', x: curX + 72, y: exitY - 56 });
  }
  if (gems.length < 2) {
    gems.push({ id: `g${gIdx++}`, x: curX + 84, y: exitY - 118 });
  }
  if (memoryMeta && !memoryOrb) {
    memoryOrb = { id: `mem_${levelNumber}`, x: curX + 46, y: exitY - 52, secret: true, memoryId: memoryMeta.id };
  }

  return {
    number: levelNumber,
    worldId: world.id,
    worldIndex: world.index,
    stageInWorld,
    title: WORLD_LEVEL_TITLES[world.id][stageInWorld - 1] ?? `Stage ${levelNumber}`,
    archetype: recipe?.archetype ?? `stage_${levelNumber}`,
    weather: getWeatherForLevel(world.id, stageInWorld),
    parTimeSec: Math.round(36 + chambers.length * 7 + world.index * 3),
    width: curX + exitTerraceW,
    height: LEVEL_HEIGHT,
    spawnX: 96,
    spawnY: GROUND_Y - 46,
    shadowDelay,
    platforms,
    hiddenWalls,
    jumpPads,
    breakables,
    switches,
    traps,
    enemies,
    keys,
    coins,
    gems,
    memoryOrb,
    checkpoints,
    exitGate: { x: curX + exitTerraceW - 148, y: exitY - 96, w: 68, h: 96 },
  };
}

const LEVEL_CACHE = new Map<number, LevelDef>();

const OPTIONAL_MINIBOSSES: Record<number, { name: string; kind: EnemyKind; hp: number }> = {
  3: { name: 'Briar Fang', kind: 'guardian', hp: 115 },
  8: { name: 'Hollow Stalker', kind: 'elite_warrior', hp: 130 },
  13: { name: 'Iron Sentinel', kind: 'guardian', hp: 150 },
  18: { name: 'Gear Warden', kind: 'elite_warrior', hp: 165 },
  25: { name: 'Crystal Brute', kind: 'guardian', hp: 185 },
  33: { name: 'Crypt Knight', kind: 'elite_warrior', hp: 210 },
  41: { name: 'Void Executioner', kind: 'elite_warrior', hp: 235 },
  47: { name: 'Eclipse Herald', kind: 'elite_warrior', hp: 260 },
  48: { name: 'Twin Eclipse Warden', kind: 'elite_warrior', hp: 280 },
};

function enrichLevelWithV7Systems(lvl: LevelDef): LevelDef {
  const shadowZones: ShadowZoneDef[] = [...(lvl.shadowZones ?? [])];
  const doors: DoorDef[] = [...(lvl.doors ?? [])];
  const levers: LeverDef[] = [...(lvl.levers ?? [])];
  const pressurePlates: PressurePlateDef[] = [...(lvl.pressurePlates ?? [])];
  const pushBlocks: PushBlockDef[] = [...(lvl.pushBlocks ?? [])];
  const lightNodes: LightNodeDef[] = [...(lvl.lightNodes ?? [])];
  const symbolPillars: SymbolPillarDef[] = [...(lvl.symbolPillars ?? [])];
  const platforms = [...lvl.platforms];
  const breakables = [...(lvl.breakables ?? [])];
  const enemies = [...lvl.enemies];
  const coins = [...lvl.coins];
  const gems = [...(lvl.gems ?? [])];
  const jumpPads = [...(lvl.jumpPads ?? [])];

  // 1. Boss Arenas (Levels 10, 20, 30, 40, 50 & Secret Boss 51):
  // Add arena explosive barrels (shatter boss Guard & trigger Stunned crit window) + pre-arena secret alcove!
  if (lvl.boss) {
    const b = lvl.boss;
    breakables.push(
      {
        id: `v7_boss_barrel_l_${lvl.number}`,
        kind: 'explosive_barrel',
        x: b.arenaMinX + 105,
        y: b.floorY - 40,
        w: 34,
        h: 40,
        hp: 14,
        loot: 'energy',
        explosionRadius: 165,
      },
      {
        id: `v7_boss_barrel_r_${lvl.number}`,
        kind: 'explosive_barrel',
        x: b.arenaMaxX - 65,
        y: b.floorY - 40,
        w: 34,
        h: 40,
        hp: 14,
        loot: 'heart',
        explosionRadius: 165,
      },
    );
    shadowZones.push({
      id: `v7_boss_sz_${lvl.number}`,
      x: 300,
      y: GROUND_Y - 88,
      w: 84,
      h: 88,
    });
    // Elevated pre-arena secret chamber behind breakable wall (reachable by jumping left from spawn)
    platforms.push({
      id: `v7_boss_sec_plat_${lvl.number}`,
      x: 24,
      y: GROUND_Y - 134,
      w: 176,
      h: 24,
      kind: 'solid',
    });
    breakables.push(
      {
        id: `v7_boss_bw_${lvl.number}`,
        kind: 'breakable_wall',
        x: 112,
        y: GROUND_Y - 134 - 72,
        w: 24,
        h: 72,
        hp: 26,
        loot: 'coins',
        revealsSecretId: `sec_boss_${lvl.number}`,
      },
      {
        id: `v7_boss_tc_${lvl.number}`,
        kind: 'treasure_container',
        x: 46,
        y: GROUND_Y - 134 - 38,
        w: 38,
        h: 38,
        hp: 18,
        loot: 'gem',
      },
    );
    return {
      ...lvl,
      platforms,
      breakables,
      shadowZones,
      doors,
      levers,
      pressurePlates,
      pushBlocks,
      lightNodes,
      symbolPillars,
    };
  }

  // 2. Handcrafted Showcase on Level 1 (preserves Level 1 spawn & prowler test geometry 100%)
  if (lvl.number === 1) {
    shadowZones.push(
      { id: 'sz_1_spawn', x: 556, y: 576 - 88, w: 86, h: 88 },
      { id: 'sz_1_mid', x: 1068, y: GROUND_Y - 88, w: 86, h: 88 },
      { id: 'sz_1_late', x: 1526, y: 576 - 88, w: 78, h: 88 },
    );
    breakables.push(
      {
        id: 'v7_barrel_1a',
        kind: 'explosive_barrel',
        x: 364,
        y: GROUND_Y - 40,
        w: 34,
        h: 40,
        hp: 14,
        loot: 'coins',
        explosionRadius: 140,
      },
      {
        id: 'v7_barrel_1b',
        kind: 'explosive_barrel',
        x: 1264,
        y: GROUND_Y - 40,
        w: 34,
        h: 40,
        hp: 14,
        loot: 'coins',
        explosionRadius: 145,
      },
    );
    // Elevated Breakable Wall + Secret Chamber above p2
    platforms.push({ id: 'v7_p1_secret', x: 560, y: 444, w: 168, h: 24, kind: 'solid' });
    breakables.push(
      {
        id: 'v7_bw_1',
        kind: 'breakable_wall',
        x: 644,
        y: 444 - 74,
        w: 24,
        h: 74,
        hp: 26,
        loot: 'coins',
        revealsSecretId: 'sec_bw_1',
      },
      {
        id: 'v7_tc_1a',
        kind: 'treasure_container',
        x: 680,
        y: 444 - 38,
        w: 38,
        h: 38,
        hp: 18,
        loot: 'coins',
      },
    );
    // Elevated Lever + Timed Door Vault above p6 (safely above prowler)
    platforms.push({ id: 'v7_p1_vault', x: 1644, y: 424, w: 236, h: 24, kind: 'solid' });
    levers.push({ id: 'lv_1_1', x: 1670, y: 424 - 30, targetDoorId: 'door_1_1' });
    doors.push({
      id: 'door_1_1',
      x: 1768,
      y: 424 - 76,
      w: 24,
      h: 76,
      kind: 'timed',
      durationSec: 6.5,
    });
    breakables.push({
      id: 'v7_tc_1b',
      kind: 'treasure_container',
      x: 1816,
      y: 424 - 38,
      w: 38,
      h: 38,
      hp: 18,
      loot: 'gem',
    });
    return {
      ...lvl,
      platforms,
      breakables,
      shadowZones,
      doors,
      levers,
      pressurePlates,
      pushBlocks,
      lightNodes,
      symbolPillars,
    };
  }

  // 3. Campaign Levels 2–49: Geometry-aware deterministic enrichment
  // Safe spawn-area shadow zone (clear of Level 2 signpost at x=224 and wall-jump shaft x=560..860)
  shadowZones.push({
    id: `sz_${lvl.number}_start`,
    x: 268,
    y: GROUND_Y - 88,
    w: 84,
    h: 88,
  });

  const safeMidPlatforms = lvl.platforms.filter(
    (p) =>
      p.kind === 'solid' &&
      p.w >= 260 &&
      p.x >= 440 &&
      p.x + p.w <= lvl.width - 300 &&
      !(lvl.number === 2 && p.x < 880 && p.x + p.w > 540),
  );

  // Add stealth shadow zones & explosive barrels on mid platforms near enemies
  const anchorA = safeMidPlatforms[0];
  const anchorB = safeMidPlatforms[Math.min(safeMidPlatforms.length - 1, 1)];
  const anchorC = safeMidPlatforms[Math.min(safeMidPlatforms.length - 1, 2)];

  if (anchorA) {
    shadowZones.push({
      id: `sz_${lvl.number}_mid`,
      x: anchorA.x + 28,
      y: anchorA.y - 88,
      w: 84,
      h: 88,
    });
    breakables.push({
      id: `v7_barrel_${lvl.number}_a`,
      kind: 'explosive_barrel',
      x: anchorA.x + Math.min(anchorA.w - 64, 178),
      y: anchorA.y - 40,
      w: 34,
      h: 40,
      hp: 14,
      loot: 'coins',
      explosionRadius: 148,
    });
  }

  if (anchorB && anchorB !== anchorA) {
    shadowZones.push({
      id: `sz_${lvl.number}_late`,
      x: anchorB.x + 24,
      y: anchorB.y - 88,
      w: 82,
      h: 88,
    });
    breakables.push({
      id: `v7_barrel_${lvl.number}_b`,
      kind: 'explosive_barrel',
      x: anchorB.x + Math.min(anchorB.w - 60, 196),
      y: anchorB.y - 40,
      w: 34,
      h: 40,
      hp: 14,
      loot: 'energy',
      explosionRadius: 150,
    });
  }

  // Dedicated Elevated Puzzle & Secret Deck (never blocks main path; accessible via jump / elevator)
  const puzzleBase = anchorA ?? { x: 840, y: 540, w: 320, h: 40 };
  const deckX = Math.max(460, Math.min(lvl.width - 520, puzzleBase.x + 12));
  const deckY = Math.max(248, puzzleBase.y - 148);
  const deckW = 356;

  platforms.push({
    id: `v7_puzzle_deck_${lvl.number}`,
    x: deckX,
    y: deckY,
    w: deckW,
    h: 24,
    kind: 'solid',
  });

  // Add an Elevator lift on levels 2 and multiples of 3, or a Fragile Bridge approach on even stages
  if (lvl.number === 2 || lvl.number % 3 === 0) {
    platforms.push({
      id: `v7_elevator_${lvl.number}`,
      x: Math.max(380, deckX - 102),
      y: puzzleBase.y - 24,
      w: 88,
      h: 22,
      kind: 'elevator',
      elevatorMinY: deckY,
      elevatorMaxY: puzzleBase.y - 24,
      elevatorSpeed: 135,
    });
  } else {
    jumpPads.push({
      id: `v7_jp_deck_${lvl.number}`,
      x: Math.max(puzzleBase.x + 16, deckX - 16),
      y: puzzleBase.y - 14,
      w: 48,
      power: -820,
    });
  }

  if (lvl.stageInWorld % 2 === 0) {
    platforms.push({
      id: `v7_fragile_${lvl.number}`,
      x: deckX + deckW + 18,
      y: deckY + 24,
      w: 124,
      h: 22,
      kind: 'fragile_bridge',
    });
    coins.push({ id: `v7_fc_${lvl.number}`, x: deckX + deckW + 80, y: deckY - 10, secret: true });
  }

  const doorId = `v7_door_${lvl.number}`;
  const tcId = `v7_tc_${lvl.number}`;

  // Distribute all 6 Environmental Puzzles by World Difficulty!
  if (lvl.worldIndex === 0) {
    // WORLD 1 (EASY): Push Block + Pressure Plate (2, 7), Hidden Switch behind Breakable Wall (4, 8), Timed Lever Door (3, 5, 6, 9)
    if (lvl.number === 2 || lvl.number === 7) {
      pushBlocks.push({ id: `v7_pb_${lvl.number}`, x: deckX + 46, y: deckY - 36, w: 36, h: 36 });
      pressurePlates.push({
        id: `v7_pp_${lvl.number}`,
        x: deckX + 148,
        y: deckY - 10,
        w: 52,
        targetDoorId: doorId,
      });
      doors.push({ id: doorId, x: deckX + 248, y: deckY - 76, w: 24, h: 76, kind: 'puzzle' });
    } else if (lvl.number === 4 || lvl.number === 8) {
      breakables.push({
        id: `v7_bw_hidden_${lvl.number}`,
        kind: 'breakable_wall',
        x: deckX + 94,
        y: deckY - 74,
        w: 24,
        h: 74,
        hp: 26,
        loot: 'coins',
        revealsSecretId: `sec_puzzle_${lvl.number}`,
      });
      levers.push({ id: `v7_lv_${lvl.number}`, x: deckX + 142, y: deckY - 30, targetDoorId: doorId });
      doors.push({ id: doorId, x: deckX + 248, y: deckY - 76, w: 24, h: 76, kind: 'switch' });
    } else {
      levers.push({ id: `v7_lv_${lvl.number}`, x: deckX + 44, y: deckY - 30, targetDoorId: doorId });
      doors.push({
        id: doorId,
        x: deckX + 248,
        y: deckY - 76,
        w: 24,
        h: 76,
        kind: 'timed',
        durationSec: 6.0,
      });
    }
  } else if (lvl.worldIndex === 1 || lvl.worldIndex === 2) {
    // WORLDS 2 & 3 (MEDIUM): Light Reflection (odd levels) & Push Block + Pressure Plate (even levels)
    if (lvl.number % 2 === 1) {
      lightNodes.push(
        { id: `v7_em_${lvl.number}`, kind: 'emitter', x: deckX + 36, y: deckY - 34, angleDeg: 0, dirX: 1, dirY: 0 },
        { id: `v7_mir_${lvl.number}`, kind: 'mirror', x: deckX + 154, y: deckY - 34, angleDeg: 90 },
        {
          id: `v7_rec_${lvl.number}`,
          kind: 'receptor',
          x: deckX + 154,
          y: deckY - 128,
          angleDeg: 0,
          targetDoorId: doorId,
          puzzleId: `light_${lvl.number}`,
        },
      );
      doors.push({ id: doorId, x: deckX + 248, y: deckY - 76, w: 24, h: 76, kind: 'puzzle' });
    } else {
      pushBlocks.push({ id: `v7_pb_${lvl.number}`, x: deckX + 46, y: deckY - 36, w: 36, h: 36 });
      pressurePlates.push({
        id: `v7_pp_${lvl.number}`,
        x: deckX + 156,
        y: deckY - 10,
        w: 52,
        targetDoorId: doorId,
        requiresBlock: true,
      });
      doors.push({ id: doorId, x: deckX + 248, y: deckY - 76, w: 24, h: 76, kind: 'puzzle' });
    }
  } else {
    // WORLDS 4 & 5 (HARD): 3-Pillar Symbol Combination (odd levels) & 2-Mirror Light Reflection (even levels)
    if (lvl.number % 2 === 1) {
      const grp = `sym_${lvl.number}`;
      symbolPillars.push(
        {
          id: `v7_sp_${lvl.number}_a`,
          x: deckX + 40,
          y: deckY - 46,
          symbolIndex: 1,
          expectedOrder: 1,
          puzzleId: grp,
          targetDoorId: doorId,
        },
        {
          id: `v7_sp_${lvl.number}_b`,
          x: deckX + 114,
          y: deckY - 46,
          symbolIndex: 0,
          expectedOrder: 0,
          puzzleId: grp,
          targetDoorId: doorId,
        },
        {
          id: `v7_sp_${lvl.number}_c`,
          x: deckX + 188,
          y: deckY - 46,
          symbolIndex: 2,
          expectedOrder: 2,
          puzzleId: grp,
          targetDoorId: doorId,
        },
      );
      doors.push({ id: doorId, x: deckX + 252, y: deckY - 76, w: 24, h: 76, kind: 'puzzle' });
    } else {
      lightNodes.push(
        { id: `v7_em_${lvl.number}`, kind: 'emitter', x: deckX + 32, y: deckY - 34, angleDeg: 0, dirX: 1, dirY: 0 },
        { id: `v7_mir1_${lvl.number}`, kind: 'mirror', x: deckX + 128, y: deckY - 34, angleDeg: 90 },
        { id: `v7_mir2_${lvl.number}`, kind: 'mirror', x: deckX + 128, y: deckY - 122, angleDeg: 0 },
        {
          id: `v7_rec_${lvl.number}`,
          kind: 'receptor',
          x: deckX + 224,
          y: deckY - 122,
          angleDeg: 0,
          targetDoorId: doorId,
          puzzleId: `light2_${lvl.number}`,
        },
      );
      doors.push({ id: doorId, x: deckX + 252, y: deckY - 76, w: 24, h: 76, kind: 'puzzle' });
    }
  }

  // Secret Treasure Container inside the locked vault
  breakables.push({
    id: tcId,
    kind: 'treasure_container',
    x: deckX + 294,
    y: deckY - 38,
    w: 38,
    h: 38,
    hp: 20,
    loot: 'gem',
  });
  coins.push({ id: `v7_vault_c_${lvl.number}`, x: deckX + 312, y: deckY - 62, secret: true });

  // Secondary Secret Chamber behind a Breakable Wall on anchorC (if distinct)
  const secBase = anchorC && anchorC !== puzzleBase ? anchorC : null;
  if (secBase) {
    const sx = Math.min(lvl.width - 280, secBase.x + 28);
    const sy = Math.max(250, secBase.y - 138);
    platforms.push({
      id: `v7_sec_alcove_${lvl.number}`,
      x: sx,
      y: sy,
      w: 176,
      h: 24,
      kind: 'solid',
    });
    breakables.push(
      {
        id: `v7_bw_sec_${lvl.number}`,
        kind: 'breakable_wall',
        x: sx + 84,
        y: sy - 74,
        w: 24,
        h: 74,
        hp: 28,
        loot: 'coins',
        revealsSecretId: `sec_alcove_${lvl.number}`,
      },
      {
        id: `v7_tc_sec_${lvl.number}`,
        kind: 'treasure_container',
        x: sx + 122,
        y: sy - 38,
        w: 38,
        h: 38,
        hp: 20,
        loot: 'gem',
      },
    );
  }

  // Optional Mini-Boss Encounters on 8 curated campaign stages (on an optional elevated arena deck)
  const mb = OPTIONAL_MINIBOSSES[lvl.number];
  if (mb) {
    const mbAnchor = anchorB ?? anchorA ?? { x: 1180, y: 540, w: 320, h: 40 };
    const mbX = Math.max(640, Math.min(lvl.width - 420, mbAnchor.x + 10));
    const mbY = Math.max(244, mbAnchor.y - 156);
    const mbW = 310;
    platforms.push({
      id: `v7_mb_arena_${lvl.number}`,
      x: mbX,
      y: mbY,
      w: mbW,
      h: 24,
      kind: 'solid',
    });
    enemies.push({
      id: `v7_miniboss_${lvl.number}`,
      kind: mb.kind,
      x: mbX + 160,
      y: mbY - 42,
      patrolMinX: mbX + 26,
      patrolMaxX: mbX + mbW - 58,
      speed: 118 + lvl.worldIndex * 10,
      maxHp: mb.hp,
      isMiniBoss: true,
      miniBossName: mb.name,
    });
    breakables.push({
      id: `v7_mb_chest_${lvl.number}`,
      kind: 'treasure_container',
      x: mbX + mbW - 48,
      y: mbY - 38,
      w: 38,
      h: 38,
      hp: 18,
      loot: 'gem',
    });
    gems.push({ id: `v7_mb_gem_${lvl.number}`, x: mbX + mbW - 30, y: mbY - 68, secret: true });
  }

  return {
    ...lvl,
    platforms,
    breakables,
    enemies,
    coins,
    gems,
    jumpPads,
    shadowZones,
    doors,
    levers,
    pressurePlates,
    pushBlocks,
    lightNodes,
    symbolPillars,
  };
}

export function getLevel(levelNumber: number): LevelDef {
  const num = Math.floor(levelNumber);
  if (num === SECRET_BOSS_LEVEL) {
    const cachedSecret = LEVEL_CACHE.get(SECRET_BOSS_LEVEL);
    if (cachedSecret) return cachedSecret;
    const def = enrichLevelWithV7Systems({
      ...buildSecretFinalBossLevel(),
      levelRole: 'milestone_boss',
      mechanicFocus: 'Secret Boss: The Ancient Architect',
      mechanicFocusHi: 'गुप्त बॉस: प्राचीन शिल्पी',
    });
    LEVEL_CACHE.set(SECRET_BOSS_LEVEL, def);
    return def;
  }

  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, num));
  const cached = LEVEL_CACHE.get(clamped);
  if (cached) return cached;

  let def: LevelDef;
  if (clamped === 1) def = buildLevel1();
  else if (clamped === 2) def = buildLevel2();
  else if (clamped === 3) def = buildLevel3();
  else if (clamped === 4) def = buildLevel4();
  else if (clamped === 5) def = buildLevel5();
  else if (clamped % 10 === 0) def = buildBossLevel(clamped);
  else def = buildDistinctLevel(clamped);

  const note = LEVEL_MECHANIC_NOTES[clamped];
  def = enrichLevelWithV7Systems({
    ...def,
    levelRole: getLevelRole(clamped),
    mechanicFocus: note?.en,
    mechanicFocusHi: note?.hi,
  });
  LEVEL_CACHE.set(clamped, def);
  return def;
}

export interface LevelMeta {
  number: number;
  worldId: WorldId;
  worldIndex: number;
  stageInWorld: number;
  title: string;
  archetype: string;
  keyCount: number;
  coinCount: number;
  gemCount: number;
  isBoss: boolean;
  isSpecialChallenge: boolean;
  levelRole: 'standard' | 'special_challenge' | 'milestone_boss';
  mechanicFocus: string;
  mechanicFocusHi: string;
  bossName: string | null;
  hasMemory: boolean;
  parTimeSec: number;
}

export const ALL_LEVEL_META: LevelMeta[] = Array.from({ length: TOTAL_LEVELS }, (_, idx) => {
  const lvl = getLevel(idx + 1);
  const role = lvl.levelRole ?? getLevelRole(lvl.number);
  return {
    number: lvl.number,
    worldId: lvl.worldId,
    worldIndex: lvl.worldIndex,
    stageInWorld: lvl.stageInWorld,
    title: lvl.title,
    archetype: lvl.archetype,
    keyCount: lvl.keys.length,
    coinCount: lvl.coins.length,
    gemCount: lvl.gems?.length ?? 0,
    isBoss: Boolean(lvl.boss),
    isSpecialChallenge: role === 'special_challenge',
    levelRole: role,
    mechanicFocus: lvl.mechanicFocus ?? '',
    mechanicFocusHi: lvl.mechanicFocusHi ?? '',
    bossName: lvl.boss?.name ?? null,
    hasMemory: Boolean(lvl.memoryOrb),
    parTimeSec: lvl.parTimeSec ?? 45,
  };
});

export { TILE };
