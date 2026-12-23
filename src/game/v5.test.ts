import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeSaveData } from './cloudSync';
import {
  OPEN_WORLD_NPCS,
  OPEN_WORLD_QUESTS,
  OPEN_WORLD_ZONES,
  QUEST_BY_ID,
  REGIONS,
} from './openWorldData';
import { DUNGEON_BY_ID, OPEN_WORLD_DUNGEONS } from './openWorldDungeons';
import {
  buildOpenWorldHudSnapshot,
  createEmptyOpenWorldInput,
  createOpenWorldSimulation,
  enterDungeon,
  fastTravelToShrine,
  spawnRandomWorldEvent,
  stepOpenWorldSimulation,
  transitionToZone,
} from './openWorldEngine';
import {
  acceptQuest,
  addInventoryItems,
  advanceQuestObjectives,
  applyDialogueChoice,
  buyShopItem,
  canFastTravelTo,
  completeQuest,
  craftRecipe,
  createDefaultOpenWorldSave,
  evaluateStoryEnding,
  getDayNightState,
  sellShopItem,
  upgradeArmor,
  upgradeMount,
} from './openWorldSystems';
import { createDefaultSave, migrateLegacySave } from './storage';

test('Region 1 (Dark Forest) & All 5 Regions + 15 Zones + 10 Unique Dungeons integrity', () => {
  assert.equal(REGIONS.length, 5);
  assert.equal(OPEN_WORLD_ZONES.length, 15);
  assert.equal(OPEN_WORLD_DUNGEONS.length, 10);

  // Verify every region has 3 zones and 2 unique dungeons with mini-boss & final boss
  for (const reg of REGIONS) {
    assert.equal(reg.zoneIds.length, 3, `${reg.id} must have 3 zones`);
    assert.equal(reg.dungeonIds.length, 2, `${reg.id} must have 2 dungeons`);
    for (const dId of reg.dungeonIds) {
      const d = DUNGEON_BY_ID[dId];
      assert.ok(d, `Dungeon ${dId} exists`);
      assert.ok(d.enemies.some((e) => e.isMiniBoss), `${dId} has Mini Boss`);
      assert.ok(d.enemies.some((e) => e.isBoss), `${dId} has Final Boss`);
      assert.ok(d.chests.length >= 2, `${dId} has treasure chests`);
      assert.ok(d.puzzleSwitches.length >= 1, `${dId} has environmental puzzle`);
    }
  }

  // Verify all 6 NPC roles exist in Dark Forest alone
  const dfRoles = new Set(OPEN_WORLD_NPCS.filter((n) => n.regionId === 'dark_forest').map((n) => n.role));
  for (const role of ['merchant', 'warrior', 'villager', 'quest_giver', 'blacksmith', 'hidden'] as const) {
    assert.ok(dfRoles.has(role), `Dark Forest has NPC role: ${role}`);
  }
});

test('v4 -> v5 Save Migration preserves all v1-v4 campaign, weapons, coins, gems & initializes Open World', () => {
  const legacyV4 = JSON.stringify({
    saveVersion: 4,
    unlockedLevel: 27,
    totalCoins: 980,
    totalGems: 14,
    playerLevel: 8,
    xp: 45,
    ownedWeapons: ['shadow_sword', 'flame_sword'],
    equippedWeapon: 'flame_sword',
    bossesDefeated: [10, 20],
    completedLevels: {
      1: { bestTime: 22.5, coinsCollected: 12, totalCoins: 12, gemsCollected: 1, stars: 3, secretFound: true },
    },
  });
  const migrated = migrateLegacySave(legacyV4);
  assert.equal(migrated.saveVersion, 5);
  assert.equal(migrated.unlockedLevel, 27);
  assert.equal(migrated.totalCoins, 980);
  assert.equal(migrated.totalGems, 14);
  assert.ok(migrated.ownedWeapons.includes('flame_sword'));
  assert.equal(migrated.completedLevels[1]?.stars, 3);
  assert.ok(migrated.openWorld);
  assert.equal(migrated.openWorld?.currentRegionId, 'dark_forest');
  assert.equal(migrated.openWorld?.currentZoneId, 'df_whispering_glade');
  assert.ok(migrated.openWorld?.unlockedRegions.includes('dark_forest'));

  // Cloud merge preserves Open World progress from both devices
  const cloud = createDefaultSave();
  cloud.openWorld = {
    ...createDefaultOpenWorldSave(),
    unlockedRegions: ['dark_forest', 'abandoned_kingdom'],
    clearedDungeons: ['dungeon_df_rootbound'],
    unlockedMounts: ['shadow_wolf'],
  };
  const merged = mergeSaveData(migrated, cloud);
  assert.equal(merged.unlockedLevel, 27);
  assert.ok(merged.openWorld?.unlockedRegions.includes('abandoned_kingdom'));
  assert.ok(merged.openWorld?.clearedDungeons.includes('dungeon_df_rootbound'));
  assert.ok(merged.openWorld?.unlockedMounts.includes('shadow_wolf'));
});

