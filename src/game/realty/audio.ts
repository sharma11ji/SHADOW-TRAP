export type RealtySfxKind =
  | 'coin'
  | 'buy'
  | 'build'
  | 'upgrade'
  | 'accept'
  | 'event'
  | 'error'
  | 'win'
  | 'lose'
  | 'tick';

let ctx: AudioContext | null = null;

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) ctx = new AudioCtor();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  ac: AudioContext,
  freq: number,
  dur: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + delay);
  gain.gain.setValueAtTime(0.0001, ac.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(gainPeak, ac.currentTime + delay + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + delay + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(ac.currentTime + delay);
  osc.stop(ac.currentTime + delay + dur + 0.02);
}

export function playRealtySfx(kind: RealtySfxKind, enabled: boolean, volume = 0.8): void {
  if (!enabled || volume <= 0.01) return;
  const ac = ensureCtx();
  if (!ac) return;
  const g = Math.min(0.14, 0.09 * volume);

  switch (kind) {
    case 'coin':
      tone(ac, 660, 0.09, 'triangle', g, 0);
      tone(ac, 880, 0.14, 'triangle', g * 0.85, 0.055);
      break;
    case 'buy':
      tone(ac, 392, 0.11, 'triangle', g, 0);
      tone(ac, 523, 0.14, 'triangle', g, 0.07);
      tone(ac, 659, 0.18, 'triangle', g, 0.14);
      break;
    case 'build':
      tone(ac, 180, 0.08, 'square', g * 0.45, 0);
      tone(ac, 240, 0.1, 'triangle', g * 0.8, 0.09);
      tone(ac, 330, 0.14, 'triangle', g * 0.75, 0.18);
      break;
    case 'upgrade':
      tone(ac, 440, 0.09, 'sine', g, 0);
      tone(ac, 659, 0.15, 'sine', g, 0.06);
      break;
    case 'accept':
      tone(ac, 523, 0.1, 'sine', g, 0);
      tone(ac, 784, 0.14, 'sine', g * 0.85, 0.06);
      break;
    case 'event':
      tone(ac, 523, 0.12, 'triangle', g * 0.85, 0);
      tone(ac, 440, 0.16, 'triangle', g * 0.85, 0.09);
      break;
    case 'error':
      tone(ac, 195, 0.14, 'sawtooth', g * 0.45, 0);
      break;
    case 'win':
      tone(ac, 523, 0.14, 'triangle', g, 0);
      tone(ac, 659, 0.14, 'triangle', g, 0.11);
      tone(ac, 784, 0.16, 'triangle', g, 0.22);
      tone(ac, 1046, 0.34, 'triangle', g, 0.34);
      break;
    case 'lose':
      tone(ac, 320, 0.2, 'sawtooth', g * 0.55, 0);
      tone(ac, 240, 0.22, 'sawtooth', g * 0.5, 0.15);
      tone(ac, 175, 0.34, 'sawtooth', g * 0.45, 0.31);
      break;
    case 'tick':
      tone(ac, 480, 0.03, 'sine', g * 0.2, 0);
      break;
  }
}
