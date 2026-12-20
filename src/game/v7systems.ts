import type {
  AttackKind,
  BossKind,
  BossWeaknessKind,
  EnemyDef,
  GameEventType,
  LevelDef,
  LightBeamSegment,
  RuntimeBreakable,
  RuntimeDoor,
  RuntimeEnemy,
  RuntimeLever,
  RuntimeLightNode,
  RuntimePlatform,
  RuntimePushBlock,
  RuntimeSymbolPillar,
  SimulationState,
  WeaponId,
} from './types';

// ============================================================================
// CALLBACK INTERFACE FOR ENGINE DECOUPLING
// ============================================================================

export interface V7WorldCallbacks {
  pushEvent: (sim: SimulationState, type: GameEventType, intensity?: number) => void;
  spawnParticles: (
    sim: SimulationState,
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    gravity?: number,
    sizeMin?: number,
    sizeMax?: number,
  ) => void;
  spawnShockwave: (
    sim: SimulationState,
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    duration?: number,
  ) => void;
  spawnFloatingText: (sim: SimulationState, x: number, y: number, text: string, color: string) => void;
  addTrauma: (sim: SimulationState, amount: number) => void;
  damageEnemy: (
    sim: SimulationState,
    e: RuntimeEnemy,
    damage: number,
    isCrit: boolean,
    armorBreak: boolean,
    attackerX: number,
    knockbackForce: number,
  ) => void;
  damageBoss: (sim: SimulationState, amount: number, isCritWindow: boolean, stunBreak?: boolean) => void;
  damageBreakable: (sim: SimulationState, br: RuntimeBreakable, damage: number) => void;
  triggerPlayerHit: (sim: SimulationState, reason: string) => void;
}

// ============================================================================
// GEOMETRY & BROADPHASE CULLING HELPERS (ANDROID PERFORMANCE)
// ============================================================================

export function aabbOverlapV7(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function isEntityInActiveBand(
  x: number,
  camX: number,
  viewportW: number,
  margin = 420,
): boolean {
  return x >= camX - margin && x <= camX + viewportW + margin;
}

export function isBreakableSolid(br: RuntimeBreakable): boolean {
  return !br.broken && br.kind === 'breakable_wall';
}

export function isDoorSolid(door: RuntimeDoor): boolean {
  return !door.open && door.openProgress < 0.7;
}

// ============================================================================
// LINE-OF-SIGHT & STEALTH SYSTEM
// ============================================================================

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-6) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

export function hasLineOfSight(
  sim: SimulationState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);

  for (const plat of sim.platforms) {
    if (plat.kind === 'crumble' && plat.crumbleState === 'fallen') continue;
    if (plat.kind === 'fragile_bridge' && plat.crumbleState === 'fallen') continue;
    if (plat.kind === 'gate_barrier' && plat.gateOpen) continue;
    if (plat.x > maxX || plat.x + plat.w < minX || plat.y > maxY || plat.y + plat.h < minY) continue;
    if (segmentIntersectsRect(x1, y1, x2, y2, plat.x, plat.y, plat.w, plat.h)) {
      return false;
    }
  }
  for (const br of sim.breakables) {
    if (!isBreakableSolid(br)) continue;
    if (br.x > maxX || br.x + br.w < minX || br.y > maxY || br.y + br.h < minY) continue;
    if (segmentIntersectsRect(x1, y1, x2, y2, br.x, br.y, br.w, br.h)) {
      return false;
    }
  }
  for (const door of sim.doors) {
    if (!isDoorSolid(door)) continue;
    if (door.x > maxX || door.x + door.w < minX || door.y > maxY || door.y + door.h < minY) continue;
    if (segmentIntersectsRect(x1, y1, x2, y2, door.x, door.y, door.w, door.h)) {
      return false;
    }
  }
  return true;
}

export function updatePlayerStealthState(sim: SimulationState, dt: number): void {
  const p = sim.player;
  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.h * 0.5;
  let insideZone = false;
  for (const z of sim.shadowZones) {
    if (cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h) {
      insideZone = true;
      break;
    }
  }

  const attacking = p.attack.kind !== 'none' && p.attack.timer > 0;
  const speed = Math.abs(p.vx);
  const quiet = p.isSliding || speed < 115;
  const concealed = insideZone && quiet && !attacking;
  p.isHiddenInShadow = concealed;

  if (concealed) {
    p.stealthBonusTimer = 0.85;
  } else {
    p.stealthBonusTimer = Math.max(0, (p.stealthBonusTimer ?? 0) - dt);
  }

  // Decay noise level smoothly
  const baseNoise = p.isSliding ? 0.08 : p.onGround ? Math.min(0.65, speed / 420) : 0.15;
  const currentNoise = p.noiseLevel ?? 0;
  p.noiseLevel = Math.max(baseNoise, currentNoise - dt * 1.8);

  // Update active noise pulse rings
  for (const np of sim.noisePulses) {
    if (!np.active) continue;
    np.life -= dt;
    if (np.life <= 0) {
      np.active = false;
      continue;
    }
    const prog = 1 - np.life / np.maxLife;
    np.radius = np.maxRadius * prog;
  }
}

