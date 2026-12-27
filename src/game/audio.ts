import { WORLD_BY_ID } from './constants';
import type { GameEvent, GameEventType, WorldId } from './types';

export const SHADOW_PROXIMITY_AUDIO_RANGE = 240;

export const RETRO_SFX_EVENT_TYPES: readonly GameEventType[] = [
  'trap_spike_activate',
  'trap_pendulum_whoosh',
  'trap_sawblade_whir',
  'shadow_proximity_warn',
  'weapon_combo_step',
  'weapon_combo_hit',
  'weapon_combo_milestone',
] as const;

export const RETRO_COMBO_SCALE_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
] as const;

/**
 * Pure helper computing retro proximity pulse cadence and urgency intensity (0..1)
 * as the Shadow Copy closes in on the player.
 */
export function computeShadowProximityAudio(
  distancePx: number,
  maxRangePx = SHADOW_PROXIMITY_AUDIO_RANGE,
): { inRange: boolean; intensity: number; intervalSec: number } {
  if (!Number.isFinite(distancePx) || distancePx > maxRangePx) {
    return { inRange: false, intensity: 0, intervalSec: 0.72 };
  }
  const clampedDist = Math.max(0, distancePx);
  const closeness = Math.max(0, Math.min(1, 1 - clampedDist / maxRangePx));
  const intensity = Math.round((0.35 + closeness * 0.65) * 100) / 100;
  // Tightens from 0.70s at outer edge to 0.22s at imminent capture
  const intervalSec = Math.round((0.7 - closeness * 0.48) * 100) / 100;
  return { inRange: true, intensity, intervalSec };
}

export const DEFAULT_JUMP_SPEED_REF = 300;
export const JUMP_PITCH_MIN = 0.92;
export const JUMP_PITCH_MAX = 1.35;
export const COIN_PITCH_MIN = 1.0;
export const COIN_PITCH_MAX = 1.65;

