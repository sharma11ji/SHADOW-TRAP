import assert from 'node:assert/strict';
import test from 'node:test';
import { createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import {
  createDefaultSave,
  isNewGamePlusUnlocked,
  recordLevelVictory,
  sanitizeSaveData,
  toggleNewGamePlusMode,
} from './storage';
import type { InputState, LevelDef, SimulationConfig } from './types';
import { applyNewGamePlusModifiers, emitNoisePulse, hasLineOfSight } from './v7systems';

function idleInput(overrides: Partial<InputState> = {}): InputState {
  return {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    dashJustPressed: false,
    specialJustPressed: false,
    cycleSpecialJustPressed: false,
    attackHeld: false,
    attackJustPressed: false,
    attackJustReleased: false,
    heavyJustPressed: false,
    transformJustPressed: false,
    interactJustPressed: false,
    ...overrides,
  };
}

function makeBaseConfig(overrides: Partial<SimulationConfig> = {}): SimulationConfig {
  const def = createDefaultSave();
  return {
    skinId: def.selectedSkin,
    weaponId: 'shadow_sword',
    weaponLevel: 1,
    unlockedAbilities: ['double_jump', 'shadow_dash', 'shadow_shield', 'invisibility', 'time_slow'],
    equippedSpecial: 'shadow_shield',
    upgrades: def.upgrades,
    skillTree: def.skillTree,
    reducedShake: false,
    graphicsQuality: 'high',
    gameMode: 'campaign',
    dailyChallenge: null,
    shadowChallenge: null,
    ghostReplay: null,
    ...overrides,
  };
}

function makeSandboxLevel(overrides: Partial<LevelDef> = {}): LevelDef {
  return {
    number: 1,
    worldId: 'forest',
    worldIndex: 0,
    stageInWorld: 1,
    title: 'V7 Sandbox',
    archetype: 'sandbox',
    width: 1600,
    height: 768,
    spawnX: 100,
    spawnY: 554,
    shadowDelay: 99,
    platforms: [{ id: 'floor', x: 0, y: 600, w: 1600, h: 168, kind: 'solid' }],
    hiddenWalls: [],
    jumpPads: [],
    breakables: [],
    switches: [],
    traps: [],
    enemies: [],
    keys: [],
    coins: [],
    gems: [],
    checkpoints: [],
    shadowZones: [],
    doors: [],
    levers: [],
    pressurePlates: [],
    pushBlocks: [],
    lightNodes: [],
    symbolPillars: [],
    exitGate: { x: 1460, y: 504, w: 68, h: 96 },
    ...overrides,
  };
}

test('1. Advanced Player Physics: sub-stepped dash anti-tunneling, apex hang-time, and wall-coyote jump', () => {
  const lvl = makeSandboxLevel({
    platforms: [
      { id: 'floor', x: 0, y: 600, w: 1600, h: 168, kind: 'solid' },
      // Thin 16px wall right in front of dash path
      { id: 'thin_wall', x: 240, y: 420, w: 16, h: 180, kind: 'solid' },
    ],
  });
  const sim = createSimulation(lvl, makeBaseConfig());
  sim.player.x = 180;
  sim.player.y = 600 - sim.player.h;
  sim.player.facing = 1;
  sim.player.onGround = true;

  // Dash straight into thin 16px wall
  stepSimulation(sim, idleInput({ dashJustPressed: true, right: true }), 1 / 60);
  for (let i = 0; i < 18; i++) {
    stepSimulation(sim, idleInput({ right: true }), 1 / 60);
  }
  assert.ok(
    sim.player.x + sim.player.w <= 241,
    `Player must not tunnel through 16px thin wall during high-speed dash (x=${sim.player.x})`,
  );

  // Wall-coyote jump: touch wall, step away for 0.05s, jump still kicks off wall
  sim.player.x = 240 - sim.player.w;
  sim.player.y = 490;
  sim.player.onGround = false;
  sim.player.vy = 40;
  stepSimulation(sim, idleInput({ right: true }), 1 / 60);
  assert.equal(sim.player.onWallDir, 1);
  // Release wall for 2 frames (~0.033s, within 0.10s wall-coyote window)
  stepSimulation(sim, idleInput({ left: true }), 1 / 60);
  stepSimulation(sim, idleInput({ left: true }), 1 / 60);
  assert.ok((sim.player.wallCoyoteTimer ?? 0) > 0, 'Wall-coyote timer should stay active briefly after detaching');
  stepSimulation(sim, idleInput({ left: true, jumpJustPressed: true, jumpHeld: true }), 1 / 60);
  assert.ok(sim.player.vy < -400, 'Wall-coyote jump should launch upward cleanly');
});

test('2. Destructible Environment: solid breakable wall, explosive barrel chain reaction, fragile bridge, treasure container', () => {
  const lvl = makeSandboxLevel({
    platforms: [
      { id: 'floor', x: 0, y: 600, w: 1600, h: 168, kind: 'solid' },
      { id: 'bridge', x: 520, y: 480, w: 120, h: 22, kind: 'fragile_bridge' },
    ],
    breakables: [
      { id: 'bw1', kind: 'breakable_wall', x: 220, y: 524, w: 24, h: 76, hp: 20, loot: 'coins', revealsSecretId: 'sec1' },
      { id: 'bar1', kind: 'explosive_barrel', x: 265, y: 560, w: 34, h: 40, hp: 10, loot: 'coins', explosionRadius: 150 },
      { id: 'bar2', kind: 'explosive_barrel', x: 340, y: 560, w: 34, h: 40, hp: 10, loot: 'coins', explosionRadius: 150 },
      { id: 'tc1', kind: 'treasure_container', x: 430, y: 562, w: 38, h: 38, hp: 15, loot: 'gem' },
    ],
    enemies: [
      { id: 'e1', kind: 'prowler', x: 380, y: 564, patrolMinX: 320, patrolMaxX: 500, speed: 90, maxHp: 35 },
    ],
  });
  const sim = createSimulation(lvl, makeBaseConfig());

  // Breakable wall blocks player before being broken
  sim.player.x = 186;
  sim.player.y = 600 - sim.player.h;
  sim.player.onGround = true;
  for (let i = 0; i < 15; i++) {
    stepSimulation(sim, idleInput({ right: true }), 1 / 60);
  }
  assert.ok(sim.player.x + sim.player.w <= 222, 'Intact breakable_wall must physically block player');

  // Smash breakable wall with heavy sword strike -> reveals secret
  stepSimulation(sim, idleInput({ heavyJustPressed: true }), 1 / 60);
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(sim.breakables[0].broken, true, 'breakable_wall should shatter on heavy sword strike');
  assert.ok(sim.treasureRoomsDiscovered.has('sec1'), 'Shattering breakable_wall should record revealed secret');

  // Strike first explosive barrel -> chain-detonates second barrel and damages/kills nearby prowler!
  sim.player.x = 225;
  sim.player.facing = 1;
  sim.player.attack.cooldown = 0;
  sim.player.attack.timer = 0;
  stepSimulation(sim, idleInput({ attackJustPressed: true }), 1 / 60);
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(sim.breakables[1].broken, true, 'First explosive barrel should detonate');
  assert.equal(sim.breakables[2].broken, true, 'Second explosive barrel should chain-detonate');
  assert.equal(sim.enemies[0].dead, true, 'Barrel explosion should eliminate nearby prowler');

  // Fragile bridge shakes & collapses quickly when stepped on, then respawns
  const bridge = sim.platforms.find((p) => p.id === 'bridge')!;
  sim.player.x = 560;
  sim.player.y = 480 - sim.player.h - 2;
  sim.player.vy = 20;
  sim.player.onGround = false;
  for (let i = 0; i < 6; i++) stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(bridge.crumbleState, 'shaking', 'Fragile bridge should start shaking immediately upon landing');
  for (let i = 0; i < 30; i++) stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(bridge.crumbleState, 'fallen', 'Fragile bridge should collapse rapidly');
});

test('3. Stealth System & Smart AI: shadow zone hiding, wall-blocked LOS, noise investigation, stealth takedown & escape', () => {
  const lvl = makeSandboxLevel({
    shadowZones: [{ id: 'sz1', x: 160, y: 512, w: 96, h: 88 }],
    platforms: [
      { id: 'floor', x: 0, y: 600, w: 1600, h: 168, kind: 'solid' },
      { id: 'los_wall', x: 420, y: 510, w: 32, h: 90, kind: 'solid' },
    ],
    enemies: [
      { id: 'p1', kind: 'prowler', x: 520, y: 564, patrolMinX: 470, patrolMaxX: 700, speed: 90, maxHp: 60 },
    ],
  });
  const sim = createSimulation(lvl, makeBaseConfig());

  // 1) Line-of-sight is blocked by solid wall between x=300 and x=520
  assert.equal(hasLineOfSight(sim, 300, 560, 520, 560), false, 'Solid wall must block enemy LOS');
  assert.equal(hasLineOfSight(sim, 470, 560, 620, 560), true, 'Clear corridor must have LOS');

  // 2) Player standing inside shadow zone is concealed
  sim.player.x = 190;
  sim.player.y = 600 - sim.player.h;
  sim.player.onGround = true;
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(sim.player.isHiddenInShadow, true, 'Player inside shadowZone must be hidden');

  // 3) Loud noise alerts patrolling prowler into search state investigating sound source
  const prowler = sim.enemies[0];
  prowler.state = 'patrol';
  prowler.x = 560;
  emitNoisePulse(sim, 500, 580, 260, 90);
  assert.equal(prowler.state, 'search', 'Loud nearby noise must transition patrolling enemy to search');
  assert.equal(prowler.investigateX, 500, 'Enemy should store sound source X as investigateX');

  // 4) Escape opportunity: chasing prowler loses player when player enters shadow zone -> search -> patrol
  prowler.state = 'chase';
  prowler.lastSeenPlayerX = 240;
  sim.player.x = 190;
  sim.player.isHiddenInShadow = true;
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(prowler.state, 'search', 'Chasing prowler must switch to search when player hides in shadow');
  for (let i = 0; i < 160; i++) stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(prowler.state, 'patrol', 'Searching prowler must return to patrol after searchTimer expires');

  // 5) Stealth Takedown from behind an unaware patrolling guard deals lethal crit & increments stealthTakedownsThisRun
  prowler.state = 'patrol';
  prowler.dead = false;
  prowler.hp = 60;
  prowler.x = 600;
  prowler.facing = 1; // Facing right, unaware of player behind on left
  sim.player.x = 562;
  sim.player.y = 600 - sim.player.h;
  sim.player.facing = 1;
  sim.player.attack.cooldown = 0;
  sim.player.attack.timer = 0;
  stepSimulation(sim, idleInput({ attackJustPressed: true }), 1 / 60);
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(prowler.dead, true, 'Stealth takedown from behind must eliminate standard patrolling enemy');
  assert.equal(sim.stealthTakedownsThisRun, 1, 'stealthTakedownsThisRun must increment on stealth takedown');
});

test('4. Interactive World & All Environmental Puzzles: Lever/Timed Door, Push Block + Plate, Light Reflection, Symbol Pillars, Elevator', () => {
  const lvl = makeSandboxLevel({
    platforms: [
      { id: 'floor', x: 0, y: 600, w: 1600, h: 168, kind: 'solid' },
      { id: 'elev1', x: 1100, y: 560, w: 88, h: 22, kind: 'elevator', elevatorMinY: 420, elevatorMaxY: 560, elevatorSpeed: 160 },
    ],
    doors: [
      { id: 'd_timed', x: 260, y: 524, w: 24, h: 76, kind: 'timed', durationSec: 0.4 },
      { id: 'd_plate', x: 520, y: 524, w: 24, h: 76, kind: 'puzzle' },
      { id: 'd_light', x: 820, y: 524, w: 24, h: 76, kind: 'puzzle' },
      { id: 'd_sym', x: 1020, y: 524, w: 24, h: 76, kind: 'puzzle' },
    ],
    levers: [{ id: 'lv1', x: 190, y: 570, targetDoorId: 'd_timed' }],
    pushBlocks: [{ id: 'pb1', x: 350, y: 564, w: 36, h: 36 }],
    pressurePlates: [{ id: 'pp1', x: 420, y: 590, w: 50, targetDoorId: 'd_plate', requiresBlock: true }],
    lightNodes: [
      { id: 'em1', kind: 'emitter', x: 600, y: 566, angleDeg: 0, dirX: 1, dirY: 0 },
      { id: 'mir1', kind: 'mirror', x: 700, y: 566, angleDeg: 90 },
      { id: 'rec1', kind: 'receptor', x: 700, y: 470, angleDeg: 0, targetDoorId: 'd_light', puzzleId: 'light_test' },
    ],
    symbolPillars: [
      { id: 'sp_a', x: 870, y: 554, symbolIndex: 1, expectedOrder: 1, puzzleId: 'g1', targetDoorId: 'd_sym' },
      { id: 'sp_b', x: 920, y: 554, symbolIndex: 0, expectedOrder: 0, puzzleId: 'g1', targetDoorId: 'd_sym' },
      { id: 'sp_c', x: 970, y: 554, symbolIndex: 2, expectedOrder: 2, puzzleId: 'g1', targetDoorId: 'd_sym' },
    ],
  });

  const sim = createSimulation(lvl, makeBaseConfig());

  // 1) Lever opens timed door, which closes automatically after durationSec
  sim.player.x = 185;
  sim.player.y = 600 - sim.player.h;
  stepSimulation(sim, idleInput({ interactJustPressed: true }), 1 / 60);
  const timedDoor = sim.doors.find((d) => d.id === 'd_timed')!;
  assert.equal(timedDoor.open, true, 'Pulling lever must open linked timed door');
  for (let i = 0; i < 40; i++) stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(timedDoor.open, false, 'Timed door must close automatically when timer expires');

  // 2) Push block onto pressure plate opens plate door
  sim.player.x = 320;
  sim.player.y = 600 - sim.player.h;
  sim.player.onGround = true;
  for (let i = 0; i < 60 && sim.pushBlocks[0].x < 428; i++) {
    stepSimulation(sim, idleInput({ right: true }), 1 / 60);
  }
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.ok(sim.pushBlocks[0].x >= 416, 'Player must be able to push stone block onto plate');
  assert.equal(sim.pressurePlates[0].pressed, true, 'Push block must depress pressure plate');
  assert.equal(sim.doors.find((d) => d.id === 'd_plate')!.open, true, 'Pressure plate must unlock linked door');

  // 3) Light Reflection Mirror rotation (90° -> 135° reflects right-moving beam UP to receptor -> unlocks door!)
  assert.equal(sim.doors.find((d) => d.id === 'd_light')!.open, false, 'Light door starts locked');
  sim.player.x = 690;
  sim.player.y = 600 - sim.player.h;
  stepSimulation(sim, idleInput({ interactJustPressed: true }), 1 / 60);
  assert.equal(sim.lightNodes[1].angleDeg, 135, 'Mirror should rotate 45° to 135°');
  assert.equal(sim.lightNodes[2].energized, true, 'Reflected beam must energize overhead receptor');
  assert.equal(sim.doors.find((d) => d.id === 'd_light')!.open, true, 'Energized receptor must unlock light puzzle door');

  // 4) Symbol Combination Puzzle: wrong order resets; correct order (0 -> 1 -> 2) solves & opens door
  sim.player.x = 870; // pillar with expectedOrder 1 (wrong first hit!)
  stepSimulation(sim, idleInput({ interactJustPressed: true }), 1 / 60);
  assert.equal(sim.symbolPillars[0].activated, false, 'Hitting out-of-order symbol pillar must fail & reset');
  assert.ok(sim.symbolPillars[0].flashErrorTimer > 0, 'Wrong symbol pillar must flash error feedback');

  // Correct sequence: sp_b (0) -> sp_a (1) -> sp_c (2)
  sim.player.x = 920;
  stepSimulation(sim, idleInput({ interactJustPressed: true }), 1 / 60);
  sim.symbolPillars.forEach((sp) => (sp.cooldown = 0));
  sim.player.x = 870;
  stepSimulation(sim, idleInput({ interactJustPressed: true }), 1 / 60);
  sim.symbolPillars.forEach((sp) => (sp.cooldown = 0));
  sim.player.x = 970;
  stepSimulation(sim, idleInput({ interactJustPressed: true }), 1 / 60);
  assert.equal(sim.doors.find((d) => d.id === 'd_sym')!.open, true, 'Solving symbol combination must open linked door');

  // 5) Elevator carries player upward when stepped on
  const elev = sim.platforms.find((p) => p.id === 'elev1')!;
  const startElevY = elev.y;
  sim.player.x = elev.x + 20;
  sim.player.y = elev.y - sim.player.h;
  sim.player.onGround = true;
  for (let i = 0; i < 30; i++) stepSimulation(sim, idleInput(), 1 / 60);
  assert.ok(elev.y < startElevY - 30, 'Elevator must rise when player stands on it');
});

test('5. Boss AI Evolution: Guard deflection, Heavy/Barrel Guard Shatter -> Stunned crit window, Weakness & Unique Relic', () => {
  const lvl10 = getLevel(10);
  const sim = createSimulation(lvl10, makeBaseConfig({ weaponId: 'flame_sword' }));
  const boss = sim.boss!;
  assert.ok(boss, 'Level 10 must have Forest Warden boss');
  assert.equal(boss.weakness, 'fire', 'Forest Warden must have fire tactical weakness');
  assert.ok(boss.uniqueRewardRelic, 'Boss must carry a unique reward relic');

  // Basic frontal strike while guarding is deflected (with Shadow Sword, non-weakness)
  sim.player.weaponId = 'shadow_sword';
  boss.state = 'guard';
  boss.guardTimer = 2.0;
  boss.facing = -1;
  sim.player.x = boss.x - 42;
  sim.player.y = boss.floorY - sim.player.h;
  sim.player.facing = 1;
  const hpBefore = boss.hp;
  stepSimulation(sim, idleInput({ attackJustPressed: true }), 1 / 60);
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(boss.hp, hpBefore, 'Basic frontal strike must be deflected by Boss Guard');
  assert.equal(boss.state, 'guard', 'Boss remains guarding after basic frontal hit');

  // Heavy attack shatters Boss Guard -> transitions to Stunned + crit window + deals damage!
  sim.player.attack.cooldown = 0;
  sim.player.attack.timer = 0;
  stepSimulation(sim, idleInput({ heavyJustPressed: true }), 1 / 60);
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(boss.state, 'stunned', 'Heavy attack must shatter Boss Guard into stunned state');
  assert.ok(boss.hp < hpBefore, 'Shattering guard must inflict damage');

  // Arena explosive barrel also damages & stuns boss when detonated nearby
  const barrel = sim.breakables.find((b) => b.kind === 'explosive_barrel')!;
  assert.ok(barrel, 'Boss arena must contain explosive barrel environmental interaction');
  sim.hitstopTimer = 0;
  boss.hp = boss.maxHp;
  boss.x = barrel.x + 28;
  boss.state = 'guard';
  boss.invulnTimer = 0;
  const hpBeforeBarrel = boss.hp;
  sim.player.x = barrel.x - 32;
  sim.player.y = boss.floorY - sim.player.h;
  sim.player.facing = 1;
  sim.player.attack.cooldown = 0;
  sim.player.attack.timer = 0;
  stepSimulation(sim, idleInput({ attackJustPressed: true }), 1 / 60);
  stepSimulation(sim, idleInput(), 1 / 60);
  assert.equal(barrel.broken, true, 'Arena barrel must detonate');
  assert.equal(boss.state, 'stunned', 'Barrel explosion must shatter boss guard and stun boss');
  assert.ok(boss.hp < hpBeforeBarrel, 'Barrel explosion must damage boss');
});

test('6. Campaign Secret Locations, Optional Mini-Bosses, and New Game+ Progression & Save Compatibility', () => {
  // Verify secret chambers, breakable walls, puzzles & optional mini-bosses exist across campaign worlds
  const lvl3 = getLevel(3);
  const lvl11 = getLevel(11);
  const lvl31 = getLevel(31);
  assert.ok(lvl3.enemies.some((e) => e.isMiniBoss), 'Level 3 must include an optional mini-boss');
  assert.ok((lvl11.lightNodes?.length ?? 0) >= 3, 'World 2 odd level must include Light Reflection puzzle');
  assert.ok((lvl31.symbolPillars?.length ?? 0) >= 3, 'World 4 odd level must include Symbol Combination puzzle');

  // Mini-boss defeat rewards extra gem + coins & tracks miniBossesDefeatedThisRun
  const simMb = createSimulation(lvl3, makeBaseConfig({ weaponId: 'legendary_shadow_blade', weaponLevel: 5 }));
  const mb = simMb.enemies.find((e) => e.isMiniBoss)!;
  mb.hp = 10;
  simMb.player.x = mb.x - 28;
  simMb.player.y = mb.y;
  simMb.player.facing = 1;
  stepSimulation(simMb, idleInput({ heavyJustPressed: true }), 1 / 60);
  stepSimulation(simMb, idleInput(), 1 / 60);
  assert.equal(mb.dead, true, 'Optional mini-boss should be defeatable');
  assert.equal(simMb.miniBossesDefeatedThisRun.size, 1, 'miniBossesDefeatedThisRun must track defeated mini-boss');

  // New Game+ unlocks after clearing Level 50, preserves weapons/skins/abilities, scales enemies & adds extra NG+ gems/enemies
  let save = createDefaultSave();
  assert.equal(isNewGamePlusUnlocked(save), false, 'NG+ starts locked');
  save.ownedWeapons = ['shadow_sword', 'flame_sword'];
  save.equippedWeapon = 'flame_sword';
  save.ownedSkins = ['lantern_wanderer', 'crimson_ronin'];

  const victory50 = recordLevelVictory(save, 50, 48, 6, 6, true, true, {
    gemsCollected: 2,
    damageTaken: 0,
    abilitiesUsed: 1,
    secretsFoundCount: 1,
  });
  save = victory50.nextSave;
  assert.equal(isNewGamePlusUnlocked(save), true, 'Clearing Level 50 must unlock New Game+');
  assert.deepEqual(save.ownedWeapons, ['shadow_sword', 'flame_sword'], 'Weapons must be preserved');

  const ngRes = toggleNewGamePlusMode(save, true);
  assert.equal(ngRes.success, true, 'toggleNewGamePlusMode should succeed when unlocked');
  save = ngRes.nextSave;
  assert.equal(save.ngPlusActive, true, 'toggleNewGamePlusMode activates NG+');
  assert.equal(save.ngPlusCycle, 1, 'First NG+ cycle should be 1');

  const baseLvl10 = getLevel(10);
  const ngLvl10 = applyNewGamePlusModifiers(baseLvl10, 1);
  assert.ok(ngLvl10.boss!.maxHp > baseLvl10.boss!.maxHp, 'NG+ must increase boss max HP');
  assert.ok((ngLvl10.gems?.length ?? 0) > (baseLvl10.gems?.length ?? 0), 'NG+ must add exclusive NG+ Shadow Gem');

  // Legacy v6 save compatibility (missing v7 fields)
  const legacyRaw = { ...createDefaultSave(), totalCoins: 420, unlockedLevel: 14 } as Record<string, unknown>;
  delete legacyRaw.ngPlusUnlocked;
  delete legacyRaw.ngPlusActive;
  delete legacyRaw.puzzlesSolved;
  const migrated = sanitizeSaveData(legacyRaw);
  assert.equal(migrated.totalCoins, 420);
  assert.equal(migrated.unlockedLevel, 14);
  assert.equal(migrated.saveVersion, 5);
  assert.equal(migrated.ngPlusUnlocked, false);
  assert.deepEqual(migrated.puzzlesSolved, []);
});

test('7. Performance Benchmark: 600 ticks on enriched v7 level complete fast with bounded pools', () => {
  const lvl = getLevel(31);
  const sim = createSimulation(lvl, makeBaseConfig());
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) {
    stepSimulation(sim, idleInput({ right: i % 120 < 80, jumpJustPressed: i % 90 === 0 }), 1 / 60);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 800, `600 simulation ticks should run well under 800ms (actual: ${elapsedMs.toFixed(1)}ms)`);
  assert.ok(sim.particles.length <= 240, 'Particle pool must remain bounded');
  assert.ok(sim.noisePulses.length <= 20, 'Noise pulse pool must remain bounded');
});