export function emitNoisePulse(
  sim: SimulationState,
  x: number,
  y: number,
  maxRadius: number,
  alertBoost = 55,
): void {
  const slot = sim.noisePulses.find((n) => !n.active) ?? sim.noisePulses[0];
  if (slot) {
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = 12;
    slot.maxRadius = maxRadius;
    slot.maxLife = 0.38;
    slot.life = 0.38;
  }

  sim.player.noiseLevel = Math.min(1, Math.max(sim.player.noiseLevel ?? 0, maxRadius / 260));

  // Alert enemies within hearing radius (even if facing away!)
  const rSq = maxRadius * maxRadius;
  for (const e of sim.enemies) {
    if (e.dead) continue;
    const dx = x - (e.x + 18);
    const dy = y - (e.y + 18);
    if (dx * dx + dy * dy <= rSq) {
      const dist = Math.sqrt(dx * dx + dy * dy);
      const falloff = 1 - dist / Math.max(1, maxRadius);
      const gain = Math.max(18, alertBoost * (0.45 + 0.55 * falloff));
      e.alertness = Math.min(100, (e.alertness ?? 0) + gain);
      e.investigateX = x;
      e.lastSeenPlayerX = x;
      if (e.state === 'patrol' && (e.alertness ?? 0) >= 42) {
        e.state = 'search';
        e.searchTimer = 2.6;
        e.stateTimer = 2.6;
        e.facing = dx >= 0 ? 1 : -1;
      }
    }
  }
}

export function isPlayerStealthHidden(sim: SimulationState): boolean {
  return sim.player.invisTimer > 0 || Boolean(sim.player.isHiddenInShadow);
}

/**
 * Checks if an enemy can visually detect the player via directional vision cone + LOS,
 * or proximity hearing. Returns true if enemy spots the player this tick.
 */
export function evaluateEnemyVision(
  sim: SimulationState,
  e: RuntimeEnemy,
  dt: number,
  baseRange: number,
): boolean {
  const p = sim.player;
  if (p.invisTimer > 0) {
    e.alertness = Math.max(0, (e.alertness ?? 0) - dt * 65);
    return false;
  }

  const ex = e.x + 18;
  const ey = e.y + 16;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;
  const dx = px - ex;
  const dy = py - ey;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // If player is concealed inside a shadow hiding zone, vision range shrinks drastically unless nearly touching!
  const effectiveRange = p.isHiddenInShadow ? 42 : e.visionRange ?? baseRange;
  if (absDx > effectiveRange || absDy > 145) {
    e.alertness = Math.max(0, (e.alertness ?? 0) - dt * 28);
    return false;
  }

  const inFront = (dx >= 0 && e.facing === 1) || (dx <= 0 && e.facing === -1);
  // Enemies notice very close noisy players behind them, otherwise rely on forward vision cone
  const behindNoticeRange = p.isSliding ? 34 : 96;
  const canSenseDirection = inFront || absDx <= behindNoticeRange || e.state === 'chase' || e.state === 'attack';

  if (!canSenseDirection) {
    e.alertness = Math.max(0, (e.alertness ?? 0) - dt * 22);
    return false;
  }

  const los = hasLineOfSight(sim, ex, ey, px, py);
  if (!los) {
    e.alertness = Math.max(0, (e.alertness ?? 0) - dt * 32);
    return false;
  }

  // Instant lock if very close or already chasing, otherwise fast alertness ramp
  const closeFactor = absDx < 155 ? 2.6 : 1.35;
  const prevAlert = e.alertness ?? 0;
  e.alertness = Math.min(100, prevAlert + dt * 110 * closeFactor);
  e.lastSeenPlayerX = px;
  e.investigateX = px;
  return e.alertness >= 65 || absDx < 165;
}

/**
 * Stealth Takedown check: attacking an unaware enemy from behind or out of a shadow zone/invisibility!
 */
export function isStealthTakedownEligible(
  sim: SimulationState,
  e: RuntimeEnemy,
  attackerX: number,
): boolean {
  if (e.dead) return false;
  const unaware =
    (e.state === 'patrol' || e.state === 'search') && (e.alertness ?? 0) < 75;
  if (!unaware) return false;

  const ex = e.x + 18;
  const fromBehind = (attackerX < ex && e.facing === 1) || (attackerX > ex && e.facing === -1);
  const fromShadow =
    Boolean(sim.player.isHiddenInShadow) ||
    (sim.player.stealthBonusTimer ?? 0) > 0 ||
    sim.player.invisTimer > 0;

  return fromBehind || fromShadow;
}

