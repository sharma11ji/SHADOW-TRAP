import {
  pickTrollDeathLine,
  TROLL_COLORS,
  TROLL_GROUND_Y,
  TROLL_LEVELS,
  TROLL_PHYSICS,
  TROLL_SHY_DOOR_TOAST,
  TROLL_WIDTH,
} from './levels';
import type {
  TrollDeathCause,
  TrollInputState,
  TrollLevelDef,
  TrollRect,
  TrollRuntimeState,
} from './types';

export function approach(a: number, b: number, delta: number): number {
  return a < b ? Math.min(a + delta, b) : Math.max(a - delta, b);
}

export function rectsOverlap(a: TrollRect, b: TrollRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function shrinkRect(r: TrollRect, margin: number): TrollRect {
  return {
    x: r.x + margin,
    y: r.y + margin,
    w: Math.max(0, r.w - 2 * margin),
    h: Math.max(0, r.h - 2 * margin),
  };
}

export function createTrollInput(): TrollInputState {
  return { left: false, right: false, jump: false, jumpBuffered: 0 };
}

export function queueTrollJump(input: TrollInputState): void {
  input.jumpBuffered = TROLL_PHYSICS.jumpBufferSec;
}

export function createTrollState(
  levelIndex: number,
  options?: { levelDeaths?: number; elapsedSec?: number; levelDef?: TrollLevelDef },
): TrollRuntimeState {
  const safeIndex = Math.max(0, Math.min(TROLL_LEVELS.length - 1, levelIndex));
  const d = options?.levelDef ?? TROLL_LEVELS[safeIndex];
  const gx = d.goal.x;
  const gy = d.goal.y;

  return {
    levelIndex: safeIndex,
    elapsedSec: options?.elapsedSec ?? 0,
    levelDeaths: options?.levelDeaths ?? 0,
    solids: d.solids.map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h })),
    vanish: (d.vanish ?? []).map((v) => ({
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      state: 'idle',
      t: 0,
    })),
    spikes: (d.spikes ?? []).map((s) => ({ x: s.x, y: s.y, w: s.w })),
    popups: (d.popups ?? []).map((p) => ({ x: p.x, y: p.y, w: p.w, on: false, rise: 0 })),
    ceilings: (d.ceilings ?? []).map((c, idx) => ({
      x: c.x,
      y: 0,
      w: c.w,
      h: TROLL_PHYSICS.ceilingHeightPx,
      trig: c.trig,
      state: 'hang',
      seed: idx + 3,
    })),
    fakeDoors: (d.fakeDoors ?? []).map((f) => ({
      x: f.x,
      y: f.y,
      w: TROLL_PHYSICS.doorW,
      h: TROLL_PHYSICS.doorH,
    })),
    goal: {
      x: gx,
      y: gy,
      w: TROLL_PHYSICS.doorW,
      h: TROLL_PHYSICS.doorH,
      run: d.goal.run
        ? {
            tx: d.goal.run.tx,
            ty: d.goal.run.ty,
            range: d.goal.run.range,
            fx: gx,
            fy: gy,
            state: 0,
            t: 0,
          }
        : null,
    },
    player: {
      x: d.start[0],
      y: d.start[1],
      w: TROLL_PHYSICS.playerW,
      h: TROLL_PHYSICS.playerH,
      vx: 0,
      vy: 0,
      onGround: false,
      face: 1,
      coyote: 0,
      squash: 0,
      dead: false,
      deadT: 0,
      jumping: false,
      runAnim: 0,
    },
    particles: [],
    shake: 0,
    won: false,
    events: [],
  };
}

export function resetTrollLevelInPlace(
  state: TrollRuntimeState,
  levelDef?: TrollLevelDef,
): void {
  const next = createTrollState(state.levelIndex, {
    levelDeaths: state.levelDeaths,
    elapsedSec: state.elapsedSec,
    levelDef,
  });
  Object.assign(state, next);
}

export function getActiveSolids(state: TrollRuntimeState): TrollRect[] {
  const solids: TrollRect[] = state.solids.slice();
  for (const v of state.vanish) {
    if (v.state !== 'gone') solids.push(v);
  }
  for (const c of state.ceilings) {
    if (c.state === 'rest') solids.push(c);
  }
  return solids;
}

function updateParticles(state: TrollRuntimeState, dt: number): void {
  const arr = state.particles;
  let write = 0;
  for (let i = 0; i < arr.length; i++) {
    const q = arr[i];
    q.life -= dt;
    if (q.life <= 0) continue;
    q.vy += 1400 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    arr[write++] = q;
  }
  arr.length = write;
}

