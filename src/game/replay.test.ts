import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReplayTimelineMarkers,
  compactReplaySamples,
  decodeShareableReplay,
  encodeShareableReplay,
  sampleReplayAtTime,
} from './replay';
import {
  downsampleGhostSamples,
  getUtcDateInfo,
  validateGhostSubmission,
  validateLeaderboardSubmission,
} from '../server/gameLogic';
import type { GhostReplayData } from './types';

test('sampleReplayAtTime interpolates smoothly and clamps boundaries', () => {
  const replay: GhostReplayData = {
    levelNumber: 1,
    bestTime: 10,
    samples: [
      { t: 0, x: 100, y: 200, f: 1 },
      { t: 5, x: 300, y: 100, f: 1 },
      { t: 10, x: 500, y: 200, f: -1 },
    ],
  };

  const mid = sampleReplayAtTime(replay, 2.5);
  assert.ok(mid);
  assert.equal(mid.x, 200);
  assert.equal(mid.y, 150);
  assert.equal(mid.facing, 1);

  const late = sampleReplayAtTime(replay, 15);
  assert.ok(late);
  assert.equal(late.x, 500);
  assert.equal(late.facing, -1);
  assert.equal(late.progress, 1);
});

test('encodeShareableReplay / decodeShareableReplay round-trip works and rejects tampered codes', () => {
  const replay: GhostReplayData = {
    levelNumber: 3,
    bestTime: 14.2,
    samples: [
      { t: 0, x: 60, y: 500, f: 1 },
      { t: 4.5, x: 320, y: 420, f: 1 },
      { t: 9.8, x: 680, y: 390, f: -1 },
      { t: 14.2, x: 1020, y: 500, f: 1 },
    ],
  };
  const code = encodeShareableReplay(replay, { label: 'ShadowAce', skinId: 'crimson_ronin' });
  assert.ok(code.startsWith('STRP1:'));

  const decoded = decodeShareableReplay(code);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.replay.levelNumber, 3);
    assert.equal(decoded.replay.bestTime, 14.2);
    assert.equal(decoded.label, 'ShadowAce');
    assert.equal(decoded.replay.samples.length, 4);
  }

  assert.equal(decodeShareableReplay('BAD:abc').ok, false);
  assert.equal(decodeShareableReplay('STRP1:!!!invalid!!!').ok, false);
});

test('buildReplayTimelineMarkers adds splits for runs >= 8s and compactReplaySamples caps length', () => {
  const longSamples = Array.from({ length: 400 }, (_, i) => ({
    t: i * 0.1,
    x: i * 3,
    y: 400,
    f: 1 as const,
  }));
  const compacted = compactReplaySamples(longSamples, 120);
  assert.equal(compacted.length, 120);
  assert.equal(compacted[0].t, 0);
  assert.equal(compacted[119].t, longSamples[399].t);

  const markers = buildReplayTimelineMarkers({ levelNumber: 1, bestTime: 20, samples: compacted });
  assert.equal(markers.length, 5);
  assert.equal(markers[0].kind, 'start');
  assert.equal(markers[4].kind, 'finish');
});

test('daily_challenge leaderboard validation and ghost anti-cheat checks behave strictly', () => {
  assert.equal(
    validateLeaderboardSubmission({
      category: 'daily_challenge',
      clearTimeSec: 2.1,
      dateKey: '2026-12-22',
    }).ok,
    false,
  );
  const okDaily = validateLeaderboardSubmission({
    category: 'daily_challenge',
    clearTimeSec: 24.55,
    dateKey: '2026-12-22',
  });
  assert.equal(okDaily.ok, true);

  const utc = getUtcDateInfo(new Date('2026-12-22T12:00:00Z'));
  assert.equal(utc.dateKey, '2026-12-22');
  assert.equal(utc.msUntilReset, 12 * 3600 * 1000);

  const tooFast = validateGhostSubmission({
    levelNumber: 1,
    clearTimeSec: 1.5,
    samples: [
      { t: 0, x: 0, y: 0, f: 1 },
      { t: 1, x: 100, y: 0, f: 1 },
      { t: 1.2, x: 200, y: 0, f: 1 },
      { t: 1.5, x: 300, y: 0, f: 1 },
    ],
  });
  assert.equal(tooFast.ok, false);

  const validGhost = validateGhostSubmission({
    levelNumber: 2,
    clearTimeSec: 18.4,
    samples: Array.from({ length: 300 }, (_, i) => ({
      t: i * 0.06,
      x: i * 5,
      y: 380,
      f: 1 as const,
    })),
  });
  assert.equal(validGhost.ok, true);
  if (validGhost.ok) {
    assert.equal(validGhost.samples.length, 240);
  }
  assert.equal(downsampleGhostSamples([], 10).length, 0);
});