// ============================================================================
// SMART ENEMY AI: OBSTACLE & LEDGE AVOIDANCE
// ============================================================================

export function hasFloorAhead(
  sim: SimulationState,
  x: number,
  y: number,
  ew: number,
  eh: number,
  dir: 1 | -1,
): boolean {
  const probeX = dir === 1 ? x + ew + 10 : x - 10;
  const probeY = y + eh + 14;
  for (const plat of sim.platforms) {
    if (plat.kind === 'crumble' && plat.crumbleState === 'fallen') continue;
    if (plat.kind === 'fragile_bridge' && plat.crumbleState === 'fallen') continue;
    if (plat.kind === 'gate_barrier' && plat.gateOpen) continue;
    if (probeX >= plat.x && probeX <= plat.x + plat.w && probeY >= plat.y && probeY <= plat.y + plat.h + 20) {
      return true;
    }
  }
  return false;
}

export function hasObstacleAhead(
  sim: SimulationState,
  x: number,
  y: number,
  ew: number,
  eh: number,
  dir: 1 | -1,
): 'none' | 'wall' | 'hazard' {
  const probeX = dir === 1 ? x + ew + 2 : x - 26;
  const probeW = 24;
  // Check traps ahead
  for (const tr of sim.traps) {
    if (tr.kind === 'spikes' || tr.kind === 'timed_spikes') {
      if (tr.state === 'idle') continue;
      if (aabbOverlapV7(probeX, y + eh - 22, probeW, 24, tr.x, tr.y, tr.w, tr.h)) {
        return 'hazard';
      }
    }
  }
  // Check closed doors & solid breakable walls
  for (const door of sim.doors) {
    if (!isDoorSolid(door)) continue;
    if (aabbOverlapV7(probeX, y + 4, probeW, eh - 8, door.x, door.y, door.w, door.h)) {
      return 'wall';
    }
  }
  for (const br of sim.breakables) {
    if (!isBreakableSolid(br)) continue;
    if (aabbOverlapV7(probeX, y + 4, probeW, eh - 8, br.x, br.y, br.w, br.h)) {
      return 'wall';
    }
  }
  return 'none';
}

// ============================================================================
// EXPLOSIVE BARREL DETONATION (DESTRUCTIBLE ENVIRONMENT)
// ============================================================================

export function detonateExplosiveBarrel(
  sim: SimulationState,
  barrel: RuntimeBreakable,
  cb: V7WorldCallbacks,
): void {
  const cx = barrel.x + barrel.w * 0.5;
  const cy = barrel.y + barrel.h * 0.5;
  const radius = barrel.explosionRadius ?? 148;
  const rSq = radius * radius;

  cb.addTrauma(sim, 0.58);
  cb.spawnShockwave(sim, cx, cy, radius, '#FB923C', 0.45);
  cb.spawnShockwave(sim, cx, cy, radius * 0.65, '#FDE047', 0.32);
  cb.spawnParticles(sim, cx, cy, 28, '#F97316', 80, 320, 220, 3, 6.5);
  cb.spawnParticles(sim, cx, cy, 16, '#FDE047', 60, 260, 120, 2.5, 5);
  cb.spawnFloatingText(sim, cx, cy - 26, 'BOOM!', '#FB923C');
  cb.pushEvent(sim, 'barrel_explode', 1);
  emitNoisePulse(sim, cx, cy, 340, 95);

  // Damage enemies in blast radius
  for (const e of sim.enemies) {
    if (e.dead) continue;
    const ex = e.x + 18;
    const ey = e.y + 18;
    const dSq = (ex - cx) * (ex - cx) + (ey - cy) * (ey - cy);
    if (dSq <= rSq) {
      cb.damageEnemy(sim, e, 110, true, true, cx, 420);
    }
  }

  // Damage & stun Boss if in blast radius!
  const b = sim.boss;
  if (b && b.state !== 'defeated' && b.state !== 'intro') {
    const bx = b.x + b.w * 0.5;
    const by = b.y + b.h * 0.5;
    const dSq = (bx - cx) * (bx - cx) + (by - cy) * (by - cy);
    if (dSq <= (radius + b.w * 0.5) * (radius + b.w * 0.5)) {
      b.guardTimer = 0;
      b.armorBroken = true;
      b.stunTimer = 2.6;
      b.state = 'stunned';
      b.stateTimer = 2.6;
      b.critWindowTimer = 3.2;
      cb.damageBoss(sim, 2, true, true);
      cb.spawnFloatingText(sim, bx, b.y - 34, 'BARREL STUN! ARMOR SHATTERED', '#FDE047');
      cb.pushEvent(sim, 'boss_stun', 1);
    }
  }

  // Chain-react other breakables (barrels, walls, crates)
  for (const other of sim.breakables) {
    if (other.broken || other.id === barrel.id) continue;
    const ox = other.x + other.w * 0.5;
    const oy = other.y + other.h * 0.5;
    if ((ox - cx) * (ox - cx) + (oy - cy) * (oy - cy) <= rSq) {
      cb.damageBreakable(sim, other, 120);
    }
  }

  // Hurt player ONLY if standing dangerously close (< 45% radius)
  const px = sim.player.x + sim.player.w * 0.5;
  const py = sim.player.y + sim.player.h * 0.5;
  const pDistSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
  if (pDistSq <= (radius * 0.44) * (radius * 0.44)) {
    cb.triggerPlayerHit(sim, 'Caught in Explosive Barrel blast');
  }
}