export function triggerTrollDeath(
  state: TrollRuntimeState,
  cause: TrollDeathCause,
  opts?: { reducedMotion?: boolean; randomFn?: () => number },
): boolean {
  if (state.player.dead || state.won) return false;
  const rnd = opts?.randomFn ?? Math.random;
  state.player.dead = true;
  state.player.deadT = TROLL_PHYSICS.respawnDelaySec;
  state.levelDeaths += 1;
  state.shake = opts?.reducedMotion ? 0 : 0.42;

  const cx = state.player.x + state.player.w / 2;
  const cy = state.player.y + state.player.h / 2;
  for (let i = 0; i < 28; i++) {
    const a = rnd() * Math.PI * 2;
    const speed = 80 + rnd() * 320;
    const life = 0.65 + rnd() * 0.5;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 120,
      life,
      maxLife: life,
      r: 2 + rnd() * 4,
      color: i % 3 === 0 ? TROLL_COLORS.danger : TROLL_COLORS.ink,
    });
  }

  state.events.push({
    type: 'death',
    cause,
    toast: pickTrollDeathLine(cause, rnd),
  });
  return true;
}

/**
 * Advances Troll Mode simulation by one fixed sub-step (dt <= 1/60 s).
 */
export function stepTrollState(
  state: TrollRuntimeState,
  input: TrollInputState,
  dt: number,
  opts?: { reducedMotion?: boolean; randomFn?: () => number; levelDef?: TrollLevelDef },
): void {
  state.events.length = 0;
  if (state.won) return;

  const p = state.player;
  state.shake = Math.max(0, state.shake - dt);
  updateParticles(state, dt);

  if (p.dead) {
    p.deadT -= dt;
    if (p.deadT <= 0) {
      resetTrollLevelInPlace(state, opts?.levelDef);
      state.events.push({ type: 'respawn' });
    }
    return;
  }

  state.elapsedSec += dt;

  // Horizontal movement
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) {
    const accel = p.onGround ? TROLL_PHYSICS.groundAccel : TROLL_PHYSICS.airAccel;
    p.vx = approach(p.vx, dir * TROLL_PHYSICS.speed, accel * dt);
    p.face = dir > 0 ? 1 : -1;
  } else {
    const fric = p.onGround ? TROLL_PHYSICS.groundFriction : TROLL_PHYSICS.airFriction;
    p.vx = approach(p.vx, 0, fric * dt);
  }

  // Coyote time & jump buffer
  p.coyote = p.onGround ? TROLL_PHYSICS.coyoteSec : Math.max(0, p.coyote - dt);
  input.jumpBuffered = Math.max(0, input.jumpBuffered - dt);
  if (input.jumpBuffered > 0 && p.coyote > 0) {
    p.vy = -TROLL_PHYSICS.jumpVelocity;
    p.onGround = false;
    p.coyote = 0;
    input.jumpBuffered = 0;
    p.jumping = true;
    p.squash = -0.25;
    state.events.push({ type: 'jump' });
  }

  // Variable jump height cut
  if (!input.jump && p.vy < TROLL_PHYSICS.jumpCutVelocity && p.jumping) {
    p.vy = TROLL_PHYSICS.jumpCutVelocity;
  }

  p.vy = Math.min(TROLL_PHYSICS.maxFallSpeed, p.vy + TROLL_PHYSICS.gravity * dt);

  const solids = getActiveSolids(state);

  // Move X + resolve collisions
  p.x += p.vx * dt;
  for (const s of solids) {
    if (rectsOverlap(p, s)) {
      if (p.vx > 0) p.x = s.x - p.w;
      else if (p.vx < 0) p.x = s.x + s.w;
      p.vx = 0;
    }
  }
  if (p.x < 0) {
    p.x = 0;
    p.vx = 0;
  } else if (p.x + p.w > TROLL_WIDTH) {
    p.x = TROLL_WIDTH - p.w;
    p.vx = 0;
  }

  // Move Y + resolve collisions (prevent tunneling with small fixed dt)
  const wasGround = p.onGround;
  const vyBefore = p.vy;
  p.y += p.vy * dt;
  p.onGround = false;
  for (const s of solids) {
    if (rectsOverlap(p, s)) {
      if (p.vy > 0) {
        p.y = s.y - p.h;
        p.onGround = true;
      } else if (p.vy < 0) {
        p.y = s.y + s.h;
      }
      p.vy = 0;
    }
  }

  if (p.onGround) {
    p.jumping = false;
    if (!wasGround && vyBefore > 250) {
      p.squash = 0.3;
    }
    if (Math.abs(p.vx) > 20) {
      p.runAnim += dt * (Math.abs(p.vx) / 22);
    } else {
      p.runAnim = 0;
    }
  }
  p.squash = approach(p.squash, 0, dt * 2.4);

  // Vanishing platforms (arm on standing, vanish after 0.5s)
  if (p.onGround) {
    for (const v of state.vanish) {
      if (
        v.state === 'idle' &&
        Math.abs(p.y + p.h - v.y) < 0.75 &&
        p.x + p.w > v.x &&
        p.x < v.x + v.w
      ) {
        v.state = 'armed';
        v.t = TROLL_PHYSICS.vanishDelaySec;
        state.events.push({ type: 'trap_crack' });
      }
    }
  }
  for (const v of state.vanish) {
    if (v.state === 'armed') {
      v.t -= dt;
      if (v.t <= 0) {
        v.state = 'gone';
        if (!opts?.reducedMotion) state.shake = Math.max(state.shake, 0.08);
      }
    }
  }

  const hazardPlayer = shrinkRect(p, TROLL_PHYSICS.hazardShrinkPx);

  // Falling ceilings
  for (const c of state.ceilings) {
    if (c.state === 'hang' && p.x >= c.trig) {
      c.state = 'fall';
      state.events.push({ type: 'trap_ceiling' });
    }
    if (c.state === 'fall') {
      c.y += TROLL_PHYSICS.ceilingFallSpeed * dt;
      let landed = false;
      if (c.y + c.h >= TROLL_GROUND_Y) {
        c.y = TROLL_GROUND_Y - c.h;
        landed = true;
      }
      if (rectsOverlap(hazardPlayer, c)) {
        triggerTrollDeath(state, 'ceiling', opts);
        return;
      }
      if (landed) {
        c.state = 'rest';
        state.shake = Math.max(state.shake, opts?.reducedMotion ? 0 : 0.16);
        state.events.push({ type: 'ceiling_land' });
      }
    }
  }

  // Popup spikes
  const pcx = p.x + p.w / 2;
  for (const o of state.popups) {
    if (!o.on && Math.abs(pcx - (o.x + o.w / 2)) < TROLL_PHYSICS.popupTriggerRangePx) {
      o.on = true;
      state.events.push({ type: 'trap_popup' });
    }
    if (o.on) {
      o.rise = Math.min(1, o.rise + dt / TROLL_PHYSICS.popupRiseSec);
    }
    if (
      o.rise > TROLL_PHYSICS.popupLethalRatio &&
      rectsOverlap(hazardPlayer, {
        x: o.x + 5,
        y: o.y - TROLL_PHYSICS.popupHeightPx * o.rise,
        w: o.w - 10,
        h: TROLL_PHYSICS.popupHeightPx * o.rise,
      })
    ) {
      triggerTrollDeath(state, 'popup', opts);
      return;
    }
  }

  // Static spikes
  for (const s of state.spikes) {
    if (
      rectsOverlap(hazardPlayer, {
        x: s.x + 5,
        y: s.y - TROLL_PHYSICS.spikeHeightPx,
        w: s.w - 10,
        h: TROLL_PHYSICS.spikeHeightPx,
      })
    ) {
      triggerTrollDeath(state, 'spike', opts);
      return;
    }
  }

  // Fake doors (identical to real door, instant death on touch)
  for (const f of state.fakeDoors) {
    if (rectsOverlap(hazardPlayer, shrinkRect(f, 4))) {
      triggerTrollDeath(state, 'fake', opts);
      return;
    }
  }

  // Shy goal door
  const g = state.goal;
  if (g.run) {
    const r = g.run;
    const dist = Math.hypot(pcx - (g.x + g.w / 2), p.y + p.h / 2 - (g.y + g.h / 2));
    if (r.state === 0 && dist < r.range) {
      r.state = 1;
      r.t = 0;
      state.events.push({ type: 'door_shy', toast: TROLL_SHY_DOOR_TOAST });
    }
    if (r.state === 1) {
      r.t += dt / TROLL_PHYSICS.shySlideSec;
      const k = Math.min(1, r.t);
      const e = k * k * (3 - 2 * k); // smoothstep easing
      g.x = r.fx + (r.tx - r.fx) * e;
      g.y = r.fy + (r.ty - r.fy) * e;
      if (k >= 1) {
        r.state = 2;
      }
    }
  }

  // Real goal door (cannot be entered while sliding)
  if ((!g.run || g.run.state !== 1) && rectsOverlap(shrinkRect(p, 3), shrinkRect(g, 4))) {
    state.won = true;
    state.events.push({ type: 'win' });
    return;
  }

  // Fall kill
  if (p.y > TROLL_PHYSICS.fallKillY) {
    triggerTrollDeath(state, 'fall', opts);
  }
}

/**
 * Steps simulation with a clamped fixed-timestep accumulator so game speed
 * is identical on 60Hz, 90Hz, and 120Hz displays.
 */
export function advanceTrollAccumulator(
  accumulator: number,
  frameDtSec: number,
  stepFn: (dt: number) => void,
): number {
  const clamped = Math.min(TROLL_PHYSICS.maxFrameDt, Math.max(0, frameDtSec));
  let acc = accumulator + clamped;
  const fixedDt = TROLL_PHYSICS.fixedDt;
  let guard = 0;
  while (acc >= fixedDt && guard < 8) {
    stepFn(fixedDt);
    acc -= fixedDt;
    guard++;
  }
  return acc;
}