function clampFinite(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure helper computing dynamic pitch multiplier for jump SFX based on player speed
 * (and a subtle lift from active combo count), clamped to a musical range.
 */
export function computeJumpPitchMultiplier(
  speedPxPerSec: number,
  maxRefSpeed = DEFAULT_JUMP_SPEED_REF,
  comboCount = 0,
): number {
  const safeSpeed = Number.isFinite(speedPxPerSec) ? Math.max(0, Math.abs(speedPxPerSec)) : 0;
  const refSpeed = Number.isFinite(maxRefSpeed) && maxRefSpeed > 0 ? maxRefSpeed : DEFAULT_JUMP_SPEED_REF;
  const speedNorm = Math.min(1.5, safeSpeed / refSpeed);
  const baseSpeedLift = Math.min(1, speedNorm) * 0.24;
  const burstSpeedLift = Math.max(0, speedNorm - 1) * 0.16;
  const safeCombo = Number.isFinite(comboCount) && comboCount > 0 ? Math.floor(comboCount) : 0;
  const comboLift = Math.min(0.09, safeCombo * 0.015);
  const raw = 0.94 + baseSpeedLift + burstSpeedLift + comboLift;
  return Math.round(clampFinite(raw, JUMP_PITCH_MIN, JUMP_PITCH_MAX, 1) * 1000) / 1000;
}

/**
 * Pure helper computing dynamic pitch multiplier for coin collection SFX based on active
 * combo multiplier, rapid ember collection chain intensity, and a subtle speed lift.
 */
export function computeCoinPitchMultiplier(
  comboCount: number,
  emberChainIntensity = 1,
  speedPxPerSec = 0,
  maxRefSpeed = DEFAULT_JUMP_SPEED_REF,
): number {
  const safeChain = Number.isFinite(emberChainIntensity) ? Math.max(1, emberChainIntensity) : 1;
  const chainLift = Math.min(0.45, safeChain - 1);
  const safeCombo = Number.isFinite(comboCount) && comboCount > 0 ? Math.floor(comboCount) : 0;
  const comboLift = Math.min(0.35, safeCombo * 0.05);
  const safeSpeed = Number.isFinite(speedPxPerSec) ? Math.max(0, Math.abs(speedPxPerSec)) : 0;
  const refSpeed = Number.isFinite(maxRefSpeed) && maxRefSpeed > 0 ? maxRefSpeed : DEFAULT_JUMP_SPEED_REF;
  const speedLift = Math.min(0.08, (safeSpeed / refSpeed) * 0.06);
  const raw = 1 + chainLift + comboLift + speedLift;
  return Math.round(clampFinite(raw, COIN_PITCH_MIN, COIN_PITCH_MAX, 1) * 1000) / 1000;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private sfxVolume = 0.85;
  private musicVolume = 0.65;
  private weatherAudioEnabled = true;
  private musicPlaying = false;
  private isBossTrack = false;
  private combatIntensity = 0;
  private isTransformed = false;
  private currentWorld: WorldId = 'forest';
  private musicTimer: number | null = null;
  private stepIndex = 0;
  // v8.0 Living World continuous environmental ambience
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private ambientInitialized = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setSettings(
    soundEnabled: boolean,
    musicEnabled: boolean,
    sfxVolume?: number,
    musicVolume?: number,
    weatherAudioEnabled?: boolean,
  ): void {
    this.soundEnabled = soundEnabled;
    this.musicEnabled = musicEnabled;
    if (typeof sfxVolume === 'number') {
      this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    }
    if (typeof musicVolume === 'number') {
      this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    }
    if (typeof weatherAudioEnabled === 'boolean') {
      this.weatherAudioEnabled = weatherAudioEnabled;
    }
    if (!musicEnabled || this.musicVolume <= 0.01) {
      this.pauseMusic();
    } else if (this.musicPlaying && this.musicTimer === null) {
      this.startMusicLoop();
    }
    if (!soundEnabled || this.sfxVolume <= 0.01) {
      this.updateEnvironmentAudio({ windForce: 0, rainIntensity: 0, waterProximity: 0, active: false });
    }
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 2));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.14));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private ensureAmbientNodes(ctx: AudioContext): void {
    if (this.ambientInitialized) return;
    try {
      const buffer = this.ensureNoiseBuffer(ctx);

      const makeLayer = (filterType: BiquadFilterType, freq: number, q: number) => {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        return { gain, filter };
      };

      const wind = makeLayer('bandpass', 360, 1.4);
      this.windGain = wind.gain;
      this.windFilter = wind.filter;

      const rain = makeLayer('highpass', 1450, 0.7);
      this.rainGain = rain.gain;

      const water = makeLayer('lowpass', 620, 0.8);
      this.waterGain = water.gain;

      this.ambientInitialized = true;
    } catch {
      // Headless or locked audio context — fail gracefully
    }
  }

  public updateEnvironmentAudio(params: {
    windForce: number;
    rainIntensity: number;
    waterProximity: number;
    active: boolean;
  }): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (params.active && this.soundEnabled && this.sfxVolume > 0.01) {
      this.ensureAmbientNodes(this.ctx);
    }
    if (!this.ambientInitialized) return;

    const now = this.ctx.currentTime;
    const master = params.active && this.soundEnabled ? this.sfxVolume : 0;
    const weatherMaster = this.weatherAudioEnabled ? master : 0;
    const wTarget = Math.max(0.0001, Math.min(0.065, params.windForce * 0.048 * weatherMaster));
    const rTarget = Math.max(0.0001, Math.min(0.085, params.rainIntensity * 0.072 * weatherMaster));
    const aqTarget = Math.max(0.0001, Math.min(0.07, params.waterProximity * 0.058 * master));

    try {
      this.windGain?.gain.setTargetAtTime(wTarget, now, 0.25);
      this.windFilter?.frequency.setTargetAtTime(240 + params.windForce * 380, now, 0.25);
      this.rainGain?.gain.setTargetAtTime(rTarget, now, 0.25);
      this.waterGain?.gain.setTargetAtTime(aqTarget, now, 0.2);
    } catch {
      // Ignore scheduling glitches on tab suspend
    }
  }

  private playNoiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number,
    delay = 0,
  ): void {
    if (!this.soundEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(q, now);
      const gain = ctx.createGain();
      const peak = Math.max(0.001, volume * this.sfxVolume);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.015, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now, Math.random() * 0.8, duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  public setCombatIntensity(intensity: number, transformed = false): void {
    this.combatIntensity = Math.max(0, Math.min(1, intensity));
    this.isTransformed = transformed;
  }

  public setWorld(worldId: WorldId, isBoss = false): void {
    const changed = this.currentWorld !== worldId || this.isBossTrack !== isBoss;
    this.currentWorld = worldId;
    this.isBossTrack = isBoss;
    if (changed && this.musicPlaying && this.musicEnabled && this.musicVolume > 0.01) {
      this.startMusicLoop();
    }
  }

  public startMusic(worldId?: WorldId, isBoss = false): void {
    if (worldId) this.currentWorld = worldId;
    this.isBossTrack = isBoss;
    this.musicPlaying = true;
    if (!this.musicEnabled || this.musicVolume <= 0.01) return;
    this.startMusicLoop();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public pauseMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public suspend(): void {
    this.pauseMusic();
    this.updateEnvironmentAudio({ windForce: 0, rainIntensity: 0, waterProximity: 0, active: false });
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (this.musicPlaying && this.musicEnabled && this.musicVolume > 0.01 && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined') return;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
    }
    this.stepIndex = 0;
    const intervalMs = this.isBossTrack ? 250 : 420;
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.musicPlaying || this.musicVolume <= 0.01) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      if (this.isBossTrack || this.isTransformed) {
        this.playBossBeat(ctx);
      } else {
        this.playMusicBeat(ctx);
      }
    }, intervalMs);
  }

  private playMusicBeat(ctx: AudioContext): void {
    const world = WORLD_BY_ID[this.currentWorld];
    const notes = world.musicNotes;
    const now = ctx.currentTime;
    const mv = this.musicVolume;

    const pattern = [0, 2, 4, 1, 3, 5, 2, 0];
    const noteIdx = pattern[this.stepIndex % pattern.length];
    const freq = notes[noteIdx % notes.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = this.combatIntensity > 0.45 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime((0.036 + this.combatIntensity * 0.014) * mv, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.53);

    // Adaptive combat percussion pulse when engaged with enemies!
    if (this.combatIntensity > 0.35 && this.stepIndex % 2 === 0) {
      const pulse = ctx.createOscillator();
      const pulseGain = ctx.createGain();
      pulse.type = 'triangle';
      pulse.frequency.setValueAtTime(notes[0] * 0.5, now);
      pulse.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      pulseGain.gain.setValueAtTime(0.0001, now);
      pulseGain.gain.linearRampToValueAtTime(0.048 * this.combatIntensity * mv, now + 0.01);
      pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      pulse.connect(pulseGain);
      pulseGain.connect(ctx.destination);
      pulse.start(now);
      pulse.stop(now + 0.18);
    } else if (this.stepIndex % 4 === 0) {
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(notes[0] * 0.5, now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.052 * mv, now + 0.12);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      bass.connect(bassGain);
      bassGain.connect(ctx.destination);
      bass.start(now);
      bass.stop(now + 1.65);
    }

    this.stepIndex++;
  }

  private playBossBeat(ctx: AudioContext): void {
    const world = WORLD_BY_ID[this.currentWorld];
    const notes = world.musicNotes;
    const now = ctx.currentTime;
    const mv = this.musicVolume;

    const bossPattern = [0, 0, 3, 2, 0, 4, 5, 3];
    const freq = notes[bossPattern[this.stepIndex % bossPattern.length] % notes.length];

    const lead = ctx.createOscillator();
    const leadGain = ctx.createGain();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(
      freq * (this.isTransformed ? 1.25 : this.stepIndex % 8 === 6 ? 1.5 : 1),
      now,
    );
    leadGain.gain.setValueAtTime(0.0001, now);
    leadGain.gain.linearRampToValueAtTime(0.034 * mv, now + 0.015);
    leadGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    lead.connect(leadGain);
    leadGain.connect(ctx.destination);
    lead.start(now);
    lead.stop(now + 0.24);

    if (this.stepIndex % 2 === 0) {
      const drum = ctx.createOscillator();
      const drumGain = ctx.createGain();
      drum.type = 'triangle';
      drum.frequency.setValueAtTime(notes[0] * 0.55, now);
      drum.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      drumGain.gain.setValueAtTime(0.0001, now);
      drumGain.gain.linearRampToValueAtTime(0.068 * mv, now + 0.01);
      drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      drum.connect(drumGain);
      drumGain.connect(ctx.destination);
      drum.start(now);
      drum.stop(now + 0.21);
    }

    this.stepIndex++;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (!this.soundEnabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const scaledVol = Math.max(0.0002, volume * this.sfxVolume);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledVol, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Classic 8-bit/16-bit stepped pitch arpeggio using discrete frequency jumps
   * (NES/SNES pulse-channel character) routed through a gentle warm low-pass filter.
   */
  private playRetroStepArp(
    freqs: readonly number[],
    stepDuration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    cutoffHz = 3600,
  ): void {
    if (!this.soundEnabled || this.sfxVolume <= 0.01 || freqs.length === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const scaledVol = Math.max(0.0002, volume * this.sfxVolume);
      const totalDuration = Math.max(0.03, freqs.length * stepDuration);
      const now = ctx.currentTime + delay;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = type;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoffHz, now);
      filter.Q.setValueAtTime(0.8, now);

      for (let i = 0; i < freqs.length; i++) {
        osc.frequency.setValueAtTime(Math.max(40, freqs[i]), now + i * stepDuration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(scaledVol, now + Math.min(0.008, stepDuration * 0.35));
      gain.gain.setValueAtTime(scaledVol * 0.85, now + Math.max(0.01, totalDuration - stepDuration * 0.4));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + totalDuration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + totalDuration + 0.02);
    } catch {
      // Ignore audio scheduling errors in restricted contexts
    }
  }

  public playEvents(events: GameEvent[]): void {
    if (!this.soundEnabled || this.sfxVolume <= 0.01 || events.length === 0) return;
    for (const ev of events) {
      const jitter = 0.94 + Math.random() * 0.12;
      switch (ev.type) {
        case 'jump': {
          const pitch = clampFinite(ev.pitch, JUMP_PITCH_MIN, JUMP_PITCH_MAX, 1);
          this.playTone(230 * pitch * jitter, 460 * pitch * jitter, 0.12, 'triangle', 0.11);
          break;
        }
        case 'double_jump': {
          const pitch = clampFinite(ev.pitch, JUMP_PITCH_MIN, JUMP_PITCH_MAX, 1);
          this.playTone(340 * pitch * jitter, 720 * pitch * jitter, 0.13, 'triangle', 0.12);
          this.playTone(540 * pitch * jitter, 880 * pitch * jitter, 0.09, 'sine', 0.07, 0.03);
          break;
        }
        case 'wall_jump': {
          const pitch = clampFinite(ev.pitch, JUMP_PITCH_MIN, JUMP_PITCH_MAX, 1);
          this.playTone(280 * pitch * jitter, 580 * pitch * jitter, 0.13, 'triangle', 0.12);
          this.playTone(160 * pitch * jitter, 90 * pitch, 0.06, 'square', 0.04);
          break;
        }
        case 'dash':
          this.playTone(620 * jitter, 180, 0.14, 'sawtooth', 0.09);
          this.playTone(920 * jitter, 320, 0.1, 'triangle', 0.07, 0.02);
          break;
        case 'slide':
          this.playTone(210 * jitter, 95, 0.12, 'triangle', 0.07);
          break;
        case 'spring_pad':
          this.playTone(260, 780, 0.18, 'triangle', 0.13);
          this.playTone(520, 1040, 0.16, 'sine', 0.09, 0.04);
          break;
        case 'shield_activate':
          this.playTone(330, 660, 0.18, 'sine', 0.12);
          this.playTone(495, 880, 0.22, 'triangle', 0.1, 0.06);
          break;
        case 'shield_break':
          this.playTone(720, 240, 0.16, 'triangle', 0.14);
          this.playTone(420, 140, 0.18, 'sawtooth', 0.08, 0.03);
          break;
        case 'invis_activate':
          this.playTone(680, 320, 0.24, 'sine', 0.1);
          this.playTone(960, 520, 0.2, 'triangle', 0.07, 0.04);
          break;
        case 'timeslow_activate':
          this.playTone(520, 140, 0.34, 'sine', 0.13);
          this.playTone(360, 110, 0.36, 'triangle', 0.1, 0.05);
          break;
        // ---- V3.0 COMBAT, ENVIRONMENT & TRANSFORMATION SFX ----
        case 'sword_swing':
          this.playTone(560 * jitter, 210 * jitter, 0.09, 'sawtooth', 0.09);
          this.playTone(820 * jitter, 340 * jitter, 0.07, 'triangle', 0.06);
          break;
        case 'heavy_swing':
          this.playTone(310 * jitter, 95, 0.17, 'sawtooth', 0.13);
          this.playTone(490 * jitter, 150, 0.14, 'triangle', 0.1, 0.02);
          break;
        case 'charged_wave':
          this.playTone(420, 1180, 0.16, 'triangle', 0.13);
          this.playTone(840, 320, 0.22, 'sawtooth', 0.1, 0.05);
          break;
        case 'ground_slam':
          this.playTone(135, 42, 0.24, 'sawtooth', 0.16);
          this.playTone(88, 36, 0.28, 'sine', 0.14, 0.02);
          break;
        case 'enemy_hit':
          this.playTone(340 * jitter, 140, 0.08, 'square', 0.1);
          break;
        case 'enemy_crit':
          this.playTone(620 * jitter, 1180 * jitter, 0.11, 'triangle', 0.14);
          this.playTone(280, 110, 0.12, 'sawtooth', 0.11, 0.02);
          break;
        case 'enemy_block':
          this.playTone(960 * jitter, 640, 0.09, 'square', 0.1);
          break;
        case 'enemy_ko':
          this.playTone(440, 120, 0.18, 'sawtooth', 0.13);
          this.playTone(660, 880, 0.15, 'triangle', 0.09, 0.05);
          break;
        case 'perfect_dodge':
          this.playTone(520, 1040, 0.14, 'sine', 0.13);
          this.playTone(780, 1560, 0.16, 'triangle', 0.1, 0.04);
          break;
        case 'transform_start':
          this.playTone(180, 540, 0.28, 'sawtooth', 0.14);
          this.playTone(360, 1080, 0.34, 'triangle', 0.13, 0.08);
          break;
        case 'eclipse_finisher':
          this.playTone(960, 140, 0.36, 'sawtooth', 0.16);
          this.playTone(180, 52, 0.42, 'sine', 0.16, 0.04);
          break;
        case 'breakable_smash':
          this.playTone(260 * jitter, 85, 0.12, 'square', 0.11);
          this.playTone(540 * jitter, 220, 0.09, 'triangle', 0.08, 0.02);
          break;
        case 'switch_activate':
          this.playTone(440, 880, 0.15, 'triangle', 0.13);
          this.playTone(660, 1320, 0.22, 'sine', 0.12, 0.07);
          break;
        case 'thunder':
          if (!this.weatherAudioEnabled) break;
          this.playTone(110, 42, 0.45, 'sawtooth', 0.09);
          this.playTone(74, 34, 0.55, 'sine', 0.1, 0.05);
          break;
        case 'memory_found':
          this.playTone(523.25, 783.99, 0.2, 'sine', 0.14);
          this.playTone(783.99, 1318.5, 0.34, 'triangle', 0.13, 0.1);
          break;
        case 'wave_clear':
          this.playTone(440, 659.25, 0.16, 'triangle', 0.13);
          this.playTone(659.25, 987.77, 0.28, 'sine', 0.14, 0.1);
          break;
        case 'land':
          this.playTone(125 * jitter, 65, 0.08, 'sine', 0.09 * (ev.intensity ?? 1));
          break;
        case 'footstep':
          this.playTone(150 * jitter, 95, 0.04, 'triangle', 0.035);
          break;
        case 'coin': {
          const pitch = clampFinite(
            ev.pitch ?? ev.intensity,
            COIN_PITCH_MIN,
            COIN_PITCH_MAX,
            1,
          );
          this.playTone(880 * pitch * jitter, 1174 * pitch * jitter, 0.085, 'sine', 0.11);
          this.playTone(1318 * pitch * jitter, 1568 * pitch * jitter, 0.12, 'triangle', 0.09, 0.045);
          if (pitch >= 1.18) {
            this.playTone(1760 * pitch, 2093 * pitch, 0.14, 'sine', 0.055, 0.075);
          }
          break;
        }
        case 'gem':
          this.playTone(740, 1108, 0.12, 'sine', 0.13);
          this.playTone(1108, 1660, 0.2, 'triangle', 0.12, 0.07);
          break;
        case 'key':
          this.playTone(523.25, 659.25, 0.12, 'triangle', 0.14);
          this.playTone(783.99, 1046.5, 0.22, 'sine', 0.14, 0.09);
          break;
        case 'secret':
          this.playTone(440, 554.37, 0.14, 'sine', 0.12);
          this.playTone(659.25, 880, 0.25, 'triangle', 0.12, 0.1);
          break;
        case 'checkpoint':
          this.playTone(392, 587.33, 0.15, 'triangle', 0.13);
          this.playTone(587.33, 783.99, 0.28, 'sine', 0.13, 0.1);
          break;
        case 'shadow_warn':
          this.playTone(180, 260, 0.26, 'sawtooth', 0.06);
          break;
        case 'shadow_spawn':
          this.playTone(240, 92, 0.34, 'sawtooth', 0.11);
          this.playTone(140, 70, 0.36, 'sine', 0.12);
          break;
        case 'trap_telegraph':
          this.playTone(620, 740, 0.06, 'square', 0.045);
          break;
        case 'sentinel_charge':
          this.playTone(260, 520, 0.25, 'sine', 0.06);
          break;
        case 'sentinel_fire':
          this.playTone(460, 180, 0.14, 'sawtooth', 0.08);
          break;
        case 'stalker_blink':
          this.playTone(620 * jitter, 220, 0.14, 'sine', 0.09);
          this.playTone(940 * jitter, 420, 0.1, 'triangle', 0.06, 0.03);
          break;
        case 'crusher_slam':
          this.playTone(115, 38, 0.24, 'sawtooth', 0.16);
          this.playTone(75, 32, 0.28, 'sine', 0.15, 0.02);
          break;
        case 'boss_roar':
          this.playTone(145, 72, 0.42, 'sawtooth', 0.15);
          this.playTone(98, 48, 0.48, 'triangle', 0.14, 0.05);
          break;
        case 'boss_hit':
          this.playTone(320 * jitter, 680 * jitter, 0.12, 'triangle', 0.14);
          this.playTone(140, 62, 0.16, 'square', 0.1, 0.02);
          break;
        case 'boss_defeat':
          this.playTone(220, 440, 0.22, 'sawtooth', 0.13);
          this.playTone(329.63, 659.25, 0.26, 'triangle', 0.14, 0.14);
          this.playTone(523.25, 1046.5, 0.45, 'sine', 0.16, 0.28);
          break;
        case 'hurt': {
          const impact = Math.max(0.9, Math.min(1.25, ev.intensity ?? 1));
          this.playTone(190, 56, 0.21, 'sawtooth', 0.15 * impact);
          this.playTone(112, 42, 0.24, 'square', 0.085 * impact, 0.02);
          break;
        }
        case 'gate_unlock':
          this.playTone(330, 440, 0.14, 'triangle', 0.12);
          this.playTone(554.37, 659.25, 0.18, 'triangle', 0.12, 0.1);
          this.playTone(880, 1108, 0.3, 'sine', 0.13, 0.2);
          break;
        case 'victory':
          this.playTone(523.25, 523.25, 0.14, 'triangle', 0.14);
          this.playTone(659.25, 659.25, 0.14, 'triangle', 0.14, 0.12);
          this.playTone(783.99, 783.99, 0.16, 'triangle', 0.14, 0.24);
          this.playTone(1046.5, 1046.5, 0.38, 'sine', 0.16, 0.38);
          break;
        case 'gameover':
          this.playTone(220, 146.83, 0.28, 'sawtooth', 0.105, 0.04);
          this.playTone(196, 130.81, 0.38, 'triangle', 0.12, 0.18);
          this.playTone(110, 65.41, 0.48, 'sine', 0.13, 0.28);
          break;
        case 'mount_summon':
          this.playTone(220, 440, 0.16, 'triangle', 0.12);
          this.playTone(330, 660, 0.22, 'sine', 0.13, 0.08);
          this.playTone(150, 90, 0.14, 'sawtooth', 0.07, 0.14);
          break;
        case 'magic_cast':
          this.playTone(460 * jitter, 980 * jitter, 0.16, 'sine', 0.13);
          this.playTone(680 * jitter, 280, 0.22, 'triangle', 0.1, 0.04);
          break;
        case 'potion_drink':
          this.playTone(340, 520, 0.1, 'sine', 0.11);
          this.playTone(520, 780, 0.14, 'triangle', 0.11, 0.08);
          break;
        case 'craft_anvil':
          this.playTone(980, 620, 0.11, 'square', 0.12);
          this.playTone(1420, 880, 0.22, 'triangle', 0.12, 0.04);
          break;
        case 'chest_open':
          this.playTone(440, 587.33, 0.12, 'triangle', 0.12);
          this.playTone(659.25, 880, 0.18, 'sine', 0.13, 0.09);
          this.playTone(880, 1174.66, 0.28, 'triangle', 0.12, 0.18);
          break;
        case 'zone_transition':
          this.playTone(293.66, 440, 0.24, 'sine', 0.1);
          this.playTone(440, 587.33, 0.32, 'triangle', 0.09, 0.08);
          break;
        case 'finisher_strike':
          this.playTone(760, 120, 0.26, 'sawtooth', 0.16);
          this.playTone(160, 48, 0.34, 'sine', 0.16, 0.03);
          this.playTone(520, 1040, 0.2, 'triangle', 0.12, 0.1);
          break;
        case 'barrel_explode':
          this.playTone(130, 34, 0.34, 'sawtooth', 0.18);
          this.playTone(86, 28, 0.42, 'sine', 0.18, 0.02);
          this.playTone(320, 68, 0.22, 'square', 0.1, 0.01);
          break;
        case 'stealth_takedown':
          this.playTone(920 * jitter, 220, 0.14, 'triangle', 0.15);
          this.playTone(180, 62, 0.2, 'sine', 0.16, 0.03);
          this.playTone(1240, 1680, 0.12, 'sine', 0.1, 0.08);
          break;
        case 'enemy_alert':
          this.playTone(440, 660, 0.09, 'square', 0.08);
          this.playTone(660, 880, 0.11, 'triangle', 0.08, 0.06);
          break;
        case 'door_open':
          this.playTone(160, 240, 0.24, 'sawtooth', 0.11);
          this.playTone(320, 480, 0.22, 'triangle', 0.1, 0.12);
          break;
        case 'lever_pull':
          this.playTone(260, 410, 0.09, 'square', 0.1);
          this.playTone(410, 560, 0.11, 'triangle', 0.1, 0.06);
          break;
        case 'puzzle_solve':
          this.playTone(523.25, 659.25, 0.14, 'triangle', 0.14);
          this.playTone(659.25, 783.99, 0.16, 'triangle', 0.14, 0.1);
          this.playTone(783.99, 1046.5, 0.28, 'sine', 0.15, 0.2);
          break;
        case 'puzzle_fail':
          this.playTone(280, 175, 0.18, 'sawtooth', 0.11);
          this.playTone(190, 115, 0.22, 'square', 0.09, 0.09);
          break;
        case 'mirror_rotate':
          this.playTone(740 * jitter, 1120 * jitter, 0.1, 'sine', 0.11);
          this.playTone(1120, 1480, 0.09, 'triangle', 0.08, 0.04);
          break;
        case 'block_slide':
          this.playTone(120 * jitter, 85, 0.07, 'sawtooth', 0.06);
          break;
        case 'wall_break':
          this.playTone(180, 54, 0.26, 'sawtooth', 0.16);
          this.playTone(110, 42, 0.3, 'square', 0.12, 0.03);
          this.playTone(520, 780, 0.16, 'triangle', 0.09, 0.14);
          break;
        case 'boss_guard':
          this.playTone(520, 340, 0.12, 'square', 0.13);
          this.playTone(880, 520, 0.14, 'triangle', 0.1, 0.03);
          break;
        case 'boss_stun':
          this.playTone(680, 220, 0.2, 'sawtooth', 0.15);
          this.playTone(340, 680, 0.24, 'triangle', 0.14, 0.1);
          this.playTone(880, 1320, 0.26, 'sine', 0.13, 0.18);
          break;
        // v8.0 Living World Surface Footsteps & Environmental Interactions
        case 'footstep_grass':
          this.playNoiseBurst(0.055, 'bandpass', 1200 * jitter, 1.8, 0.065);
          this.playTone(130 * jitter, 85, 0.035, 'sine', 0.025);
          break;
        case 'footstep_stone':
          this.playTone(190 * jitter, 105, 0.045, 'triangle', 0.048);
          this.playNoiseBurst(0.03, 'highpass', 1800 * jitter, 1.0, 0.035);
          break;
        case 'footstep_wood':
          this.playTone(230 * jitter, 145, 0.055, 'triangle', 0.055);
          this.playTone(120 * jitter, 90, 0.04, 'sine', 0.038);
          break;
        case 'footstep_crystal':
          this.playTone(980 * jitter, 1320 * jitter, 0.05, 'sine', 0.038);
          this.playTone(260 * jitter, 180, 0.035, 'triangle', 0.03);
          break;
        case 'footstep_metal':
          this.playTone(420 * jitter, 280, 0.05, 'square', 0.032);
          this.playNoiseBurst(0.04, 'bandpass', 2400 * jitter, 3.0, 0.04);
          break;
        case 'water_splash': {
          const strength = Math.max(0.35, Math.min(1, ev.intensity ?? 0.8));
          this.playNoiseBurst(0.24, 'bandpass', 920 * jitter, 0.9, 0.15 * strength);
          this.playTone(320 * jitter, 140, 0.12, 'sine', 0.08 * strength);
          break;
        }
        case 'torch_ignite':
          this.playNoiseBurst(0.26, 'bandpass', 720, 1.1, 0.16);
          this.playTone(280, 560, 0.14, 'triangle', 0.11, 0.02);
          this.playTone(560, 880, 0.18, 'sine', 0.09, 0.08);
          break;
        case 'foliage_rustle':
          this.playNoiseBurst(0.11, 'bandpass', 1700 * jitter, 1.4, 0.09 * (ev.intensity ?? 0.8));
          break;
        case 'bridge_move':
          this.playTone(115, 165, 0.28, 'sawtooth', 0.09);
          this.playNoiseBurst(0.24, 'lowpass', 480, 1.0, 0.08, 0.03);
          break;
        case 'enemy_step':
          this.playTone(115 * jitter, 72, 0.04, 'triangle', 0.036 * (ev.intensity ?? 0.5));
          break;
        case 'thunder_clap':
          if (!this.weatherAudioEnabled) break;
          this.playNoiseBurst(0.75, 'lowpass', 240, 0.7, 0.22);
          this.playTone(84, 32, 0.65, 'sine', 0.12, 0.04);
          break;
        case 'bird_chirp':
          this.playTone(1760 * jitter, 2340 * jitter, 0.07, 'sine', 0.042 * (ev.intensity ?? 0.5));
          this.playTone(2180 * jitter, 1680 * jitter, 0.08, 'sine', 0.036 * (ev.intensity ?? 0.5), 0.085);
          break;
        case 'cinematic_cue':
          this.playTone(220, 329.63, 0.34, 'sine', 0.11);
          this.playTone(440, 659.25, 0.42, 'triangle', 0.09, 0.09);
          break;
        // v9.0 Precision Platformer Trap & Restart SFX
        case 'floor_phase_warn':
          this.playTone(540 * jitter, 420, 0.06, 'triangle', 0.055);
          break;
        case 'floor_vanish':
          this.playTone(360 * jitter, 140, 0.12, 'sine', 0.075);
          break;
        case 'fake_floor_crack':
          this.playNoiseBurst(0.11, 'bandpass', 1400 * jitter, 1.8, 0.12);
          this.playTone(240, 92, 0.14, 'sawtooth', 0.09);
          break;
        case 'hidden_trap_telegraph':
          this.playTone(880 * jitter, 1320 * jitter, 0.075, 'triangle', 0.095);
          break;
        case 'hidden_trap_snap':
          this.playTone(520, 140, 0.11, 'sawtooth', 0.13);
          this.playNoiseBurst(0.06, 'highpass', 2200, 1.4, 0.09);
          break;
        case 'crusher_lock':
          this.playTone(210, 130, 0.12, 'square', 0.1);
          this.playTone(420, 260, 0.09, 'triangle', 0.08, 0.05);
          break;
        case 'shifter_toggle':
          this.playTone(420 * jitter, 640 * jitter, 0.07, 'sine', 0.065);
          break;
        case 'surprise_twist':
          this.playTone(330, 520, 0.12, 'triangle', 0.12);
          this.playTone(520, 880, 0.18, 'sine', 0.11, 0.08);
          break;
        case 'instant_restart':
          this.playTone(480, 720, 0.08, 'sine', 0.08);
          break;
        // v10.0 Special Challenges & Boss Trap Encounters SFX
        case 'temp_checkpoint':
          this.playTone(520, 780, 0.14, 'triangle', 0.12);
          this.playTone(780, 1040, 0.18, 'sine', 0.11, 0.07);
          break;
        case 'temp_checkpoint_expire':
          this.playTone(420, 220, 0.18, 'sine', 0.09);
          break;
        case 'platform_reverse':
          this.playTone(300 * jitter, 460 * jitter, 0.08, 'triangle', 0.075);
          break;
        case 'fake_exit_trigger':
          this.playTone(640, 190, 0.24, 'sawtooth', 0.14);
          this.playTone(260, 110, 0.28, 'square', 0.1, 0.06);
          break;
        case 'env_phase_shift':
          this.playTone(180, 440, 0.26, 'sine', 0.12);
          this.playTone(360, 720, 0.22, 'triangle', 0.09, 0.08);
          break;
        case 'sonar_ping':
          this.playTone(980, 1320, 0.16, 'sine', 0.065);
          break;
        case 'trap_boss_pattern':
          this.playTone(190, 340, 0.18, 'sawtooth', 0.11);
          this.playTone(420, 620, 0.14, 'triangle', 0.09, 0.06);
          break;
        case 'trap_boss_seal':
          this.playTone(523.25, 783.99, 0.16, 'triangle', 0.14);
          this.playTone(783.99, 1174.66, 0.24, 'sine', 0.14, 0.09);
          break;
        case 'trap_boss_defeat':
          this.playTone(330, 523.25, 0.2, 'triangle', 0.14);
          this.playTone(523.25, 783.99, 0.24, 'sine', 0.15, 0.14);
          this.playTone(783.99, 1318.5, 0.42, 'sine', 0.16, 0.28);
          break;
        // ---- RETRO CHIPTUNE TRAP ACTIVATIONS, SHADOW PROXIMITY & WEAPON COMBOS ----
        case 'trap_spike_activate': {
          const strength = Math.max(0.25, Math.min(1, ev.intensity ?? 0.85));
          // Stepped metallic spring-snap (NES square chirp + crisp metallic noise burst)
          this.playRetroStepArp(
            [240 * jitter, 520 * jitter, 880 * jitter, 640 * jitter],
            0.022,
            'square',
            0.105 * strength,
            0,
            3200,
          );
          this.playNoiseBurst(0.055, 'highpass', 2400 * jitter, 1.5, 0.085 * strength, 0.012);
          break;
        }
        case 'trap_pendulum_whoosh': {
          const strength = Math.max(0.2, Math.min(1, ev.intensity ?? 0.75));
          // Dark retro pendulum arc: low-passed whoosh + stepped downward pulse
          this.playNoiseBurst(0.18, 'bandpass', 620 * jitter, 1.3, 0.105 * strength);
          this.playRetroStepArp(
            [360 * jitter, 270 * jitter, 180 * jitter, 135 * jitter],
            0.032,
            'triangle',
            0.095 * strength,
            0.01,
            2000,
          );
          break;
        }
        case 'trap_sawblade_whir': {
          const strength = Math.max(0.2, Math.min(1, ev.intensity ?? 0.65));
          // 16-bit rapid buzz-saw cadence
          this.playRetroStepArp(
            [310 * jitter, 415 * jitter, 340 * jitter, 440 * jitter],
            0.024,
            'square',
            0.068 * strength,
            0,
            2600,
          );
          this.playNoiseBurst(0.08, 'bandpass', 1900 * jitter, 2.4, 0.05 * strength, 0.01);
          break;
        }
        case 'shadow_proximity_warn': {
          const urgency = Math.max(0.3, Math.min(1, ev.intensity ?? 0.6));
          // Ominous low retro heartbeat throb + escalating high-pitched proximity radar blip
          const lowBase = 138 + urgency * 82;
          const pingBase = 480 + urgency * 420;
          this.playRetroStepArp(
            [lowBase, lowBase * 1.18, lowBase * 0.92],
            0.034,
            'square',
            0.078 * urgency,
            0,
            1400,
          );
          this.playRetroStepArp(
            urgency >= 0.68
              ? [pingBase, pingBase * 1.25, pingBase * 1.5]
              : [pingBase, pingBase * 1.18],
            0.028,
            'triangle',
            0.075 * urgency,
            0.042,
            3400,
          );
          break;
        }
        case 'weapon_combo_step': {
          const tier = Math.max(0.5, Math.min(1, ev.intensity ?? 0.75));
          if (tier >= 0.9) {
            // Finisher 3rd slash: punchy 3-step chiptune power sweep + octave sparkle
            this.playRetroStepArp(
              [440 * jitter, 659.25 * jitter, 880 * jitter, 1174.66 * jitter],
              0.024,
              'square',
              0.105,
              0,
              3800,
            );
            this.playTone(260 * jitter, 110, 0.14, 'sawtooth', 0.09, 0.015);
          } else {
            // 2nd combo slash: crisp ascending 2-step retro blade chirp
            this.playRetroStepArp(
              [392 * jitter, 587.33 * jitter, 740 * jitter],
              0.022,
              'square',
              0.085,
              0,
              3400,
            );
          }
          break;
        }
        case 'weapon_combo_hit': {
          const ratio = Math.max(0, Math.min(1, ev.intensity ?? 0.25));
          const idx = Math.min(
            RETRO_COMBO_SCALE_HZ.length - 1,
            Math.floor(ratio * RETRO_COMBO_SCALE_HZ.length),
          );
          const root = RETRO_COMBO_SCALE_HZ[idx];
          // Crisp ascending retro combo pitch-ladder chime
          this.playRetroStepArp(
            [root, root * 1.25, root * 1.5],
            0.022,
            'square',
            0.082,
            0,
            4000,
          );
          break;
        }
        case 'weapon_combo_milestone': {
          const level = Math.max(0.4, Math.min(1, ev.intensity ?? 0.75));
          const shift = level >= 0.85 ? 1.25 : 1.0;
          // Iconic 8-bit 4-note combo streak fanfare
          this.playRetroStepArp(
            [523.25 * shift, 659.25 * shift, 783.99 * shift, 1046.5 * shift],
            0.036,
            'square',
            0.105,
            0,
            4200,
          );
          this.playRetroStepArp(
            [261.63 * shift, 392 * shift, 523.25 * shift],
            0.048,
            'triangle',
            0.08,
            0.018,
            2800,
          );
          break;
        }
      }
    }
  }
}

export const soundEngine = new SoundEngine();