// ============================================================================
// INTERACTIVE WORLD: DOORS, LEVERS, ELEVATORS, PLATES, PUSH BLOCKS, PUZZLES
// ============================================================================

export function openDoorById(
  sim: SimulationState,
  doorId: string,
  timedSec: number | undefined,
  cb: V7WorldCallbacks,
  label = 'DOOR OPENED',
): boolean {
  const door = sim.doors.find((d) => d.id === doorId);
  if (!door) return false;
  const wasClosed = !door.open;
  door.open = true;
  if (door.kind === 'timed' || (timedSec && timedSec > 0)) {
    door.remainingSec = timedSec ?? door.durationSec ?? 7.5;
  }
  if (wasClosed) {
    cb.spawnShockwave(sim, door.x + door.w * 0.5, door.y + door.h * 0.5, 86, '#34D399', 0.42);
    cb.spawnFloatingText(sim, door.x + door.w * 0.5, door.y - 16, label, '#34D399');
    cb.pushEvent(sim, 'door_open', 1);
    emitNoisePulse(sim, door.x + door.w * 0.5, door.y + door.h * 0.5, 190, 35);
  }
  return true;
}

export function updateDoors(sim: SimulationState, dt: number): void {
  for (const door of sim.doors) {
    // Key-locked doors auto-open when player has collected at least 1 key and approaches
    if (door.kind === 'key' && !door.open && sim.keysCollected.size > 0) {
      const px = sim.player.x + sim.player.w * 0.5;
      const py = sim.player.y + sim.player.h * 0.5;
      if (Math.abs(px - (door.x + door.w * 0.5)) < 85 && Math.abs(py - (door.y + door.h * 0.5)) < 90) {
        door.open = true;
      }
    }

    if (door.open && door.kind === 'timed' && door.remainingSec > 0) {
      door.remainingSec = Math.max(0, door.remainingSec - dt);
      if (door.remainingSec <= 0) {
        door.open = false;
      }
    }

    const target = door.open ? 1 : 0;
    door.openProgress += (target - door.openProgress) * Math.min(1, dt * 8);
    if (Math.abs(door.openProgress - target) < 0.02) door.openProgress = target;
  }
}

export function triggerLever(
  sim: SimulationState,
  lever: RuntimeLever,
  cb: V7WorldCallbacks,
): void {
  if (lever.cooldown > 0) return;
  lever.cooldown = 0.45;
  lever.pulled = !lever.pulled;
  sim.switchesActivatedThisRun += 1;

  cb.spawnParticles(sim, lever.x + 14, lever.y + 12, 12, '#38BDF8', 40, 140, -20, 2, 4.5);
  cb.pushEvent(sim, 'lever_pull', 1);
  emitNoisePulse(sim, lever.x + 14, lever.y + 12, 165, 32);

  if (lever.targetDoorId) {
    openDoorById(
      sim,
      lever.targetDoorId,
      lever.timedSec,
      cb,
      lever.timedSec ? `TIMED DOOR (${lever.timedSec}s)` : 'GATE UNLOCKED',
    );
  }
  if (lever.targetPlatformId) {
    const plat = sim.platforms.find((pl) => pl.id === lever.targetPlatformId);
    if (plat) {
      if (plat.kind === 'gate_barrier') {
        plat.gateOpen = true;
      } else if (plat.kind === 'elevator') {
        plat.elevatorTriggered = true;
      }
      cb.spawnShockwave(sim, plat.x + plat.w * 0.5, plat.y + plat.h * 0.5, 80, '#38BDF8', 0.36);
    }
  }
  if (lever.opensSecret) {
    for (const hw of sim.hiddenWalls) {
      if (!hw.revealed) {
        hw.revealed = true;
        if (hw.treasureRoomId) sim.treasureRoomsDiscovered.add(hw.treasureRoomId);
      }
    }
    cb.spawnFloatingText(sim, lever.x + 14, lever.y - 20, 'SECRET PASSAGE OPENED!', '#FDE047');
  }
}