test('Day & Night Cycle covers Sunrise, Daytime, Sunset, and Night + nocturnal enemy spawning', () => {
  assert.equal(getDayNightState(10).phase, 'sunrise');
  assert.equal(getDayNightState(60).phase, 'day');
  assert.equal(getDayNightState(145).phase, 'sunset');
  assert.equal(getDayNightState(200).phase, 'night');
  assert.equal(getDayNightState(200).isNight, true);
  assert.equal(getDayNightState(60).isNight, false);

  // Transitioning into night spawns Moonlit Nightstalker in Dark Forest
  const save = createDefaultSave();
  save.openWorld!.worldTimeSec = 167.8; // just before night (0.70 * 240 = 168)
  const sim = createOpenWorldSimulation(save);
  assert.equal(sim.enemies.some((e) => e.nightOnly), false);
  stepOpenWorldSimulation(sim, createEmptyOpenWorldInput(), 0.05);
  // Advance 0.5s across threshold
  for (let i = 0; i < 10; i++) stepOpenWorldSimulation(sim, createEmptyOpenWorldInput(), 0.05);
  assert.equal(sim.enemies.some((e) => e.nightOnly), true, 'Night-only enemy spawned at Night');
});

test('NPC Dialogue, Reputation, Quests, Mount Unlock & Upgrades work end-to-end', () => {
  let save = createDefaultSave();
  save.totalCoins = 400;
  const kael = OPEN_WORLD_NPCS.find((n) => n.id === 'npc_warrior_kael')!;
  const acceptChoice = kael.choices.find((c) => c.acceptQuestId === 'q_mount_shadow_wolf')!;

  const r1 = applyDialogueChoice(save, kael.id, acceptChoice, OPEN_WORLD_QUESTS, false);
  save = r1.nextSave;
  assert.equal(save.openWorld?.quests.q_mount_shadow_wolf?.status, 'active');
  assert.ok((save.openWorld?.npcReputation[kael.id] ?? 0) > 0);

  // Advance 3 enemy kills -> ready to turn in
  const adv = advanceQuestObjectives(save.openWorld!, OPEN_WORLD_QUESTS, 'kill_enemy', 'hunter', 3);
  save = { ...save, openWorld: adv.nextOw };
  assert.equal(save.openWorld?.quests.q_mount_shadow_wolf?.status, 'ready_to_turn_in');

  // Complete quest -> unlocks Shadow Wolf mount!
  const done = completeQuest(save, QUEST_BY_ID.q_mount_shadow_wolf);
  assert.equal(done.completed, true);
  save = done.nextSave;
  assert.ok(save.openWorld?.unlockedMounts.includes('shadow_wolf'));

  // Upgrade Shadow Wolf mount to Level 2
  const upg = upgradeMount(save, 'shadow_wolf');
  assert.equal(upg.success, true);
  assert.equal(upg.nextSave.openWorld?.mountLevels.shadow_wolf, 2);

  // Night-only quest blocked during day, allowed at night
  const dayTry = acceptQuest(save.openWorld!, QUEST_BY_ID.q_night_forest_hunt, false);
  assert.equal(dayTry.accepted, false);
  const nightTry = acceptQuest(save.openWorld!, QUEST_BY_ID.q_night_forest_hunt, true);
  assert.equal(nightTry.accepted, true);
});

test('Inventory, Merchant Buy/Sell, Crafting Forge (Potions + Armor + Weapons) & Armor Upgrade', () => {
  let save = createDefaultSave();
  save.totalCoins = 500;
  save.openWorld = addInventoryItems(save.openWorld!, {
    forest_herb: 5,
    shadow_essence: 5,
    iron_ore: 4,
  });

  // Craft Health Potions
  const cPot = craftRecipe(save, 'craft_health_potion');
  assert.equal(cPot.success, true);
  save = cPot.nextSave;
  assert.ok((save.openWorld!.inventory.health_potion ?? 0) >= 5);

  // Craft Forest Warden Mail armor -> auto-equipped
  const cArmor = craftRecipe(save, 'craft_forest_warden_mail');
  assert.equal(cArmor.success, true);
  save = cArmor.nextSave;
  assert.ok(save.openWorld!.ownedArmors.includes('forest_warden_mail'));
  assert.equal(save.openWorld!.equippedArmor, 'forest_warden_mail');

  // Upgrade crafted armor
  const uArmor = upgradeArmor(save, 'forest_warden_mail');
  assert.equal(uArmor.success, true);
  save = uArmor.nextSave;
  assert.equal(save.openWorld!.armorLevels.forest_warden_mail, 2);

  // Craft Dark Blade weapon
  const cWep = craftRecipe(save, 'craft_dark_blade');
  assert.equal(cWep.success, true);
  save = cWep.nextSave;
  assert.ok(save.ownedWeapons.includes('dark_blade'));

  // Merchant buy & sell
  const coinsBefore = save.totalCoins;
  const bought = buyShopItem(save, 'lantern_elixir');
  assert.equal(bought.success, true);
  assert.ok(bought.nextSave.totalCoins < coinsBefore);
  const sold = sellShopItem(bought.nextSave, 'lantern_elixir');
  assert.equal(sold.success, true);
});

