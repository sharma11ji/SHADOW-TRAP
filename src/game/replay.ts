import type { GhostReplayData, GhostSample, SkinId } from './types';

export interface ReplayTimelineMarker {
  id: string;
  label: string;
  labelHi: string;
  timeSec: number;
  kind: 'start' | 'checkpoint' | 'finish';
}

export interface InterpolatedGhostPose {
  x: number;
  y: number;
  facing: 1 | -1;
  progress: number;
}

export interface ShareableReplayPackage {
  v: 1;
  levelNumber: number;
  bestTime: number;
  label?: string;
  skinId?: SkinId;
  samples: GhostSample[];
}

const REPLAY_CODE_PREFIX = 'STRP1:';
const MAX_ENCODED_LEN = 24000;
const MAX_SHARE_SAMPLES = 220;

/**
 * Downsamples a ghost/replay array uniformly while preserving start and end frames.
 */
export function compactReplaySamples(samples: GhostSample[], maxCount = MAX_SHARE_SAMPLES): GhostSample[] {
  if (samples.length <= maxCount) return samples;
  const out: GhostSample[] = [];
  const step = (samples.length - 1) / (maxCount - 1);
  for (let i = 0; i < maxCount; i++) {
    out.push(samples[Math.round(i * step)]);
  }
  return out;
}

/**
 * Returns smoothly interpolated position & facing for any replay timestamp `timeSec`.
 */
export function sampleReplayAtTime(
  replay: GhostReplayData,
  timeSec: number,
): InterpolatedGhostPose | null {
  const samples = replay.samples;
  if (!samples || samples.length === 0) return null;
  if (samples.length === 1) {
    return { x: samples[0].x, y: samples[0].y, facing: samples[0].f, progress: 1 };
  }

  const total = Math.max(0.01, replay.bestTime || samples[samples.length - 1].t || 0.01);
  const t = Math.max(0, Math.min(total, timeSec));

  if (t <= samples[0].t) {
    return { x: samples[0].x, y: samples[0].y, facing: samples[0].f, progress: 0 };
  }
  const last = samples[samples.length - 1];
  if (t >= last.t) {
    return { x: last.x, y: last.y, facing: last.f, progress: 1 };
  }

  // Binary search for bracketing segment
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.001, b.t - a.t);
  const alpha = Math.max(0, Math.min(1, (t - a.t) / span));

  return {
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    facing: alpha < 0.5 ? a.f : b.f,
    progress: Math.max(0, Math.min(1, t / total)),
  };
}

/**
 * Extracts readable timeline markers (Start, 25%/50%/75% splits, Finish) from a replay.
 */
export function buildReplayTimelineMarkers(replay: GhostReplayData): ReplayTimelineMarker[] {
  const duration = Math.max(0.1, replay.bestTime || replay.samples[replay.samples.length - 1]?.t || 0.1);
  const markers: ReplayTimelineMarker[] = [
    { id: 'start', label: 'Start', labelHi: 'शुरू', timeSec: 0, kind: 'start' },
  ];
  if (duration >= 8) {
    markers.push({
      id: 'split_25',
      label: '25%',
      labelHi: '25%',
      timeSec: Number((duration * 0.25).toFixed(1)),
      kind: 'checkpoint',
    });
    markers.push({
      id: 'split_50',
      label: 'Half',
      labelHi: 'आधा',
      timeSec: Number((duration * 0.5).toFixed(1)),
      kind: 'checkpoint',
    });
    markers.push({
      id: 'split_75',
      label: '75%',
      labelHi: '75%',
      timeSec: Number((duration * 0.75).toFixed(1)),
      kind: 'checkpoint',
    });
  }
  markers.push({
    id: 'finish',
    label: 'Finish',
    labelHi: 'समाप्त',
    timeSec: Number(duration.toFixed(1)),
    kind: 'finish',
  });
  return markers;
}

/**
 * Encodes a replay into a compact, portable text code (no video encoding required).
 */