export function updateElevators(sim: SimulationState, dt: number): void {
  const p = sim.player;
  for (const plat of sim.platforms) {
    if (plat.kind !== 'elevator') continue;
    if ((plat.elevatorCooldown ?? 0) > 0) {
      plat.elevatorCooldown = Math.max(0, (plat.elevatorCooldown ?? 0) - dt);
    }
    const minY = plat.elevatorMinY ?? plat.baseY - 170;
    const maxY = plat.elevatorMaxY ?? plat.baseY;
    const speed = plat.elevatorSpeed ?? 115;

    const playerOnTop =
      p.onGround &&
      p.x + p.w > plat.x + 2 &&
      p.x < plat.x + plat.w - 2 &&
      Math.abs(p.y + p.h - plat.y) <= 8;

    if (playerOnTop && !plat.elevatorTriggered && (plat.elevatorCooldown ?? 0) <= 0) {
      plat.elevatorTriggered = true;
      // Decide direction based on current position
      plat.elevatorDir = Math.abs(plat.y - maxY) < Math.abs(plat.y - minY) ? -1 : 1;
    }

    const prevY = plat.y;
    if (plat.elevatorTriggered) {
      const dir = plat.elevatorDir ?? -1;
      plat.y += dir * speed * dt;
      if (dir === -1 && plat.y <= minY) {
        plat.y = minY;
        plat.elevatorTriggered = false;
        plat.elevatorDir = 1;
        plat.elevatorCooldown = 0.85;
      } else if (dir === 1 && plat.y >= maxY) {
        plat.y = maxY;
        plat.elevatorTriggered = false;
        plat.elevatorDir = -1;
        plat.elevatorCooldown = 0.85;
      }
    }
    plat.vx = 0;
    plat.vy = dt > 0 ? (plat.y - prevY) / dt : 0;
  }
}

export function updatePushBlocksAndPlates(
  sim: SimulationState,
  dt: number,
  cb: V7WorldCallbacks,
): void {
  const p = sim.player;

  // 1. Update Push Blocks (horizontal push from player + gravity + solid platform landing)
  for (const blk of sim.pushBlocks) {
    const pushZoneOverlapY = p.y + p.h > blk.y + 6 && p.y < blk.y + blk.h - 4;
    let pushed = false;
    if (pushZoneOverlapY && p.onGround) {
      // Pushing right
      if (p.vx > 20 && p.x + p.w >= blk.x - 4 && p.x + p.w <= blk.x + 14) {
        blk.vx = 140;
        pushed = true;
      } else if (p.vx < -20 && p.x <= blk.x + blk.w + 4 && p.x >= blk.x + blk.w - 14) {
        blk.vx = -140;
        pushed = true;
      }
    }

    if (!pushed) {
      blk.vx *= Math.max(0, 1 - dt * 12);
      if (Math.abs(blk.vx) < 4) blk.vx = 0;
    } else if (Math.random() < 0.25) {
      cb.pushEvent(sim, 'block_slide', 0.6);
    }

    // Horizontal move & wall clamp
    const nextX = Math.max(24, Math.min(sim.level.width - blk.w - 24, blk.x + blk.vx * dt));
    let blockedX = false;
    for (const plat of sim.platforms) {
      if (plat.kind === 'crumble' && plat.crumbleState === 'fallen') continue;
      if (plat.kind === 'fragile_bridge' && plat.crumbleState === 'fallen') continue;
      if (plat.kind === 'gate_barrier' && plat.gateOpen) continue;
      if (aabbOverlapV7(nextX, blk.y + 4, blk.w, blk.h - 8, plat.x, plat.y, plat.w, plat.h)) {
        blockedX = true;
        break;
      }
    }
    if (!blockedX) {
      blk.x = nextX;
    } else {
      blk.vx = 0;
    }

    // Gravity & vertical landing
    blk.vy = Math.min(640, blk.vy + 1450 * dt);
    const prevBottom = blk.y + blk.h;
    blk.y += blk.vy * dt;
    blk.onGround = false;
    for (const plat of sim.platforms) {
      if (plat.kind === 'crumble' && plat.crumbleState === 'fallen') continue;
      if (plat.kind === 'fragile_bridge' && plat.crumbleState === 'fallen') continue;
      if (plat.kind === 'gate_barrier' && plat.gateOpen) continue;
      if (aabbOverlapV7(blk.x + 2, blk.y, blk.w - 4, blk.h, plat.x, plat.y, plat.w, plat.h)) {
        if (blk.vy >= 0 && prevBottom <= plat.y + 24) {
          blk.y = plat.y - blk.h;
          blk.vy = 0;
          blk.onGround = true;
        }
      }
    }
  }

  // 2. Update Pressure Plates
  for (const plate of sim.pressurePlates) {
    const pxOverlap =
      !plate.requiresBlock &&
      aabbOverlapV7(p.x + 2, p.y + p.h - 8, p.w - 4, 12, plate.x, plate.y - 6, plate.w, 16);
    let blockOverlap = false;
    for (const blk of sim.pushBlocks) {
      if (aabbOverlapV7(blk.x + 2, blk.y + blk.h - 8, blk.w - 4, 12, plate.x, plate.y - 6, plate.w, 16)) {
        blockOverlap = true;
        break;
      }
    }

    const weighted = pxOverlap || blockOverlap;
    const wasPressed = plate.pressed;
    plate.pressed = weighted;
    const targetDepress = weighted ? 1 : 0;
    plate.depressProgress += (targetDepress - plate.depressProgress) * Math.min(1, dt * 12);

    if (weighted && !wasPressed) {
      const puzzleId = `plate_${plate.id}`;
      if (!sim.puzzlesSolvedThisRun.has(puzzleId)) {
        sim.puzzlesSolvedThisRun.add(puzzleId);
        cb.pushEvent(sim, 'puzzle_solve', 0.9);
      }
      if (plate.targetDoorId) {
        openDoorById(sim, plate.targetDoorId, plate.timedSec, cb, 'PRESSURE PLATE TRIGGERED');
      }
      if (plate.targetPlatformId) {
        const plat = sim.platforms.find((pl) => pl.id === plate.targetPlatformId);
        if (plat && plat.kind === 'gate_barrier') {
          plat.gateOpen = true;
          cb.spawnFloatingText(sim, plate.x + plate.w * 0.5, plate.y - 20, 'BARRIER LOWERED!', '#34D399');
        }
      }
    }
  }

  // 3. Lever cooldown decay
  for (const lv of sim.levers) {
    if (lv.cooldown > 0) lv.cooldown = Math.max(0, lv.cooldown - dt);
  }
  for (const ln of sim.lightNodes) {
    if (ln.cooldown > 0) ln.cooldown = Math.max(0, ln.cooldown - dt);
  }
  for (const sp of sim.symbolPillars) {
    if (sp.cooldown > 0) sp.cooldown = Math.max(0, sp.cooldown - dt);
    if (sp.flashErrorTimer > 0) sp.flashErrorTimer = Math.max(0, sp.flashErrorTimer - dt);
  }
}