test('Open World Simulation: Zone Transition, Fast Travel Gating, Mount Riding, Combat Weakness, Magic, Finisher, World Event & Dungeon', () => {
  let save = createDefaultSave();
  save.ownedWeapons = ['shadow_sword', 'flame_sword'];
  save.openWorld!.unlockedMounts = ['shadow_wolf'];

  const sim = createOpenWorldSimulation(save, {
    onSaveChanged: (s) => {
      save = s;
    },
  });

  // 1. Fast Travel strictly gated: cannot travel to undiscovered shrine or locked region
  assert.equal(canFastTravelTo(save.openWorld!, 'dark_forest', 'shrine_df_spire').allowed, false);
  assert.equal(canFastTravelTo(save.openWorld!, 'abandoned_kingdom', 'shrine_ak_ramparts').allowed, false);
  assert.equal(canFastTravelTo(save.openWorld!, 'dark_forest', 'shrine_df_glade').allowed, true);
  assert.equal(fastTravelToShrine(sim, 'shrine_df_spire').success, false);

  // 2. Zone transition Whispering Glade -> Lantern Village succeeds & advances visit_zone quest
  const tr = transitionToZone(sim, 'dark_forest', 'df_lantern_village', 'left');
  assert.equal(tr.transitioned, true);
  assert.equal(sim.zone.id, 'df_lantern_village');
  assert.ok(save.openWorld!.discoveredZones.includes('df_lantern_village'));
  assert.equal(save.openWorld!.quests.q_main_forest_awakening?.objectiveCounts.obj_visit_village, 1);

  // 3. Cannot cross into locked Abandoned Kingdom yet
  const locked = transitionToZone(sim, 'abandoned_kingdom', 'ak_broken_ramparts', 'left');
  assert.equal(locked.transitioned, false);

  // 4. Mount summoning increases speed & HUD reports mounted
  const mountInput = createEmptyOpenWorldInput();
  mountInput.mountPressed = true;
  stepOpenWorldSimulation(sim, mountInput, 0.016);
  assert.equal(sim.player.mountedId, 'shadow_wolf');

  // 5. Weapon switch (Shadow Sword -> Flame Sword) + Magic cast + Finisher on enemy
  const wepInput = createEmptyOpenWorldInput();
  wepInput.weaponCyclePressed = true;
  stepOpenWorldSimulation(sim, wepInput, 0.016);
  assert.equal(save.equippedWeapon, 'flame_sword');

  const enemy = sim.enemies.find((e) => !e.dead)!;
  sim.player.x = enemy.x - 35;
  sim.player.y = enemy.y;
  sim.player.facing = 1;
  const hpBefore = enemy.hp;
  const atkInput = createEmptyOpenWorldInput();
  atkInput.attackPressed = true;
  stepOpenWorldSimulation(sim, atkInput, 0.016);
  assert.ok(enemy.hp < hpBefore, 'Flame Sword hit Briar/Forest Raider');

  // Cast magic spell (Shadow Bolt) after hitstop clears
  sim.hitstopTimer = 0;
  sim.player.x = enemy.x - 160;
  const manaBefore = sim.player.mana;
  const magicInput = createEmptyOpenWorldInput();
  magicInput.magicPressed = true;
  stepOpenWorldSimulation(sim, magicInput, 0.016);
  assert.ok(sim.player.mana < manaBefore, 'Magic cast consumed mana');
  assert.ok(sim.projectiles.some((pr) => pr.fromPlayer), 'Shadow Bolt projectiles spawned');

  // Execute Finisher when enemy is low HP
  sim.hitstopTimer = 0;
  sim.player.x = enemy.x - 45;
  enemy.hp = Math.max(1, Math.floor(enemy.maxHp * 0.2));
  const hud = buildOpenWorldHudSnapshot(sim);
  assert.equal(hud.canFinisher, true);
  const finInput = createEmptyOpenWorldInput();
  finInput.finisherPressed = true;
  stepOpenWorldSimulation(sim, finInput, 0.016);
  assert.equal(enemy.dead, true, 'Finisher executed low-HP enemy');

  // 6. Random World Event spawns real entities
  const ev = spawnRandomWorldEvent(sim, 'shadow_invasion');
  assert.ok(ev);
  assert.equal(sim.enemies.filter((e) => e.isEventMob).length, 2);

  // 7. Enter Dungeon & verify Mini-Boss + Final Boss loaded
  const entered = enterDungeon(sim, 'dungeon_df_rootbound');
  assert.equal(entered, true);
  assert.equal(sim.dungeon?.id, 'dungeon_df_rootbound');
  assert.ok(sim.enemies.some((e) => e.isMiniBoss));
  assert.ok(sim.enemies.some((e) => e.isBoss));
});

