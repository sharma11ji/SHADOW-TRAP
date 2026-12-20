import test from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, ACHIEVEMENTS, BOSS_LEVELS, SKINS, TOTAL_LEVELS, UPGRADES, WORLDS } from './constants';
import { evaluateDailyChallengeSuccess, getDailyChallengesForDate } from './daily';
import { buildHudSnapshot, buildRunSnapshot, createSimulation, stepSimulation } from './engine';
import { getLevel } from './levels';
import {
  claimAchievementReward,
  computeLevelStars,
  createDefaultSave,
  exportSaveCode,
  getTotalStars,
  importSaveCode,
  purchaseOrEquipSkin,
  purchaseUpgrade,
  recordDailyChallengeCompletion,
  recordLevelVictory,
  unlockOrEquipAbility,
} from './storage';
import type { InputState } from './types';

const IDLE_INPUT: InputState = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  dashJustPressed: false,
  specialJustPressed: false,
  cycleSpecialJustPressed: false,
};

test('all 50 levels across 5 worlds are structurally distinct with safe spawns, gems, jump pads, and 5 World Bosses', () => {
  const seenTitles = new Set<string>();
  const seenSignatures = new Set<string>();
  let totalGems = 0;
  let totalJumpPads = 0;

  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const lvl = getLevel(n);
    assert.equal(lvl.number, n);
    assert.ok(lvl.title.length > 0, `Level ${n} should have a title`);
    seenTitles.add(lvl.title);

    const isBossLevel = (BOSS_LEVELS as readonly number[]).includes(n);
    if (isBossLevel) {
      assert.ok(lvl.boss, `Boss Level ${n} must define a World Boss`);
      assert.ok(lvl.boss!.title.length > 0, `Boss Level ${n} must define a boss title`);
    } else {
      assert.ok(lvl.keys.length >= 1, `Standard Level ${n} should have at least 1 key`);
      assert.ok(lvl.hiddenWalls.length >= 1, `Standard Level ${n} should have at least 1 hidden wall`);
    }

    assert.ok(lvl.coins.length >= 4, `Level ${n} should have collectible coins`);
    assert.ok((lvl.gems?.length ?? 0) >= 1, `Level ${n} should have collectible Shadow Gems`);
    assert.ok((lvl.jumpPads?.length ?? 0) >= 1, `Level ${n} should have interactive Jump Pads`);
    totalGems += lvl.gems?.length ?? 0;
    totalJumpPads += lvl.jumpPads?.length ?? 0;

    assert.ok(lvl.checkpoints.length >= 1, `Level ${n} should have a checkpoint`);
    assert.ok(lvl.exitGate.x > lvl.spawnX + 600, `Level ${n} exit gate should be ahead of spawn`);

    const spawnPlat = lvl.platforms.find(
      (p) => p.x <= lvl.spawnX && p.x + p.w >= lvl.spawnX + 180 && p.y >= lvl.spawnY,
    );
    assert.ok(spawnPlat, `Level ${n} must have a wide safe spawn platform`);

    const geomSig = `${lvl.worldId}|${lvl.archetype}|${lvl.width}|${lvl.platforms.length}|${lvl.enemies
      .map((e) => e.kind)
      .join(',')}|${lvl.boss?.kind ?? 'none'}`;
    seenSignatures.add(geomSig);
  }

  assert.equal(seenTitles.size, TOTAL_LEVELS, 'All 50 levels should have unique names');
  assert.ok(seenSignatures.size >= 45, `Expected highly distinct stage layouts, got ${seenSignatures.size}`);
  assert.equal(WORLDS.length, 5, 'Should define exactly 5 worlds');
  assert.ok(totalGems >= 50, `Expected Shadow Gems across all 50 levels, got ${totalGems}`);
  assert.ok(totalJumpPads >= 50, `Expected Jump Pads across all 50 levels, got ${totalJumpPads}`);
  assert.ok((getLevel(50).boss?.maxHp ?? 0) >= 9, 'Final Boss Eclipse Overlord should have at least 9 HP for 3 phases');
});

test('player survives idle at spawn for 4 seconds without dying or spawning Shadow Copy prematurely', () => {
  const sim = createSimulation(getLevel(1));
  for (let i = 0; i < 240; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }
  assert.equal(sim.phase, 'playing');
  assert.equal(sim.player.hearts, 3);
  assert.equal(sim.player.onGround, true);
  assert.equal(sim.shadow.active, false, 'Shadow Copy waits until player moves');
});