// ============================================================================
// LIGHT REFLECTION PUZZLE (EMITTER -> MIRRORS -> RECEPTOR)
// ============================================================================

export function rotateMirrorNode(
  sim: SimulationState,
  node: RuntimeLightNode,
  cb: V7WorldCallbacks,
): void {
  if (node.kind !== 'mirror' || node.cooldown > 0) return;
  node.cooldown = 0.25;
  // Cycle through 4 cardinal/diagonal mirror angles: 0, 45, 90, 135 degrees
  node.angleDeg = (Math.round(node.angleDeg / 45) * 45 + 45) % 180;
  cb.spawnParticles(sim, node.x, node.y, 10, '#7DD3FC', 35, 120, 0, 2, 4);
  cb.pushEvent(sim, 'mirror_rotate', 1);
  recomputeLightBeams(sim, cb);
}

export function recomputeLightBeams(
  sim: SimulationState,
  cb?: V7WorldCallbacks,
): void {
  sim.lightBeams.length = 0;
  if (sim.lightNodes.length === 0) return;

  for (const n of sim.lightNodes) {
    if (n.kind !== 'emitter') n.energized = false;
    else n.energized = true;
  }

  const emitters = sim.lightNodes.filter((n) => n.kind === 'emitter');
  for (const em of emitters) {
    let ox = em.x;
    let oy = em.y;
    const dLen = Math.hypot(em.dirX ?? 1, em.dirY ?? 0) || 1;
    let dx = (em.dirX ?? 1) / dLen;
    let dy = (em.dirY ?? 0) / dLen;

    const visited = new Set<string>([em.id]);

    for (let bounce = 0; bounce < 6; bounce++) {
      const maxLen = 780;
      let bestT = maxLen;
      let hitNode: RuntimeLightNode | null = null;

      // Check intersection with other light nodes (mirrors/receptors)
      for (const node of sim.lightNodes) {
        if (visited.has(node.id)) continue;
        const toX = node.x - ox;
        const toY = node.y - oy;
        const proj = toX * dx + toY * dy;
        if (proj <= 12 || proj >= bestT) continue;
        const perpSq = toX * toX + toY * toY - proj * proj;
        if (perpSq <= 26 * 26) {
          bestT = proj;
          hitNode = node;
        }
      }

      // Check solid platform obstruction before hitNode
      let endX = ox + dx * bestT;
      let endY = oy + dy * bestT;
      let blockedByWall = false;
      const steps = Math.max(4, Math.min(28, Math.ceil(bestT / 32)));
      for (let s = 1; s < steps; s++) {
        const sx = ox + dx * (bestT * (s / steps));
        const sy = oy + dy * (bestT * (s / steps));
        for (const plat of sim.platforms) {
          if (plat.kind === 'crumble' && plat.crumbleState === 'fallen') continue;
          if (plat.kind === 'fragile_bridge' && plat.crumbleState === 'fallen') continue;
          if (plat.kind === 'gate_barrier' && plat.gateOpen) continue;
          if (sx >= plat.x && sx <= plat.x + plat.w && sy >= plat.y && sy <= plat.y + plat.h) {
            endX = sx;
            endY = sy;
            hitNode = null;
            blockedByWall = true;
            break;
          }
        }
        if (blockedByWall) break;
      }

      const seg: LightBeamSegment = {
        x1: ox,
        y1: oy,
        x2: hitNode ? hitNode.x : endX,
        y2: hitNode ? hitNode.y : endY,
        energized: true,
      };
      sim.lightBeams.push(seg);

      if (!hitNode) break;
      visited.add(hitNode.id);
      hitNode.energized = true;

      if (hitNode.kind === 'receptor') {
        const pid = hitNode.puzzleId ?? `light_${hitNode.id}`;
        if (!sim.puzzlesSolvedThisRun.has(pid)) {
          sim.puzzlesSolvedThisRun.add(pid);
          if (cb) {
            cb.spawnShockwave(sim, hitNode.x, hitNode.y, 110, '#FDE047', 0.48);
            cb.spawnFloatingText(sim, hitNode.x, hitNode.y - 24, 'LIGHT PUZZLE SOLVED!', '#FDE047');
            cb.pushEvent(sim, 'puzzle_solve', 1);
            if (hitNode.targetDoorId) {
              openDoorById(sim, hitNode.targetDoorId, undefined, cb, 'LIGHT SEAL OPENED!');
            }
          } else if (hitNode.targetDoorId) {
            const door = sim.doors.find((d) => d.id === hitNode.targetDoorId);
            if (door) door.open = true;
          }
        }
        break;
      }

      // Reflect beam off mirror angleDeg:
      // 45° mirror maps (1,0)->(0,-1) / (-1,0)->(0,1); 135° maps (1,0)->(0,1); 0° flips Y; 90° flips X
      const rad = (hitNode.angleDeg * Math.PI) / 180;
      const nx = -Math.sin(rad);
      const ny = Math.cos(rad);
      const dot = dx * nx + dy * ny;
      dx = dx - 2 * dot * nx;
      dy = dy - 2 * dot * ny;
      const rLen = Math.hypot(dx, dy) || 1;
      dx /= rLen;
      dy /= rLen;
      ox = hitNode.x;
      oy = hitNode.y;
    }
  }
}