export function encodeShareableReplay(
  replay: GhostReplayData,
  opts?: { label?: string; skinId?: SkinId },
): string {
  const compacted = compactReplaySamples(replay.samples, MAX_SHARE_SAMPLES);
  const payload = {
    v: 1,
    l: replay.levelNumber,
    b: Number(replay.bestTime.toFixed(2)),
    n: opts?.label ? opts.label.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 24) : undefined,
    k: opts?.skinId,
    // Pack samples tightly as flat [t, x, y, f] tuples for minimal string size
    s: compacted.map((pt) => [
      Math.round(pt.t * 10) / 10,
      Math.round(pt.x),
      Math.round(pt.y),
      pt.f === -1 ? -1 : 1,
    ]),
  };
  const json = JSON.stringify(payload);
  const b64 =
    typeof btoa === 'function'
      ? btoa(unescape(encodeURIComponent(json)))
      : Buffer.from(json, 'utf8').toString('base64');
  return `${REPLAY_CODE_PREFIX}${b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

/**
 * Validates and decodes a shared replay code safely with strict size & bounds checks.
 */
export function decodeShareableReplay(
  rawInput: string,
): { ok: true; replay: GhostReplayData; label?: string; skinId?: SkinId } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith(REPLAY_CODE_PREFIX)) {
    return { ok: false, error: 'Invalid replay code prefix (expected STRP1:).' };
  }
  if (trimmed.length > MAX_ENCODED_LEN) {
    return { ok: false, error: 'Replay code is too large.' };
  }
  const b64url = trimmed.slice(REPLAY_CODE_PREFIX.length);
  if (!/^[A-Za-z0-9\-_]+$/.test(b64url)) {
    return { ok: false, error: 'Replay code contains invalid characters.' };
  }
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);

  let parsed: unknown;
  try {
    const json =
      typeof atob === 'function'
        ? decodeURIComponent(escape(atob(b64)))
        : Buffer.from(b64, 'base64').toString('utf8');
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Replay code could not be decoded.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Malformed replay payload.' };
  }
  const obj = parsed as { v?: number; l?: number; b?: number; n?: unknown; k?: unknown; s?: unknown };
  if (obj.v !== 1) {
    return { ok: false, error: 'Unsupported replay format version.' };
  }
  const levelNumber = Math.floor(Number(obj.l));
  const bestTime = Number(obj.b);
  if (!Number.isFinite(levelNumber) || levelNumber < 1 || levelNumber > 51) {
    return { ok: false, error: 'Invalid level number in replay code.' };
  }
  if (!Number.isFinite(bestTime) || bestTime < 1 || bestTime > 1800) {
    return { ok: false, error: 'Invalid run duration in replay code.' };
  }
  if (!Array.isArray(obj.s) || obj.s.length < 2 || obj.s.length > MAX_SHARE_SAMPLES + 20) {
    return { ok: false, error: 'Replay sample count is out of bounds.' };
  }

  const samples: GhostSample[] = [];
  let prevT = -1;
  for (const row of obj.s) {
    if (!Array.isArray(row) || row.length < 4) {
      return { ok: false, error: 'Malformed replay sample tuple.' };
    }
    const t = Number(row[0]);
    const x = Number(row[1]);
    const y = Number(row[2]);
    const f = Number(row[3]) === -1 ? -1 : 1;
    if (
      !Number.isFinite(t) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      t < 0 ||
      t < prevT ||
      t > bestTime + 5 ||
      Math.abs(x) > 50000 ||
      Math.abs(y) > 20000
    ) {
      return { ok: false, error: 'Replay coordinates or timestamps out of bounds.' };
    }
    prevT = t;
    samples.push({ t, x, y, f });
  }

  const label =
    typeof obj.n === 'string'
      ? obj.n.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 24) || undefined
      : undefined;

  return {
    ok: true,
    replay: { levelNumber, bestTime: Number(bestTime.toFixed(2)), samples },
    label,
    skinId: typeof obj.k === 'string' ? (obj.k as SkinId) : undefined,
  };
}
