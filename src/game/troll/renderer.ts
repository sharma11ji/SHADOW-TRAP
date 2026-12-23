import {
  TROLL_COLORS,
  TROLL_HEIGHT,
  TROLL_LEVELS,
  TROLL_PHYSICS,
  TROLL_WIDTH,
} from './levels';
import type { TrollLevelDef, TrollRect, TrollRuntimeState } from './types';

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(r: () => number): (x: number, y: number) => number {
  const N = 32;
  const g = new Float32Array(N * N);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (x: number, y: number) => g[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = sm(x - xi);
    const fy = sm(y - yi);
    const a = at(xi, yi);
    const b = at(xi + 1, yi);
    const c = at(xi, yi + 1);
    const d = at(xi + 1, yi + 1);
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
}

function wob(seed: number, i: number): number {
  const n = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return (n - Math.floor(n) - 0.5) * 2.4;
}

export class TrollRenderer {
  private bgCache = new Map<number, HTMLCanvasElement>();

  public dispose(): void {
    this.bgCache.clear();
  }

  private getOrBuildBg(levelIndex: number, levelDef: TrollLevelDef): HTMLCanvasElement {
    const existing = this.bgCache.get(levelIndex);
    if (existing) return existing;

    const c = document.createElement('canvas');
    c.width = TROLL_WIDTH;
    c.height = TROLL_HEIGHT;
    const b = c.getContext('2d');
    if (!b) return c;

    // Graph-paper notebook sheet
    b.fillStyle = TROLL_COLORS.paper;
    b.fillRect(0, 0, TROLL_WIDTH, TROLL_HEIGHT);

    b.strokeStyle = TROLL_COLORS.grid;
    b.lineWidth = 1;
    b.beginPath();
    for (let x = 0; x <= TROLL_WIDTH; x += 25) {
      b.moveTo(x + 0.5, 0);
      b.lineTo(x + 0.5, TROLL_HEIGHT);
    }
    for (let y = 0; y <= TROLL_HEIGHT; y += 25) {
      b.moveTo(0, y + 0.5);
      b.lineTo(TROLL_WIDTH, y + 0.5);
    }
    b.stroke();

    // Subtle notebook red vertical margin line
    b.strokeStyle = 'rgba(224,36,94,0.28)';
    b.lineWidth = 2;
    b.beginPath();
    b.moveTo(50.5, 0);
    b.lineTo(50.5, TROLL_HEIGHT);
    b.stroke();

    // Seeded pencil flow-field clusters away from gameplay geometry
    const r = createRng(7919 * (levelIndex + 1) + 13);
    const nz = makeNoise(r);
    const pad = 16;
    const avoid: Array<[number, number, number, number]> = [[0, 0, TROLL_WIDTH, 56]];
    const add = (x: number, y: number, w: number, h: number) =>
      avoid.push([x - pad, y - pad, w + 2 * pad, h + 2 * pad]);

    levelDef.solids.forEach((s) => add(s.x, s.y, s.w, s.h));
    (levelDef.vanish ?? []).forEach((s) => add(s.x, s.y, s.w, s.h));
    (levelDef.spikes ?? []).forEach((s) => add(s.x, s.y - 24, s.w, 24));
    (levelDef.popups ?? []).forEach((s) => add(s.x, s.y - 24, s.w, 24));
    (levelDef.ceilings ?? []).forEach((s) => add(s.x, 0, s.w, 64));
    (levelDef.fakeDoors ?? []).forEach((s) => add(s.x, s.y - 22, 34, 80));
    add(levelDef.goal.x, levelDef.goal.y - 22, 34, 80);
    if (levelDef.goal.run) add(levelDef.goal.run.tx, levelDef.goal.run.ty - 22, 34, 80);

    const blocked = (x: number, y: number) => {
      for (const a of avoid) {
        if (x > a[0] && x < a[0] + a[2] && y > a[1] && y < a[1] + a[3]) return true;
      }
      return false;
    };

    b.lineCap = 'round';
    b.lineJoin = 'round';
    // Very faint notebook pencil accents so the graph paper stays clean and uncluttered
    for (let k = 0; k < 2; k++) {
      const cx = 110 + r() * 580;
      const cy = 95 + r() * 190;
      const rad = 36 + r() * 42;
      const tone = 0.02 + r() * 0.02;
      for (let n = 0; n < 34; n++) {
        const ang0 = r() * Math.PI * 2;
        const rr = rad * Math.sqrt(r());
        let x = cx + Math.cos(ang0) * rr;
        let y = cy + Math.sin(ang0) * rr;
        if (blocked(x, y)) continue;
        b.beginPath();
        b.moveTo(x, y);
        for (let s = 0; s < 10; s++) {
          const ang = nz(x * 0.007, y * 0.007) * 12.566;
          x += Math.cos(ang) * 3;
          y += Math.sin(ang) * 3;
          if (blocked(x, y)) break;
          b.lineTo(x, y);
        }
        b.strokeStyle = `rgba(${TROLL_COLORS.pencilRgb},${tone})`;
        b.lineWidth = 0.9 + r() * 0.4;
        b.stroke();
      }
    }

    // One ultra-faint margin spiral doodle away from gameplay
    for (let k = 0; k < 1; k++) {
      const x = 120 + r() * 560;
      const y = 95 + r() * 180;
      if (blocked(x, y)) continue;
      const rad = 5 + r() * 5;
      b.beginPath();
      for (let t = 0; t <= 12; t += 0.4) {
        const q = rad * (0.4 + (t / 12) * 0.7);
        b.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q * 0.85);
      }
      b.strokeStyle = `rgba(${TROLL_COLORS.pencilRgb},0.065)`;
      b.lineWidth = 1.2;
      b.stroke();
    }

    this.bgCache.set(levelIndex, c);
    return c;
  }

  private drawInkRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    seed: number,
    fill: string,
    lw = 3,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + wob(seed, 1), y + wob(seed, 2));
    ctx.lineTo(x + w + wob(seed, 3), y + wob(seed, 4));
    ctx.lineTo(x + w + wob(seed, 5), y + h + wob(seed, 6));
    ctx.lineTo(x + wob(seed, 7), y + h + wob(seed, 8));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = TROLL_COLORS.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  private drawHatch(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    gap = 10,
    alpha = 0.14,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = `rgba(${TROLL_COLORS.pencilRgb},${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = -h; k < w; k += gap) {
      ctx.moveTo(x + k, y + h);
      ctx.lineTo(x + k + h, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawSpikes(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    heightPx: number,
    rise: number,
  ): void {
    const n = Math.max(1, Math.round(w / 18));
    const tw = w / n;
    const th = heightPx * rise;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      ctx.moveTo(x + i * tw, y);
      ctx.lineTo(x + i * tw + tw / 2, y - th);
      ctx.lineTo(x + (i + 1) * tw, y);
    }
    ctx.fillStyle = TROLL_COLORS.danger;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TROLL_COLORS.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  /**
   * Real and fake doors are intentionally drawn identically so the level lies cleanly.
   */
  private drawDoor(ctx: CanvasRenderingContext2D, d: TrollRect): void {
    const { x, y, w, h } = d;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + 16);
    ctx.quadraticCurveTo(x + w / 2, y - 12, x + w, y + 16);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fillStyle = TROLL_COLORS.doorGreen;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = TROLL_COLORS.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner subtle arch highlight
    ctx.beginPath();
    ctx.moveTo(x + 5, y + h - 4);
    ctx.lineTo(x + 5, y + 18);
    ctx.quadraticCurveTo(x + w / 2, y - 3, x + w - 5, y + 18);
    ctx.strokeStyle = 'rgba(247,251,253,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Doorknob (identical side for both fake & real doors)
    ctx.beginPath();
    ctx.arc(x + w - 8, y + h * 0.58, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = TROLL_COLORS.highlight;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = TROLL_COLORS.ink;
    ctx.stroke();

    ctx.fillStyle = TROLL_COLORS.ink;
    ctx.font = 'bold 12px "Segoe Print", "Comic Sans MS", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', x + w / 2, y - 6);
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, state: TrollRuntimeState, timeSec: number): void {
    const p = state.player;
    const cx = p.x + p.w / 2;
    const base = p.y + p.h;
    let sx = 1 + p.squash * 0.5;
    let sy = 1 - p.squash * 0.5;
    if (!p.onGround) {
      const st = Math.min(0.24, Math.abs(p.vy) / 2400);
      sx -= st;
      sy += st;
    } else if (Math.abs(p.vx) < 15) {
      // Gentle idle breathing bob
      const breath = Math.sin(timeSec * 3.8) * 0.025;
      sx += breath;
      sy -= breath;
    }

    ctx.save();
    ctx.translate(cx, base);
    ctx.scale(sx, sy);

    // Subtle tiny running feet
    if (p.onGround && Math.abs(p.vx) > 25) {
      const swing = Math.sin(p.runAnim * 1.9) * 4;
      ctx.fillStyle = '#080e1c';
      ctx.beginPath();
      ctx.arc(-4 + swing, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(4 - swing, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Deep dark ink body capsule with crisp outer edge for strong contrast on paper
    const w = p.w;
    const h = p.h;
    const r = 9;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + r, -h);
    ctx.arcTo(w / 2, -h, w / 2, 0, r);
    ctx.arcTo(w / 2, 0, -w / 2, 0, 4);
    ctx.arcTo(-w / 2, 0, -w / 2, -h, 4);
    ctx.arcTo(-w / 2, -h, w / 2, -h, r);
    ctx.closePath();
    ctx.fillStyle = '#0a1122';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#040710';
    ctx.stroke();

    // Expressive eyes looking in running direction
    const look =
      Math.max(-1, Math.min(1, p.vx / TROLL_PHYSICS.speed)) * 1.8 + p.face * 0.7;
    const eyeY = -h * 0.64;
    const pupilDrop = p.vy > 200 ? 1.2 : p.vy < -200 ? -0.9 : 0;
    for (const ex of [-4.5, 4.5]) {
      ctx.beginPath();
      ctx.arc(ex + look * 0.35, eyeY, 4.1, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + look, eyeY + pupilDrop, 1.9, 0, Math.PI * 2);
      ctx.fillStyle = '#060a14';
      ctx.fill();
    }

    // High-contrast yellow scarf stripe matching the Troll home showcase character
    ctx.fillStyle = TROLL_COLORS.highlight;
    ctx.fillRect(-w / 2 + 2, -9, w - 4, 2.8);

    ctx.restore();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    state: TrollRuntimeState,
    timeSec: number,
    options?: { reducedMotion?: boolean; levelDef?: TrollLevelDef },
  ): void {
    const levelDef = options?.levelDef ?? TROLL_LEVELS[state.levelIndex];
    const bg = this.getOrBuildBg(state.levelIndex, levelDef);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);

    ctx.save();
    if (state.shake > 0 && !options?.reducedMotion) {
      ctx.translate(
        (Math.random() - 0.5) * 28 * state.shake,
        (Math.random() - 0.5) * 28 * state.shake,
      );
    }

    // Solid platforms
    for (const s of state.solids) {
      this.drawInkRect(ctx, s.x, s.y, s.w, s.h, s.x + s.y, TROLL_COLORS.paperHi, 3);
      this.drawHatch(ctx, s.x, s.y + 6, s.w, s.h - 6, 10, 0.14);
    }

    // Vanishing platforms — intentionally look EXACTLY like solid until armed!
    for (const v of state.vanish) {
      if (v.state === 'gone') continue;
      ctx.save();
      if (v.state === 'armed' && !options?.reducedMotion) {
        const urgency = 1 - Math.max(0, v.t / TROLL_PHYSICS.vanishDelaySec);
        ctx.translate(
          (Math.random() - 0.5) * (2.5 + urgency * 3),
          (Math.random() - 0.5) * 2,
        );
      }
      this.drawInkRect(ctx, v.x, v.y, v.w, v.h, v.x + v.y, TROLL_COLORS.paperHi, 3);
      this.drawHatch(ctx, v.x, v.y + 6, v.w, v.h - 6, 10, 0.14);
      // Tiny fracture ink line only once armed so player gets reactive feedback
      if (v.state === 'armed') {
        ctx.strokeStyle = TROLL_COLORS.danger;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(v.x + v.w * 0.25, v.y + 2);
        ctx.lineTo(v.x + v.w * 0.45, v.y + Math.min(18, v.h * 0.4));
        ctx.lineTo(v.x + v.w * 0.38, v.y + Math.min(34, v.h * 0.72));
        ctx.moveTo(v.x + v.w * 0.7, v.y + 2);
        ctx.lineTo(v.x + v.w * 0.58, v.y + Math.min(16, v.h * 0.35));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Falling ceilings (heavy hanging ink block with stone-fissure crack & warning underside teeth)
    for (const c of state.ceilings) {
      this.drawInkRect(ctx, c.x, c.y - 4, c.w, c.h + 4, c.seed, TROLL_COLORS.ink, 3);
      ctx.strokeStyle = 'rgba(247,251,253,0.48)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x + c.w * 0.24, c.y + 8);
      ctx.lineTo(c.x + c.w * 0.42, c.y + 24);
      ctx.lineTo(c.x + c.w * 0.36, c.y + 38);
      ctx.lineTo(c.x + c.w * 0.56, c.y + 52);
      ctx.moveTo(c.x + c.w * 0.42, c.y + 24);
      ctx.lineTo(c.x + c.w * 0.68, c.y + 31);
      ctx.stroke();
      // Subtle red bottom edge hazard bar
      ctx.fillStyle = TROLL_COLORS.danger;
      ctx.fillRect(c.x + 2, c.y + c.h - 4, c.w - 4, 3);
    }

    // Static spikes & popup spikes
    for (const s of state.spikes) {
      this.drawSpikes(ctx, s.x, s.y, s.w, TROLL_PHYSICS.spikeHeightPx + 4, 1);
    }
    for (const o of state.popups) {
      if (o.rise > 0) {
        this.drawSpikes(ctx, o.x, o.y, o.w, TROLL_PHYSICS.popupHeightPx + 2, o.rise);
      }
    }

    // Fake doors and real goal door (identical appearance)
    for (const f of state.fakeDoors) {
      this.drawDoor(ctx, f);
    }
    this.drawDoor(ctx, state.goal);

    // Player
    if (!state.player.dead) {
      this.drawPlayer(ctx, state, timeSec);
    }

    // Death burst particles
    for (const q of state.particles) {
      const alpha = Math.max(0, Math.min(1, q.life / Math.max(0.05, q.maxLife * 0.6)));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