// ============================================================================
// SYMBOL COMBINATION PUZZLE (ORDERED RUNE PILLARS)
// ============================================================================

export function hitSymbolPillar(
  sim: SimulationState,
  pillar: RuntimeSymbolPillar,
  cb: V7WorldCallbacks,
): void {
  if (pillar.cooldown > 0 || pillar.activated) return;
  pillar.cooldown = 0.28;

  const group = sim.symbolPillars.filter((sp) => sp.puzzleId === pillar.puzzleId);
  const currentlyActive = group.filter((sp) => sp.activated).length;

  if (pillar.expectedOrder === currentlyActive) {
    pillar.activated = true;
    cb.spawnParticles(sim, pillar.x + 16, pillar.y + 16, 14, '#A78BFA', 40, 140, -30, 2, 4.5);
    cb.pushEvent(sim, 'switch_activate', 0.9);

    const allSolved = group.every((sp) => sp.activated);
    if (allSolved) {
      if (!sim.puzzlesSolvedThisRun.has(pillar.puzzleId)) {
        sim.puzzlesSolvedThisRun.add(pillar.puzzleId);
        cb.spawnShockwave(sim, pillar.x + 16, pillar.y + 16, 125, '#FDE047', 0.5);
        cb.spawnFloatingText(sim, pillar.x + 16, pillar.y - 26, 'RUNE COMBINATION SOLVED!', '#FDE047');
        cb.pushEvent(sim, 'puzzle_solve', 1);
      }
      const targetDoorId = group.find((sp) => sp.targetDoorId)?.targetDoorId;
      if (targetDoorId) {
        openDoorById(sim, targetDoorId, undefined, cb, 'RUNE CHAMBER UNLOCKED!');
      }
    } else {
      cb.spawnFloatingText(
        sim,
        pillar.x + 16,
        pillar.y - 20,
        `RUNE ${currentlyActive + 1}/${group.length}`,
        '#C4B5FD',
      );
    }
  } else {
    // Wrong sequence -> reset puzzle group with clear feedback
    for (const sp of group) {
      sp.activated = false;
      sp.flashErrorTimer = 0.55;
    }
    cb.addTrauma(sim, 0.2);
    cb.spawnFloatingText(sim, pillar.x + 16, pillar.y - 22, 'WRONG RUNE ORDER · RESET', '#FB7185');
    cb.pushEvent(sim, 'puzzle_fail', 1);
  }
}