test('player runs, jumps with variable height cut, double-jumps in mid-air, and wall-jumps cleanly', () => {
  const sim = createSimulation(getLevel(2));
  for (let i = 0; i < 20; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.player.onGround, true);
  assert.equal(sim.player.airJumpsLeft, 1, 'Double jump should be ready on ground');

  const startX = sim.player.x;
  for (let i = 0; i < 18; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, right: true }, 1 / 60);
  }
  assert.ok(sim.player.x > startX + 40, 'Player should move right');

  // Ground jump
  stepSimulation(sim, { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true }, 1 / 60);
  assert.ok(sim.player.vy < -500, 'Jump should impart strong upward velocity');
  const peakVy = sim.player.vy;

  // Variable jump height cut
  stepSimulation(sim, { ...IDLE_INPUT, jumpJustReleased: true }, 1 / 60);
  assert.ok(sim.player.vy > peakVy * 0.65, 'Releasing jump early should cut upward velocity');

  // Let player rise/fall briefly off ground, then execute Double Jump
  for (let i = 0; i < 12; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.player.onGround, false);
  stepSimulation(sim, { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true }, 1 / 60);
  assert.equal(sim.player.airJumpsLeft, 0, 'Double jump should consume air jump');
  assert.ok(sim.player.vy < -480, 'Double jump should launch player upward mid-air');
  assert.ok(
    sim.events.some((e) => e.type === 'double_jump'),
    'Double jump should emit double_jump audio event',
  );

  // Wall cling & wall jump (also restores air jump)
  sim.player.x = 792 - sim.player.w - 1;
  sim.player.y = 460;
  sim.player.onGround = false;
  sim.player.vx = 100;
  sim.player.vy = 180;
  stepSimulation(sim, { ...IDLE_INPUT, right: true }, 1 / 60);
  assert.equal(sim.player.onWallDir, 1, 'Player pressing against right wall should detect wall cling');
  stepSimulation(sim, { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true }, 1 / 60);
  assert.ok(sim.player.vx < -250, 'Wall jump should kick player left off right wall');
  assert.ok(sim.player.vy < -500, 'Wall jump should launch player upward');
  assert.equal(sim.player.airJumpsLeft, 1, 'Wall jump should restore double jump');
});

test('Shadow Dash creates afterimages, respects Dash Mastery upgrade, and Crouch/Slide lowers hitbox', () => {
  const baseSim = createSimulation(getLevel(1));
  for (let i = 0; i < 15; i++) stepSimulation(baseSim, IDLE_INPUT, 1 / 60);

  // Shadow Dash right
  const beforeDashX = baseSim.player.x;
  stepSimulation(baseSim, { ...IDLE_INPUT, right: true, dashJustPressed: true }, 1 / 60);
  assert.ok(baseSim.player.dashTimer > 0, 'Dash should activate dashTimer');
  assert.ok(baseSim.player.dashCooldown > 0, 'Dash should trigger cooldown');
  assert.ok(baseSim.events.some((e) => e.type === 'dash'), 'Dash should emit dash event');
  for (let i = 0; i < 8; i++) stepSimulation(baseSim, { ...IDLE_INPUT, right: true }, 1 / 60);
  assert.ok(baseSim.player.x > beforeDashX + 70, 'Dash should rapidly propel player forward');
  assert.ok(
    baseSim.dashGhosts.some((g) => g.active),
    'Shadow Dash should leave glowing afterimage ghosts',
  );

  // Dash Mastery upgrade reduces cooldown
  const upgradedSim = createSimulation(getLevel(1), {
    upgrades: {
      dash_mastery: 3,
      shield_fortitude: 0,
      phantom_veil: 0,
      chrono_warp: 0,
      vitality_core: 0,
      treasure_magnet: 0,
    },
  });
  assert.ok(
    upgradedSim.player.dashMaxCooldown < baseSim.player.dashMaxCooldown - 0.5,
    'Dash Mastery Lv3 should substantially reduce dash cooldown',
  );

  // Crouch/Slide lowers hitbox height to 24px and recovers cleanly when released
  const slideSim = createSimulation(getLevel(1));
  for (let i = 0; i < 15; i++) stepSimulation(slideSim, IDLE_INPUT, 1 / 60);
  for (let i = 0; i < 10; i++) stepSimulation(slideSim, { ...IDLE_INPUT, right: true }, 1 / 60);
  stepSimulation(slideSim, { ...IDLE_INPUT, right: true, down: true }, 1 / 60);
  assert.equal(slideSim.player.isSliding, true, 'Holding down while moving should trigger Slide');
  assert.equal(slideSim.player.h, 24, 'Sliding should lower player hitbox height to 24px');
  for (let i = 0; i < 40; i++) stepSimulation(slideSim, IDLE_INPUT, 1 / 60);
  assert.equal(slideSim.player.isSliding, false, 'Player should exit slide automatically');
  assert.equal(slideSim.player.h, 42, 'Player hitbox height should return to 42px');
});

test('Interactive Jump Pads bounce player skyward and Shadow Gems collect cleanly', () => {
  const lvl = getLevel(1);
  const sim = createSimulation(lvl);
  assert.ok(sim.jumpPads.length >= 1, 'Level 1 should have a Jump Pad');

  const pad = sim.jumpPads[0];
  sim.player.x = pad.x + 4;
  sim.player.y = pad.y - sim.player.h + 2;
  sim.player.vy = 120;
  sim.player.airJumpsLeft = 0;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);

  assert.ok(sim.player.vy <= -680, 'Jump Pad should launch player upward with strong velocity');
  assert.equal(sim.player.airJumpsLeft, 1, 'Jump Pad should refresh air jump');
  assert.ok(sim.events.some((e) => e.type === 'spring_pad'), 'Jump Pad should emit spring_pad event');

  // Collect Shadow Gem
  const gem = lvl.gems![0];
  sim.player.x = gem.x - sim.player.w * 0.5;
  sim.player.y = gem.y - sim.player.h * 0.5;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.gemsCollected.size, 1, 'Touching a Shadow Gem should collect it');
  assert.ok(sim.events.some((e) => e.type === 'gem'), 'Gem pickup should emit gem event');
});