test('Story Decisions & All 4 Endings (Dawn Restorer, Shadow Monarch, Balance Keeper, Secret Ending)', () => {
  const dawnOw = createDefaultOpenWorldSave();
  dawnOw.storyDecisions = {
    forest_spirit_pact: 'heal_grove',
    kingdom_crown_fate: 'restore_people',
    shadow_throne_choice: 'shatter_throne',
  };
  assert.equal(evaluateStoryEnding(dawnOw), 'dawn_restorer');

  const monarchOw = createDefaultOpenWorldSave();
  monarchOw.storyDecisions = {
    forest_spirit_pact: 'claim_essence',
    kingdom_crown_fate: 'seize_crown',
    shadow_throne_choice: 'ascend_throne',
  };
  assert.equal(evaluateStoryEnding(monarchOw), 'shadow_monarch');

  const balanceOw = createDefaultOpenWorldSave();
  balanceOw.storyDecisions = {
    forest_spirit_pact: 'heal_grove',
    kingdom_crown_fate: 'seize_crown',
    shadow_throne_choice: 'bind_eclipse',
  };
  assert.equal(evaluateStoryEnding(balanceOw), 'balance_keeper');

  const secretOw = createDefaultOpenWorldSave();
  secretOw.shadowKingDefeated = true;
  secretOw.defeatedRegionBosses = [
    'boss_sylvan_dread_lord',
    'boss_hollow_regent',
    'boss_abyssal_warden',
    'boss_frostpeak_revenant',
    'boss_shadow_king',
  ];
  secretOw.clearedDungeons = [
    'dungeon_df_rootbound',
    'dungeon_ak_garrison',
    'dungeon_ue_mines',
    'dungeon_hm_frostbite',
  ];
  secretOw.npcReputation = { npc_elder_maren: 35, npc_blacksmith_torin: 20 };
  assert.equal(evaluateStoryEnding(secretOw), 'secret_true_kingdom');
});

test('Customizable touch control settings default cleanly and sanitize out-of-range values', () => {
  const def = createDefaultSave();
  assert.equal(def.touchControlStyle, 'buttons');
  assert.equal(def.touchControlOpacity, 0.9);
  assert.equal(def.touchControlMargin, 'normal');
  assert.equal(def.touchJoystickSensitivity, 1.0);
  assert.equal(def.hapticsEnabled, true);

  const restored = migrateLegacySave(
    JSON.stringify({
      saveVersion: 5,
      touchControlStyle: 'joystick',
      touchControlOpacity: 0.72,
      touchControlMargin: 'wide',
      touchSensitivity: 1.15,
      touchJoystickSensitivity: 1.35,
      hapticsEnabled: false,
    }),
  );
  assert.equal(restored.touchControlStyle, 'joystick');
  assert.equal(restored.touchControlOpacity, 0.72);
  assert.equal(restored.touchControlMargin, 'wide');
  assert.equal(restored.touchSensitivity, 1.15);
  assert.equal(restored.touchJoystickSensitivity, 1.35);
  assert.equal(restored.hapticsEnabled, false);

  const clamped = migrateLegacySave(
    JSON.stringify({
      saveVersion: 5,
      touchControlStyle: 'invalid_mode',
      touchControlOpacity: 5.0,
      touchControlMargin: 'huge',
      touchJoystickSensitivity: 9.0,
    }),
  );
  assert.equal(clamped.touchControlStyle, 'buttons');
  assert.equal(clamped.touchControlOpacity, 1);
  assert.equal(clamped.touchControlMargin, 'normal');
  assert.equal(clamped.touchJoystickSensitivity, 1.5);
  assert.equal(clamped.hapticsEnabled, true);
});