// ============================================================================
// BOSS AI EVOLUTION: WEAKNESSES & UNIQUE REWARD RELICS
// ============================================================================

export function getBossWeakness(kind: BossKind): BossWeaknessKind {
  switch (kind) {
    case 'forest_warden':
      return 'fire';
    case 'clockwork_reaper':
      return 'crystal';
    case 'abyss_golem':
      return 'heavy';
    case 'vampire_sovereign':
      return 'light';
    case 'eclipse_overlord':
    case 'ancient_architect':
      return 'shadow';
  }
}

export function getBossUniqueRelic(kind: BossKind): string {
  switch (kind) {
    case 'forest_warden':
      return 'Heart of the Elder Briar';
    case 'clockwork_reaper':
      return 'Chronos Pendulum Gear';
    case 'abyss_golem':
      return 'Abyssal Titan Core';
    case 'vampire_sovereign':
      return 'Crimson Crown Signet';
    case 'eclipse_overlord':
      return 'Eclipse Sovereign Mantle';
    case 'ancient_architect':
      return 'Architect Omni-Key';
  }
}

export function isBossWeaknessExploited(
  weakness: BossWeaknessKind | undefined,
  weaponId: WeaponId,
  attackKind: AttackKind,
): boolean {
  if (!weakness) return false;
  switch (weakness) {
    case 'fire':
      return weaponId === 'flame_sword' || attackKind === 'charged_wave';
    case 'crystal':
      return weaponId === 'crystal_blade' || attackKind === 'air_slash' || attackKind === 'charged_wave';
    case 'heavy':
      return attackKind === 'heavy' || attackKind === 'ground_slam';
    case 'light':
      return weaponId === 'dawnbreaker' || attackKind === 'charged_wave' || attackKind === 'eclipse_finisher';
    case 'shadow':
      return (
        weaponId === 'legendary_shadow_blade' ||
        weaponId === 'void_reaper' ||
        attackKind === 'shadow_strike' ||
        attackKind === 'eclipse_finisher'
      );
  }
}

// ============================================================================
// NEW GAME PLUS (NG+) LEVEL MODIFIER
// ============================================================================

export function applyNewGamePlusModifiers(level: LevelDef, ngPlusLevel: number): LevelDef {
  if (!ngPlusLevel || ngPlusLevel <= 0) return level;

  const hpMult = 1 + ngPlusLevel * 0.35;
  const speedMult = 1 + Math.min(0.45, ngPlusLevel * 0.12);

  const scaledEnemies: EnemyDef[] = level.enemies.map((e) => ({
    ...e,
    maxHp: e.maxHp ? Math.round(e.maxHp * hpMult) : Math.round(75 * hpMult),
    speed: e.speed ? Math.round(e.speed * speedMult) : Math.round(105 * speedMult),
  }));

  // Inject extra NG+ ambush enemies on wider safe platforms away from spawn
  const candidatePlats = level.platforms.filter(
    (pl) => pl.kind === 'solid' && pl.w >= 210 && pl.x > level.spawnX + 380 && pl.x < level.exitGate.x - 160,
  );
  const extraCount = Math.min(ngPlusLevel + 1, candidatePlats.length, 3);
  const ngKinds: Array<EnemyDef['kind']> = ['assassin', 'elite_warrior', 'archer'];
  for (let i = 0; i < extraCount; i++) {
    const plat = candidatePlats[Math.floor((i * candidatePlats.length) / extraCount)];
    const kind = ngKinds[(level.number + i + ngPlusLevel) % ngKinds.length];
    scaledEnemies.push({
      id: `ng${ngPlusLevel}_extra_${level.number}_${i}`,
      kind,
      x: plat.x + plat.w * 0.5,
      y: plat.y - 42,
      patrolMinX: plat.x + 16,
      patrolMaxX: plat.x + plat.w - 52,
      speed: Math.round(115 * speedMult),
      maxHp: Math.round((kind === 'elite_warrior' ? 115 : 85) * hpMult),
    });
  }

  const scaledBoss = level.boss
    ? {
        ...level.boss,
        maxHp: level.boss.maxHp + ngPlusLevel * 3,
      }
    : undefined;

  // Add bonus NG+ Shadow Gem collectible
  const extraGems = [...(level.gems ?? [])];
  if (candidatePlats.length > 0) {
    const gPlat = candidatePlats[candidatePlats.length - 1];
    extraGems.push({
      id: `ng${ngPlusLevel}_gem_${level.number}`,
      x: gPlat.x + gPlat.w * 0.5,
      y: gPlat.y - 54,
      secret: true,
    });
  }

  return {
    ...level,
    shadowDelay: Math.max(1.2, level.shadowDelay - Math.min(0.45, ngPlusLevel * 0.15)),
    enemies: scaledEnemies,
    boss: scaledBoss,
    gems: extraGems,
  };
}