test('Special Abilities (Shadow Shield, Shadow Veil Invisibility, Time Slow) and Q-cycling work accurately', () => {
  const lvl = getLevel(1);
  const sim = createSimulation(lvl, {
    unlockedAbilities: ['double_jump', 'shadow_dash', 'shadow_shield', 'invisibility', 'time_slow'],
    equippedSpecial: 'shadow_shield',
    upgrades: {
      dash_mastery: 0,
      shield_fortitude: 2,
      phantom_veil: 2,
      chrono_warp: 2,
      vitality_core: 1,
      treasure_magnet: 0,
    },
  });

  // Vitality Core Lv1 grants +1 Max Heart (4 total)
  assert.equal(sim.player.maxHearts, 4);

  // Activate Shadow Shield
  stepSimulation(sim, { ...IDLE_INPUT, specialJustPressed: true }, 1 / 60);
  assert.ok(sim.player.shieldCharges >= 2, 'Upgraded Shadow Shield should grant multiple charges');
  assert.ok(sim.events.some((e) => e.type === 'shield_activate'));

  // Take hazard hit while shielded -> absorbs hit without losing hearts
  const startHearts = sim.player.hearts;
  const startCharges = sim.player.shieldCharges;
  const trap = sim.traps[0];
  sim.player.x = trap.x + 4;
  sim.player.y = trap.y - 4;
  trap.state = 'active';
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.player.hearts, startHearts, 'Shadow Shield should absorb hit without losing Hearts');
  assert.equal(sim.player.shieldCharges, startCharges - 1, 'Shadow Shield should spend 1 charge');

  // Cycle special to Invisibility and activate
  sim.hitstopTimer = 0;
  sim.player.specialCooldown = 0;
  stepSimulation(sim, { ...IDLE_INPUT, cycleSpecialJustPressed: true }, 1 / 60);
  assert.equal(sim.player.equippedSpecial, 'invisibility');
  stepSimulation(sim, { ...IDLE_INPUT, specialJustPressed: true }, 1 / 60);
  assert.ok(sim.player.invisTimer > 3.0, 'Shadow Veil should activate invisibility');

  // Cycle special to Time Slow and activate
  sim.player.specialCooldown = 0;
  stepSimulation(sim, { ...IDLE_INPUT, cycleSpecialJustPressed: true }, 1 / 60);
  assert.equal(sim.player.equippedSpecial, 'time_slow');
  stepSimulation(sim, { ...IDLE_INPUT, specialJustPressed: true }, 1 / 60);
  assert.ok(sim.player.timeSlowTimer > 3.0, 'Time Slow should activate');
  assert.ok(sim.worldTimeScale < 0.5, 'Time Slow should reduce worldTimeScale below 0.5');
});

test('Intelligent Shadow Enemy AI detects player, chases, jumps to reach elevated player, and loses lock on invisible player', () => {
  const lvl = getLevel(1);
  const sim = createSimulation(lvl, {
    unlockedAbilities: ['double_jump', 'shadow_dash', 'invisibility'],
    equippedSpecial: 'invisibility',
  });
  const prowler = sim.enemies.find((e) => e.kind === 'prowler')!;
  assert.ok(prowler, 'Level 1 should include a Prowler enemy');

  // Position player ahead and slightly higher within detection radius
  sim.player.x = prowler.x + 110;
  sim.player.y = prowler.y - 52;
  sim.player.onGround = true;
  let chased = false;
  let jumped = false;
  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
    if (prowler.state === 'chase') chased = true;
    if (prowler.vy < -200) jumped = true;
  }
  assert.equal(chased, true, 'Prowler should switch from patrol to chase on detecting player');
  assert.equal(jumped, true, 'Chasing Prowler should leap when player is elevated');

  // Activate invisibility -> enemy drops chase back to patrol
  sim.player.invisTimer = 3.0;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(prowler.state, 'patrol', 'Enemy AI should lose lock and return to patrol when player turns invisible');
});

test('Shadow Copy records player path, awakens after delay, and catches stationary player', () => {
  const lvl = getLevel(1);
  const sim = createSimulation(lvl);
  for (let i = 0; i < 15; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);

  for (let i = 0; i < 30; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, right: true }, 1 / 60);
  }
  assert.ok(sim.shadow.trail.length > 5, 'Shadow Copy should record movement samples');

  let shadowAwakened = false;
  let caughtPlayer = false;
  for (let i = 0; i < 280; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
    if (sim.shadow.active) shadowAwakened = true;
    if (sim.player.hearts < 3) {
      caughtPlayer = true;
      break;
    }
  }
  assert.equal(shadowAwakened, true, 'Shadow Copy should awaken after delay');
  assert.equal(caughtPlayer, true, 'Shadow Copy should damage player on contact');
  assert.equal(sim.defeatReason, 'Caught by your Shadow Copy');
});

