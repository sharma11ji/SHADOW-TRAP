import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateCloudConflict,
  fingerprintSave,
  mergeSaveData,
} from './cloudSync';
import {
  buildBossRaidLevel,
  buildPvpArenaLevel,
  compileCustomLevelToLevelDef,
  createBlankCustomLevel,
  createUndoRedo,
  PVP_ARENAS,
  pushUndoState,
  RAID_BOSS_CATALOG,
  redoState,
  undoState,
  validateCustomLevel,
} from './customLevels';
import { createDefaultSave } from './storage';
import {
  calculateEloDelta,
  computeAuthoritativePvpHit,
  computeServerGlobalEvents,
  generatePlayerCode,
  generateRoomCode,
  sanitizeChatText,
  sanitizeUsername,
  SlidingWindowLimiter,
  validateLeaderboardSubmission,
} from '../server/gameLogic';

describe('SHADOW TRAP 4.0 — Custom Level Creator & Multiplayer Arenas', () => {
  it('validates custom levels strictly and compiles valid drafts into playable LevelDef', () => {
    const blank = createBlankCustomLevel('Twilight Ruins', 'forest');
    const okRes = validateCustomLevel(blank.title, blank.editorData);
    assert.equal(okRes.valid, true);
    assert.equal(okRes.errors.length, 0);

    const compiled = compileCustomLevelToLevelDef(blank);
    assert.equal(compiled.title, 'Twilight Ruins');
    assert.equal(compiled.platforms.length, blank.editorData.platforms.length);
    assert.equal(compiled.exitGate.x, blank.editorData.exitX);

    // Invalid short title & missing platforms & exit on top of spawn
    const broken = structuredClone(blank.editorData);
    broken.platforms = [];
    broken.exitX = broken.spawnX;
    broken.exitY = broken.spawnY;
    const badRes = validateCustomLevel('Hi', broken);
    assert.equal(badRes.valid, false);
    assert.ok(badRes.errors.length >= 2);
  });

  it('supports deterministic Undo / Redo history with clean future truncation', () => {
    const base = createBlankCustomLevel('Undo Test');
    let stack = createUndoRedo(base.editorData);

    const step1 = structuredClone(base.editorData);
    step1.coins.push({ id: 'c_new', x: 500, y: 400 });
    stack = pushUndoState(stack, step1);

    const step2 = structuredClone(step1);
    step2.coins.push({ id: 'c_new_2', x: 560, y: 400 });
    stack = pushUndoState(stack, step2);

    assert.equal(stack.present.coins.length, base.editorData.coins.length + 2);
    stack = undoState(stack);
    assert.equal(stack.present.coins.length, base.editorData.coins.length + 1);
    stack = redoState(stack);
    assert.equal(stack.present.coins.length, base.editorData.coins.length + 2);
  });

  it('builds all 3 PvP Arenas and all 5 Multiplayer Raid Boss arenas cleanly', () => {
    assert.equal(PVP_ARENAS.length, 3);
    for (const arena of PVP_ARENAS) {
      const lvl = buildPvpArenaLevel(arena.id);
      assert.ok(lvl.platforms.length >= 5);
      assert.equal(lvl.archetype, 'pvp_arena');
    }

    assert.equal(RAID_BOSS_CATALOG.length, 5);
    for (const entry of RAID_BOSS_CATALOG) {
      const lvl = buildBossRaidLevel(entry.worldIndex);
      assert.equal(lvl.worldId, entry.worldId);
      assert.ok(lvl.platforms.length >= 4);
    }
  });
});

describe('SHADOW TRAP 4.0 — Cloud Save Conflict Safety & Smart Merge', () => {
  it('never silently overwrites a newer local save with older cloud data', () => {
    const olderCloud = {
      ...createDefaultSave(),
      unlockedLevel: 5,
      totalCoins: 120,
      lastSavedAt: '2026-12-01T10:00:00.000Z',
    };
    const newerLocal = {
      ...createDefaultSave(),
      unlockedLevel: 8,
      totalCoins: 420,
      lastSavedAt: '2026-12-10T10:00:00.000Z',
    };
    assert.equal(evaluateCloudConflict(newerLocal, olderCloud), 'push_local');

    // Divergent case: local is newer in timestamp, cloud has higher level -> MUST flag explicit conflict!
    const divergentCloud = {
      ...createDefaultSave(),
      unlockedLevel: 12,
      totalCoins: 100,
      lastSavedAt: '2026-12-01T10:00:00.000Z',
    };
    assert.equal(evaluateCloudConflict(newerLocal, divergentCloud), 'conflict');

    // Fresh local device pulls existing cloud progress cleanly
    const freshLocal = { ...createDefaultSave(), lastSavedAt: '2026-12-01T00:00:00.000Z' };
    assert.equal(evaluateCloudConflict(freshLocal, divergentCloud), 'pull_cloud');
  });

  it('non-destructively merges best progress across two devices', () => {
    const local = {
      ...createDefaultSave(),
      unlockedLevel: 9,
      totalCoins: 350,
      totalGems: 6,
      ownedWeapons: ['shadow_sword', 'dark_blade'] as const,
      completedLevels: {
        1: { bestTime: 22.5, coinsCollected: 10, totalCoins: 10, gemsCollected: 1, stars: 3 as const, secretFound: true },
      },
    };
    const cloud = {
      ...createDefaultSave(),
      unlockedLevel: 6,
      totalCoins: 200,
      totalGems: 14,
      ownedWeapons: ['shadow_sword', 'crystal_blade'] as const,
      completedLevels: {
        1: { bestTime: 19.2, coinsCollected: 8, totalCoins: 10, gemsCollected: 0, stars: 2 as const, secretFound: false },
        2: { bestTime: 30.0, coinsCollected: 7, totalCoins: 9, gemsCollected: 1, stars: 2 as const, secretFound: false },
      },
    };
    const merged = mergeSaveData(
      { ...local, ownedWeapons: [...local.ownedWeapons] },
      { ...cloud, ownedWeapons: [...cloud.ownedWeapons] },
    );
    const fp = fingerprintSave(merged);
    assert.equal(fp.unlockedLevel, 9);
    assert.equal(fp.totalCoins, 350);
    assert.equal(fp.totalGems, 14);
    assert.equal(fp.completedCount, 2);
    assert.equal(merged.completedLevels[1].bestTime, 19.2);
    assert.equal(merged.completedLevels[1].stars, 3);
    assert.ok(merged.ownedWeapons.includes('dark_blade'));
    assert.ok(merged.ownedWeapons.includes('crystal_blade'));
  });
});

