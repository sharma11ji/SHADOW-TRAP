/**
 * Offline Web Audio synthesizer for Troll Mode.
 * Zero external audio assets; respects existing sound settings and safe vibration.
 */
class TrollAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.85;

  public configure(enabled: boolean, volume = 0.85): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    if (!this.enabled) return;
    this.ensureContext();
  }

  public stop(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public dispose(): void {
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      void ctx.close().catch(() => {});
    }
  }

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
  ): void {
    if (!this.enabled || this.volume <= 0.01) return;
    const a = this.ensureContext();
    if (!a) return;
    try {
      const t = a.currentTime + delay;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const peak = Math.max(0.0002, vol * this.volume);
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(a.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  public playJump(): void {
    this.tone(300, 640, 0.12, 'square', 0.045);
  }

  public playTrapCrack(): void {
    this.tone(1000, 420, 0.09, 'triangle', 0.065);
  }

  public playTrapSnap(): void {
    this.tone(760, 220, 0.08, 'sawtooth', 0.055);
  }

  public playCeilingFall(): void {
    this.tone(240, 90, 0.16, 'triangle', 0.075);
  }

  public playCeilingThud(): void {
    this.tone(120, 42, 0.15, 'sawtooth', 0.085);
  }

  public playDoorShy(): void {
    this.tone(440, 880, 0.1, 'triangle', 0.06);
    this.tone(880, 660, 0.09, 'sine', 0.05, 0.07);
  }

  public playDeath(): void {
    // Classic short "womp womp" descending brass-like sawtooth
    this.tone(240, 170, 0.28, 'sawtooth', 0.075, 0);
    this.tone(190, 80, 0.5, 'sawtooth', 0.075, 0.3);
  }

  public playWin(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, f * 1.01, 0.2, 'square', 0.055, i * 0.11);
    });
  }
}

export const trollAudio = new TrollAudioEngine();

export function vibrateLight(enabled: boolean, pattern: number | number[] = 45): void {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}