test('hidden wall reveals, key unlocks gate, and Victory Ascension animation completes to victory', () => {
  const lvl = getLevel(1);
  const sim = createSimulation(lvl);
  assert.equal(sim.gateUnlocked, false);

  const hw = lvl.hiddenWalls[0];
  sim.player.x = hw.x - 10;
  sim.player.y = hw.y + 10;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.hiddenWalls[0].revealed, true, 'Hidden wall should reveal when approached');

  const key = lvl.keys[0];
  sim.player.x = key.x - 10;
  sim.player.y = key.y - 10;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.keysCollected.size, 1);
  assert.equal(sim.gateUnlocked, true, 'Collecting all keys should unlock Exit Gate');

  sim.player.x = lvl.exitGate.x + 18;
  sim.player.y = lvl.exitGate.y + 30;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.player.animState, 'ascending', 'Entering gate should play Victory Ascension animation');

  for (let i = 0; i < 65; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }
  assert.equal(sim.phase, 'victory', 'Reaching unlocked Exit Gate should win level after ascension animation');
});

test('losing all hearts plays Death Dissolve animation and triggers Game Over', () => {
  const lvl = getLevel(1);
  const sim = createSimulation(lvl);
  const cp = lvl.checkpoints[0];

  sim.player.x = cp.x - 10;
  sim.player.y = cp.y - sim.player.h;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.equal(sim.checkpointsActivated.size, 1);
  assert.ok(Math.abs(sim.respawnX - (cp.x - sim.player.w * 0.5)) < 1);

  for (let drop = 0; drop < 3; drop++) {
    sim.player.invulnTimer = 0;
    sim.hitstopTimer = 0;
    sim.player.y = lvl.height + 100;
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }
  assert.equal(sim.player.animState, 'dying', 'Final hit should trigger Death Dissolve animation');

  for (let i = 0; i < 60; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }
  assert.equal(sim.player.hearts, 0);
  assert.equal(sim.phase, 'gameover');
});

test('Boss Fights show Cinematic Intro Banner, escalate phases (including Phase 3 on Eclipse Overlord), and unlock Exit Gate', () => {
  // Test World 1 Boss (Level 10)
  const bossLvl = getLevel(10);
  const sim = createSimulation(bossLvl);
  assert.ok(sim.boss, 'Level 10 should spawn Forest Warden Boss');
  assert.equal(sim.gateUnlocked, false, 'Boss arena Exit Gate must stay locked while Boss lives');

  const boss = sim.boss!;
  for (const k of bossLvl.keys) {
    sim.player.x = k.x - 10;
    sim.player.y = k.y - 10;
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }
  assert.equal(sim.gateUnlocked, false, 'Gate must remain locked even with key while Boss lives');

  // Step into arena -> triggers Cinematic Boss Intro Banner
  sim.player.x = boss.arenaMinX + 80;
  sim.player.y = boss.floorY - sim.player.h;
  stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.ok(boss.introBannerTimer > 1.5, 'Entering Boss arena should trigger Cinematic Intro Banner');
  assert.ok(buildHudSnapshot(sim).bossIntroTimer > 0, 'HUD snapshot should expose bossIntroTimer');

  // Wait for intro to finish
  for (let i = 0; i < 140; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.notEqual(boss.state, 'intro', 'Boss should awaken once cinematic intro concludes');

  // Defeat boss via Golden Seal
  while (boss.hp > 0) {
    boss.state = 'vulnerable';
    boss.stateTimer = 3.0;
    boss.invulnTimer = 0;
    boss.sealActive = true;
    boss.sealX = boss.arenaMinX + 120;
    boss.sealY = boss.floorY;
    sim.player.x = boss.sealX - sim.player.w * 0.5;
    sim.player.y = boss.sealY - sim.player.h;
    sim.hitstopTimer = 0;
    stepSimulation(sim, IDLE_INPUT, 1 / 60);
  }
  assert.equal(boss.state, 'defeated');
  assert.equal(sim.gateUnlocked, true);

  // Test Final Boss (Level 50) reaches Phase 3 at low HP
  const finalSim = createSimulation(getLevel(50));
  const overlord = finalSim.boss!;
  overlord.hp = 3;
  overlord.state = 'vulnerable';
  overlord.stateTimer = 3.0;
  overlord.invulnTimer = 0;
  overlord.sealActive = true;
  overlord.sealX = overlord.arenaMinX + 120;
  overlord.sealY = overlord.floorY;
  finalSim.player.x = overlord.sealX - finalSim.player.w * 0.5;
  finalSim.player.y = overlord.sealY - finalSim.player.h;
  stepSimulation(finalSim, IDLE_INPUT, 1 / 60);
  assert.equal(overlord.phase, 3, 'Eclipse Overlord should enter Phase 3 at <= 35% HP');
});

test('3 specialized Shadow Monsters (stalker, crusher, splitter) exist across levels and execute AI states', () => {
  const foundKinds = new Set<string>();
  let stalkerLvl = 0;
  let crusherLvl = 0;
  let splitterLvl = 0;

  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const lvl = getLevel(n);
    for (const e of lvl.enemies) {
      foundKinds.add(e.kind);
      if (e.kind === 'stalker' && !stalkerLvl) stalkerLvl = n;
      if (e.kind === 'crusher' && !crusherLvl) crusherLvl = n;
      if (e.kind === 'splitter' && !splitterLvl) splitterLvl = n;
    }
  }

  assert.ok(foundKinds.has('stalker'), 'Stalker monster must appear in campaign');
  assert.ok(foundKinds.has('crusher'), 'Crusher monster must appear in campaign');
  assert.ok(foundKinds.has('splitter'), 'Splitter monster must appear in campaign');

  const simStalker = createSimulation(getLevel(stalkerLvl));
  const stalker = simStalker.enemies.find((e) => e.kind === 'stalker')!;
  simStalker.player.x = stalker.x - 140;
  simStalker.player.y = stalker.y;
  let sawStalkerTelegraph = false;
  for (let i = 0; i < 60; i++) {
    stepSimulation(simStalker, IDLE_INPUT, 1 / 60);
    if (stalker.state === 'telegraph' || stalker.state === 'recover') {
      sawStalkerTelegraph = true;
      break;
    }
  }
  assert.equal(sawStalkerTelegraph, true, 'Umbral Stalker should telegraph and blink toward nearby player');

  const simCrusher = createSimulation(getLevel(crusherLvl));
  const crusher = simCrusher.enemies.find((e) => e.kind === 'crusher')!;
  simCrusher.player.x = crusher.x;
  simCrusher.player.y = (crusher.floorY ?? 624) - simCrusher.player.h;
  stepSimulation(simCrusher, IDLE_INPUT, 1 / 60);
  assert.equal(crusher.state, 'telegraph', 'Gloom Crusher should tremble/telegraph above player');
});