describe('SHADOW TRAP 4.0 — Authoritative Server Combat, Anti-Cheat & Security', () => {
  it('generates valid 6-char room codes, deterministic ST-XXXXXX player codes, and moderated chat', () => {
    const code = generateRoomCode();
    assert.match(code, /^[A-Z2-9]{6}$/);

    const p1 = generatePlayerCode('user_abc_123');
    const p2 = generatePlayerCode('user_abc_123');
    assert.equal(p1, p2);
    assert.match(p1, /^ST-[A-Z2-9]{6}$/);

    assert.equal(sanitizeUsername('<b>Hacker!</b>'), 'bHackerb');
    assert.equal(sanitizeUsername('!'), 'ShadowRunner');

    const chat = sanitizeChatText('What the fuck is that boss!');
    assert.equal(chat.ok, true);
    assert.equal(chat.text.includes('fuck'), false);
    assert.equal(chat.text.includes('***'), true);

    assert.equal(sanitizeChatText('   ').ok, false);
  });

  it('enforces sliding-window rate limits cleanly', () => {
    const limiter = new SlidingWindowLimiter(3, 10000);
    assert.equal(limiter.allow('u1', 1000), true);
    assert.equal(limiter.allow('u1', 2000), true);
    assert.equal(limiter.allow('u1', 3000), true);
    assert.equal(limiter.allow('u1', 4000), false);
    // Window expires -> allowed again
    assert.equal(limiter.allow('u1', 12000), true);
  });

  it('computes server-authoritative PvP hits, rejects out-of-range/invuln hits, and calculates ELO', () => {
    const attacker = {
      x: 300,
      y: 500,
      facing: 1 as const,
      weaponId: 'flame_sword' as const,
      weaponLevel: 3,
      downed: false,
    };
    const closeTarget = { x: 370, y: 500, hp: 100, downed: false, invulnUntil: 0 };
    const hit = computeAuthoritativePvpHit(attacker, closeTarget, 'heavy', 5000);
    assert.equal(hit.hit, true);
    assert.ok(hit.damage >= 8 && hit.damage <= 34);
    assert.ok(hit.knockbackVx > 0);

    // Invulnerable target must take 0 damage
    const invulnHit = computeAuthoritativePvpHit(
      attacker,
      { ...closeTarget, invulnUntil: 9000 },
      'heavy',
      5000,
    );
    assert.equal(invulnHit.hit, false);

    // Far away target must miss
    const farHit = computeAuthoritativePvpHit(
      attacker,
      { ...closeTarget, x: 900 },
      'basic_1',
      5000,
    );
    assert.equal(farHit.hit, false);

    const elo = calculateEloDelta(1000, 1200);
    assert.ok(elo.winnerDelta >= 15);
    assert.ok(elo.loserDelta < 0);
  });

  it('blocks impossible anti-cheat leaderboard payloads and builds real UTC Global Events', () => {
    // Reject client-forged PvP score
    assert.equal(validateLeaderboardSubmission({ category: 'best_pvp' }).ok, false);
    // Reject impossible 0.5s level clear
    assert.equal(
      validateLeaderboardSubmission({ category: 'fastest_level', levelNumber: 1, clearTimeSec: 0.5 }).ok,
      false,
    );
    // Accept plausible level clear
    assert.equal(
      validateLeaderboardSubmission({ category: 'fastest_level', levelNumber: 1, clearTimeSec: 28.4 }).ok,
      true,
    );
    // Reject impossible survival run duration
    assert.equal(
      validateLeaderboardSubmission({
        category: 'highest_survival',
        survivalWave: 20,
        survivalKills: 90,
        runDurationSec: 5,
      }).ok,
      false,
    );
    // Accept valid Shadow Surfers runner score
    assert.equal(
      validateLeaderboardSubmission({
        category: 'shadow_runner',
        runnerScore: 14520,
        runnerDistanceM: 940,
        runnerEmbers: 85,
        runDurationSec: 46,
      }).ok,
      true,
    );
    // Reject impossible / invalid Shadow Surfers runner score or impossible speed duration
    assert.equal(
      validateLeaderboardSubmission({
        category: 'shadow_runner',
        runnerScore: 99_999_999,
        runnerDistanceM: 10,
      }).ok,
      false,
    );
    assert.equal(
      validateLeaderboardSubmission({
        category: 'shadow_runner',
        runnerScore: 12000,
        runnerDistanceM: 940,
        runDurationSec: 2,
      }).ok,
      false,
    );
    assert.equal(
      validateLeaderboardSubmission({
        category: 'shadow_runner',
        runnerScore: 0,
      }).ok,
      false,
    );

    const events = computeServerGlobalEvents(new Date('2026-12-12T12:00:00.000Z'));
    assert.equal(events.length, 5);
    for (const ev of events) {
      assert.ok(ev.remainingSec > 0);
      assert.ok(ev.rewardCoins > 0);
    }
  });
});
