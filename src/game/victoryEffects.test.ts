import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyPointerImpulse,
  createClickBurstParticles,
  createVictoryParticles,
  getVictoryParticleCount,
} from './victoryEffects';

test('getVictoryParticleCount scales upward with stars, records, world reward, and grand victory', () => {
  const c1 = getVictoryParticleCount({ stars: 1 });
  const c2 = getVictoryParticleCount({ stars: 2 });
  const c3 = getVictoryParticleCount({ stars: 3 });
  const cRec = getVictoryParticleCount({ stars: 3, isNewPersonalRecord: true });
  const cWorld = getVictoryParticleCount({
    stars: 3,
    isNewPersonalRecord: true,
    hasWorldReward: true,
  });
  const cGrand = getVictoryParticleCount({
    stars: 3,
    isNewPersonalRecord: true,
    hasWorldReward: true,
    isGrandVictory: true,
  });

  assert.ok(c1 > 0 && c1 < c2);
  assert.ok(c2 < c3);
  assert.ok(c3 < cRec);
  assert.ok(cRec < cWorld);
  assert.ok(cWorld <= cGrand);
  assert.ok(cGrand <= 110);
});

test('getVictoryParticleCount respects reducedEffects and particleDensity settings', () => {
  assert.equal(getVictoryParticleCount({ stars: 3, reducedEffects: true }), 0);
  assert.deepEqual(createVictoryParticles({ stars: 3, reducedEffects: true }), []);

  const low = getVictoryParticleCount({ stars: 3, particleDensity: 'low' });
  const medium = getVictoryParticleCount({ stars: 3, particleDensity: 'medium' });
  const high = getVictoryParticleCount({ stars: 3, particleDensity: 'high' });

  assert.ok(low > 0 && low < medium);
  assert.ok(medium < high);
});

test('createVictoryParticles is deterministic and produces finite well-formed specs', () => {
  const a = createVictoryParticles({ stars: 3, isGrandVictory: true, seed: 42 });
  const b = createVictoryParticles({ stars: 3, isGrandVictory: true, seed: 42 });

  assert.deepEqual(a, b);
  assert.ok(a.length > 0);

  const kinds = new Set(a.map((p) => p.kind));
  assert.ok(kinds.has('confetti'));
  assert.ok(kinds.has('spark'));
  assert.ok(kinds.has('star'));

  for (const p of a) {
    assert.ok(Number.isFinite(p.originX) && p.originX >= 0 && p.originX <= 1);
    assert.ok(Number.isFinite(p.originY) && p.originY >= 0 && p.originY <= 1);
    assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vy));
    assert.ok(p.size > 0 && p.life > 0 && p.delay >= 0);
    assert.match(p.color, /^#[0-9A-Fa-f]{6}$/);
  }
});

test('standard 1-star victory uses cool palette while 3-star victory includes warm gold celebration accents', () => {
  const oneStar = createVictoryParticles({ stars: 1, seed: 7 });
  const threeStar = createVictoryParticles({ stars: 3, seed: 7 });

  assert.equal(
    oneStar.some((p) => p.color === '#FBBF24'),
    false,
  );
  assert.equal(
    threeStar.some((p) => p.color === '#FBBF24'),
    true,
  );
});

test('createClickBurstParticles spawns radial particles at clamped tap origin and honors reducedEffects', () => {
  assert.deepEqual(
    createClickBurstParticles({ originX: 0.5, originY: 0.5, reducedEffects: true }),
    [],
  );

  const burst = createClickBurstParticles({
    originX: -0.4,
    originY: 1.8,
    isHighTier: true,
    particleDensity: 'high',
    count: 18,
    seed: 99,
  });
  assert.equal(burst.length, 18);
  for (const p of burst) {
    assert.equal(p.delay, 0);
    assert.ok(p.originX >= 0.02 && p.originX <= 0.98);
    assert.ok(p.originY >= 0.02 && p.originY <= 0.98);
    assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vy));
  }
});

test('applyPointerImpulse nudges particles inside radius and leaves distant particles untouched', () => {
  const near = { x: 140, y: 100, vx: 0, vy: 0, rotationSpeed: 0 };
  const far = { x: 400, y: 400, vx: 0, vy: 0, rotationSpeed: 0 };

  assert.equal(applyPointerImpulse(near, 100, 100, 120, -40, 110, 0.016), true);
  assert.ok(near.vx > 0);
  assert.notEqual(near.rotationSpeed, 0);

  assert.equal(applyPointerImpulse(far, 100, 100, 120, -40, 110, 0.016), false);
  assert.equal(far.vx, 0);
  assert.equal(far.vy, 0);
  assert.equal(far.rotationSpeed, 0);
});