test('Progression: Stars, XP & Level-Up, Progressive Abilities, Upgrade Shop, Achievements, and 8 Characters', () => {
  assert.equal(SKINS.length, 8);
  assert.equal(ABILITIES.length, 5);
  assert.equal(UPGRADES.length, 6);
  assert.equal(ACHIEVEMENTS.length, 28);

  // Star rating calculation
  assert.equal(computeLevelStars(10, 10, 0, true, 20, false), 3);
  assert.equal(computeLevelStars(0, 10, 2, false, 90, false), 1);

  // Clear Level 1 & Level 2 -> unlocks Level 3 & auto-unlocks Shadow Shield ability + First Escape achievement
  let save = createDefaultSave();
  const r1 = recordLevelVictory(save, 1, 22, 10, 10, true, false, {
    gemsCollected: 2,
    damageTaken: 0,
    abilitiesUsed: 4,
    secretsFoundCount: 1,
  });
  save = r1.nextSave;
  assert.equal(r1.stars, 3);
  assert.ok(r1.xpEarned >= 100);
  assert.equal(getTotalStars(save), 3);
  assert.ok(save.unlockedAchievements.includes('first_escape'));

  // Claim Achievement Reward -> adds Coins & Gems
  const coinsBeforeClaim = save.totalCoins;
  const claimRes = claimAchievementReward(save, 'first_escape');
  assert.equal(claimRes.claimed, true);
  save = claimRes.nextSave;
  assert.ok(save.totalCoins > coinsBeforeClaim);

  // Reaching Level 3 unlocks Shadow Shield progressively
  const r2 = recordLevelVictory(save, 2, 25, 10, 10, false, false, { gemsCollected: 2 });
  save = r2.nextSave;
  assert.equal(save.unlockedLevel, 3);
  assert.ok(save.unlockedAbilities.includes('shadow_shield'), 'Reaching Level 3 should unlock Shadow Shield');
  assert.ok(r2.newlyUnlockedAbilities.includes('shadow_shield'));

  // Purchase Dash Mastery Upgrade from shop
  save = { ...save, totalCoins: 200, totalGems: 10 };
  const upgRes = purchaseUpgrade(save, 'dash_mastery');
  assert.equal(upgRes.success, true);
  save = upgRes.nextSave;
  assert.equal(save.upgrades.dash_mastery, 1);

  // Early-unlock & equip Time Slow from Upgrade Shop
  const abRes = unlockOrEquipAbility(save, 'time_slow');
  assert.equal(abRes.success, true);
  save = abRes.nextSave;
  assert.ok(save.unlockedAbilities.includes('time_slow'));
  assert.equal(save.equippedSpecial, 'time_slow');

  // Boss defeat grants +30 Coins, +3 Gems, and auto-unlocks Eclipse Knight
  const bossRes = recordLevelVictory(save, 10, 42, 10, 10, false, true, { gemsCollected: 1 });
  save = bossRes.nextSave;
  assert.ok(save.bossesDefeated.includes(10));
  assert.ok(save.ownedSkins.includes('eclipse_knight'));

  // Coin unlock test for Crimson Ronin
  const bought = purchaseOrEquipSkin({ ...save, totalCoins: 60 }, 'crimson_ronin');
  assert.equal(bought.success, true);
  assert.equal(bought.nextSave.selectedSkin, 'crimson_ronin');
});

test('Daily Challenges generate deterministically, evaluate victory criteria, and award bonus coins & gems', () => {
  const cA = getDailyChallengesForDate('2026-12-12', 12);
  const cB = getDailyChallengesForDate('2026-12-12', 12);
  assert.equal(cA.length, 3);
  assert.deepEqual(cA, cB, 'Daily challenges should be deterministic for the same date');

  const swiftChallenge = cA[0];
  const sim = createSimulation(getLevel(swiftChallenge.levelNumber), 'lantern_wanderer', swiftChallenge);
  sim.phase = 'victory';
  sim.elapsedTime = 18.5;
  const snap = buildRunSnapshot(sim, null);
  assert.equal(snap.dailyCompleted, true);
  assert.equal(snap.dailyRewardCoins, swiftChallenge.rewardCoins);
  assert.equal(evaluateDailyChallengeSuccess(swiftChallenge, snap), true);

  const save = createDefaultSave();
  const { nextSave, alreadyCompleted } = recordDailyChallengeCompletion(
    save,
    swiftChallenge.id,
    swiftChallenge.rewardCoins,
  );
  assert.equal(alreadyCompleted, false);
  assert.equal(nextSave.dailyStreak, 1);
  assert.equal(nextSave.totalCoins, swiftChallenge.rewardCoins);
  assert.equal(nextSave.totalGems, 2);
  assert.ok(nextSave.ownedSkins.includes('phantom_rogue'));
});

test('Save Progress System v4 exports, imports, migrates legacy v2/v3 saves safely, and recovers from corrupted data', async () => {
  const {
    migrateLegacySave,
    purchaseOrEquipWeapon,
    upgradeWeapon,
    getEffectiveWeaponDamage,
    purchaseSkillNode,
    isSkillNodeUnlocked,
    evaluateSecretMissions,
    claimSecretMissionReward,
  } = await import('./storage');

  let save = createDefaultSave();
  save = recordLevelVictory(save, 1, 20.1, 15, 15, true, false, { gemsCollected: 3 }).nextSave;
  save = recordLevelVictory(save, 10, 55.4, 20, 20, false, true, { gemsCollected: 2 }).nextSave;
  save = purchaseUpgrade({ ...save, totalCoins: 400, totalGems: 20 }, 'vitality_core').nextSave;

  // Buy & forge Dark Blade
  const buyW = purchaseOrEquipWeapon(save, 'dark_blade');
  assert.equal(buyW.success, true);
  save = buyW.nextSave;
  const dmg1 = getEffectiveWeaponDamage('dark_blade', 1);
  const upW = upgradeWeapon(save, 'dark_blade');
  assert.equal(upW.success, true);
  save = upW.nextSave;
  assert.ok(getEffectiveWeaponDamage('dark_blade', save.weaponLevels.dark_blade) > dmg1);

  // Skill Tree prerequisite enforcement
  assert.equal(isSkillNodeUnlocked(save, 'heavy_breaker'), false);
  const sk1 = purchaseSkillNode(save, 'combo_fury');
  assert.equal(sk1.success, true);
  save = sk1.nextSave;
  assert.equal(isSkillNodeUnlocked(save, 'heavy_breaker'), true);

  // Secret Mission completion & claim
  save = evaluateSecretMissions({
    ...save,
    stats: { ...save.stats, enemiesDefeated: 15 },
  });
  assert.ok(save.completedSecretMissions.includes('sm_first_blood'));
  const claimM = claimSecretMissionReward(save, 'sm_first_blood');
  assert.equal(claimM.claimed, true);
  save = claimM.nextSave;

  const code = exportSaveCode(save);
  assert.ok(code.length > 20);

  const restored = importSaveCode(code);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.save.unlockedLevel, save.unlockedLevel);
    assert.equal(restored.save.equippedWeapon, 'dark_blade');
    assert.equal(restored.save.skillTree.combo_fury, 1);
    assert.equal(restored.save.upgrades.vitality_core, 1);
    assert.deepEqual(restored.save.bossesDefeated, [10]);
  }

  // Legacy v2/v3 migration preserves progress and populates v3.0 defaults
  const legacyJson = JSON.stringify({
    saveVersion: 3,
    unlockedLevel: 18,
    totalCoins: 140,
    totalGems: 6,
    ownedSkins: ['lantern_wanderer', 'crimson_ronin'],
    selectedSkin: 'crimson_ronin',
    bossesDefeated: [10],
  });
  const migrated = migrateLegacySave(legacyJson);
  assert.equal(migrated.saveVersion, 5);
  assert.equal(migrated.unlockedLevel, 18);
  assert.equal(migrated.totalCoins, 140);
  assert.equal(migrated.equippedWeapon, 'shadow_sword');
  assert.ok(migrated.ownedWeapons.includes('shadow_sword'));

  // Corrupted input recovers gracefully
  const recovered = migrateLegacySave('{corrupted json!!!');
  assert.equal(recovered.saveVersion, 5);
  assert.equal(recovered.unlockedLevel, 1);
  assert.equal(importSaveCode('not-a-valid-save-code!!!').ok, false);
});

test('v3.0 Combat System: 3-hit combo, Heavy armor-break, Air Slash, Ground Slam, Charged Energy Wave, and Transformation 2.0', async () => {
  const { buildRunStatsDelta } = await import('./engine');
  const lvl = getLevel(1);
  const sim = createSimulation(lvl, { weaponId: 'shadow_sword', weaponLevel: 2 });
  for (let i = 0; i < 12; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);

  // Spawn a high-HP Armored Guardian directly in front of the player to test combo & armor break
  sim.enemies.push({
    id: 'test_guardian',
    kind: 'guardian',
    x: sim.player.x + 38,
    y: sim.player.y + 4,
    patrolMinX: sim.player.x - 100,
    patrolMaxX: sim.player.x + 200,
    hp: 160,
    maxHp: 160,
    dead: false,
    koTimer: 0,
    hitFlashTimer: 0,
    burnTimer: 0,
    vx: 0,
    vy: 0,
    facing: -1,
    baseY: sim.player.y + 4,
    state: 'defend',
    stateTimer: 1.5,
    animPhase: 0,
    aimX: 0,
    aimY: 0,
    blinkTargetX: 0,
    blinkTargetY: 0,
    alertTimer: 0,
    jumpCooldown: 0,
    dodgeCooldown: 0,
    cloaked: false,
    lastSeenPlayerX: sim.player.x,
    onGround: true,
  });

  // 1. Basic sword attack starts combo step 1, then chains into step 2
  stepSimulation(sim, { ...IDLE_INPUT, attackJustPressed: true, attackHeld: true }, 1 / 60);
  assert.equal(sim.player.attack.kind, 'basic_1');
  assert.ok(sim.events.some((e) => e.type === 'sword_swing'));

  for (let i = 0; i < 16; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  stepSimulation(sim, { ...IDLE_INPUT, attackJustPressed: true }, 1 / 60);
  assert.equal(sim.player.attack.kind, 'basic_2');

  // 2. Heavy Attack shatters Armored Guardian shield and deals strong damage
  for (let i = 0; i < 24; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  const guardian = sim.enemies.find((e) => e.id === 'test_guardian')!;
  guardian.dead = false;
  guardian.hp = 160;
  guardian.x = sim.player.x + 36;
  guardian.y = sim.player.y + 4;
  guardian.state = 'defend';
  guardian.stateTimer = 1.5;
  sim.hitstopTimer = 0;
  const hpBeforeHeavy = guardian.hp;
  stepSimulation(sim, { ...IDLE_INPUT, heavyJustPressed: true }, 1 / 60);
  assert.equal(sim.player.attack.kind, 'heavy');
  for (let i = 0; i < 8; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  assert.ok(guardian.hp < hpBeforeHeavy, 'Heavy Attack should break defense and damage Guardian');

  // 3. Charged Energy Wave fires a piercing projectile
  for (let i = 0; i < 30; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, attackHeld: true }, 1 / 60);
  }
  stepSimulation(sim, { ...IDLE_INPUT, attackHeld: false, attackJustReleased: true }, 1 / 60);
  assert.ok(
    sim.playerProjectiles.some((p) => p.active),
    'Releasing charged attack should launch a piercing energy wave projectile',
  );

  // 4. Ground Slam from mid-air
  sim.shadow.active = false;
  sim.shadow.elapsedMoving = 0;
  sim.hitstopTimer = 0;
  sim.player.animState = 'alive';
  sim.player.y -= 120;
  sim.player.onGround = false;
  sim.player.attack.cooldown = 0;
  sim.player.attack.timer = 0;
  stepSimulation(sim, { ...IDLE_INPUT, down: true, attackJustPressed: true }, 1 / 60);
  assert.equal(sim.player.slamActive, true, 'Down + Attack in air should trigger Ground Slam');

  // 5. Shadow Transformation 2.0 + Eclipse Finisher
  sim.shadow.active = false;
  sim.shadow.elapsedMoving = 0;
  sim.hitstopTimer = 0;
  sim.player.shadowEnergy = 100;
  sim.player.transformCooldown = 0;
  stepSimulation(sim, { ...IDLE_INPUT, transformJustPressed: true }, 1 / 60);
  assert.equal(sim.player.transformed, true, 'Pressing Transform at 100 energy should activate Shadow Form');
  assert.ok(sim.transformationsUsedThisRun >= 1);

  for (let i = 0; i < 28; i++) stepSimulation(sim, IDLE_INPUT, 1 / 60);
  sim.hitstopTimer = 0;
  stepSimulation(sim, { ...IDLE_INPUT, transformJustPressed: true }, 1 / 60);
  assert.equal(sim.player.attack.kind, 'eclipse_finisher', 'Pressing Transform again should unleash Eclipse Finisher');
  assert.ok(buildRunStatsDelta(sim).totalDamageDealt > 0);
});

test('v3.0 Enemies, Dynamic Environment (Breakables, Rune Switches, Weather), Survival, Time Attack, Shadow Challenges & Secret Boss Lv51', async () => {
  const { applyShadowChallengeModifiers, buildSurvivalArenaLevel } = await import('./levels');
  const { SECRET_BOSS_LEVEL, SHADOW_CHALLENGES, STORY_CHAPTERS, STORY_MEMORIES, WEAPONS } = await import('./v3data');
  const { isSecretBossUnlocked, recordSurvivalRun, recordTimeAttackClear, recordShadowChallengeCompletion } = await import('./storage');

  assert.equal(WEAPONS.length, 8);
  assert.equal(STORY_CHAPTERS.length, 5);
  assert.equal(STORY_MEMORIES.length, 5);
  assert.equal(SHADOW_CHALLENGES.length, 10);

  // Verify all 6 new v3.0 enemy classes, breakables, switches, and memory orbs exist across campaign
  const kinds = new Set<string>();
  let totalBreakables = 0;
  let totalSwitches = 0;
  let memoryOrbs = 0;
  for (let n = 1; n <= TOTAL_LEVELS; n++) {
    const lvl = getLevel(n);
    for (const e of lvl.enemies) kinds.add(e.kind);
    totalBreakables += lvl.breakables?.length ?? 0;
    totalSwitches += lvl.switches?.length ?? 0;
    if (lvl.memoryOrb) memoryOrbs++;
  }
  for (const k of ['hunter', 'archer', 'demon', 'guardian', 'assassin', 'elite_warrior']) {
    assert.ok(kinds.has(k), `Campaign should feature new v3.0 enemy class: ${k}`);
  }
  assert.ok(totalBreakables >= 30, 'Breakable objects should exist across levels');
  assert.ok(totalSwitches >= 10, 'Environmental rune switches should exist across levels');
  assert.equal(memoryOrbs, 5, 'All 5 Hidden Memory orbs should be placed in Levels 4/14/24/34/44');

  // Survival Mode arena spawns enemies and tracks survival waves
  const survLvl = buildSurvivalArenaLevel('forest');
  const survSim = createSimulation(survLvl, { gameMode: 'survival' });
  assert.equal(survSim.survivalWave, 1);
  assert.ok(survSim.enemies.length >= 2);
  // Clear all wave 1 enemies -> triggers Wave 2 spawn
  for (const e of survSim.enemies) {
    e.dead = true;
    e.hp = 0;
  }
  for (let i = 0; i < 110; i++) stepSimulation(survSim, IDLE_INPUT, 1 / 60);
  assert.ok(survSim.survivalWave >= 2, 'Clearing wave 1 should spawn Wave 2 in Survival Mode');

  // Shadow Challenge modifier enforcement (glass_cannon -> 1 max heart, no_double_jump -> 0 air jumps)
  const glassCh = SHADOW_CHALLENGES.find((c) => c.restriction === 'glass_cannon')!;
  const glassSim = createSimulation(
    applyShadowChallengeModifiers(getLevel(glassCh.levelNumber), glassCh),
    { gameMode: 'shadow_challenge', shadowChallenge: glassCh },
  );
  assert.equal(glassSim.player.maxHearts, 1);

  const noDjCh = SHADOW_CHALLENGES.find((c) => c.restriction === 'no_double_jump')!;
  const noDjSim = createSimulation(
    applyShadowChallengeModifiers(getLevel(noDjCh.levelNumber), noDjCh),
    { gameMode: 'shadow_challenge', shadowChallenge: noDjCh },
  );
  assert.equal(noDjSim.player.maxAirJumps, 0);

  // Secret Final Boss Level 51 ("The Ancient Architect")
  const secretBossLvl = getLevel(SECRET_BOSS_LEVEL);
  assert.equal(secretBossLvl.number, 51);
  assert.equal(secretBossLvl.boss?.kind, 'ancient_architect');
  assert.ok((secretBossLvl.switches?.length ?? 0) >= 2, 'Secret Boss arena should have strategic Rune Switches');

  let save = createDefaultSave();
  assert.equal(isSecretBossUnlocked(save), false);
  save = { ...save, bossesDefeated: [10, 20, 30, 40, 50] };
  assert.equal(isSecretBossUnlocked(save), true);

  // Victory on Level 51 unlocks True Alternate Ending, Dawnbreaker, and Void Sovereign
  const secretWin = recordLevelVictory(save, SECRET_BOSS_LEVEL, 64.2, 10, 10, false, true, {
    isSecretBoss: true,
  });
  assert.equal(secretWin.nextSave.secretBossDefeated, true);
  assert.equal(secretWin.nextSave.alternateEndingUnlocked, true);
  assert.ok(secretWin.nextSave.ownedWeapons.includes('dawnbreaker'));
  assert.ok(secretWin.nextSave.ownedSkins.includes('void_sovereign'));

  // Survival & Time Attack & Shadow Challenge save recorders
  const survRes = recordSurvivalRun(secretWin.nextSave, 5, 22, 10, 2);
  assert.equal(survRes.nextSave.survivalBestWave, 5);
  assert.ok(survRes.nextSave.ownedWeapons.includes('void_reaper'));

  const taRes = recordTimeAttackClear(survRes.nextSave, 1, 24.5, 'gold', [
    { t: 0, x: 100, y: 500, f: 1 },
    { t: 1, x: 240, y: 500, f: 1 },
  ]);
  assert.equal(taRes.newBestTime, true);
  assert.ok(taRes.nextSave.ghostReplays[1]);

  const scRes = recordShadowChallengeCompletion(taRes.nextSave, glassCh.id, glassCh.rewardCoins, glassCh.rewardGems);
  assert.equal(scRes.alreadyCompleted, false);
  assert.ok(scRes.nextSave.completedShadowChallenges.includes(glassCh.id));
});

