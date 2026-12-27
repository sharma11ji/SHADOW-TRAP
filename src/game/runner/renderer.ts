import { SKIN_BY_ID, WORLD_BY_ID } from '../constants';
import type { SkinDef, WorldTheme } from '../types';
import {
  laneToX,
  RUNNER_LANE_WIDTH,
  RUNNER_VISIBLE_DISTANCE,
} from './engine';
import type {
  RunnerEmber,
  RunnerObstacle,
  RunnerParticle,
  RunnerPowerup,
  RunnerState,
  RunnerTrackSegment,
} from './types';

interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number;
  visible: boolean;
}

interface DrawItem {
  kind: 'obstacle' | 'ember' | 'powerup' | 'particle' | 'player' | 'shadow';
  z: number;
  index: number;
}

interface CameraRig {
  cx: number;
  horizonY: number;
  camX: number;
  camY: number;
  camZ: number;
  fov: number;
  shakeX: number;
  shakeY: number;
  roll: number;
}

const TRACK_HALF_WIDTH = RUNNER_LANE_WIDTH * 1.62;
const NEAR_CLIP_Z = 0.9;

export interface RunnerCameraTargets {
  cx: number;
  horizonY: number;
  camX: number;
  camY: number;
  camZ: number;
  fov: number;
  roll: number;
}

/**
 * Computes responsive third-person follow camera targets across all portrait
 * phone and tablet viewports so all 3 lanes, the player, and deep track
 * lookahead stay clearly framed without clipping.
 */
export function computeRunnerCameraTargets(
  width: number,
  height: number,
  playerX: number,
  playerY: number,
  playerRollAngle: number,
  dashActive: boolean,
  timeSec: number,
  isMenu: boolean,
): RunnerCameraTargets {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const isPortrait = safeH >= safeW;
  const aspect = safeH / safeW;

  const fovBase = isPortrait
    ? Math.min(safeW * 1.05, safeH * 0.56)
    : Math.min(safeH * 0.88, safeW * 0.62);
  const dashKick = dashActive ? 0.92 : 1.0;

  return {
    cx: safeW * 0.5,
    horizonY: isPortrait ? safeH * (aspect > 1.75 ? 0.36 : 0.32) : safeH * 0.32,
    camX: playerX * 0.56,
    camY: 4.95 + playerY * 0.26 + (isMenu ? Math.sin(timeSec * 0.8) * 0.14 : 0),
    camZ: -10.2 - (dashActive ? 0.75 : 0),
    fov: fovBase * dashKick,
    roll: -playerRollAngle * 0.055,
  };
}

/**
 * Frame-rate-independent exponential smoothing for glitch-free third-person
 * camera follow with zero unwanted snap or jitter on rapid lane changes.
 */
export function stepRunnerCamera(
  current: { camX: number; camY: number; camZ: number; fov: number; roll: number },
  target: RunnerCameraTargets,
  dtSec: number,
): void {
  const dt = Math.max(0, Math.min(0.05, Number.isFinite(dtSec) ? dtSec : 1 / 60));
  const xAlpha = 1 - Math.exp(-10.5 * dt);
  const yAlpha = 1 - Math.exp(-8.0 * dt);
  const zAlpha = 1 - Math.exp(-6.5 * dt);
  const rAlpha = 1 - Math.exp(-10.0 * dt);

  current.camX += (target.camX - current.camX) * xAlpha;
  current.camY += (target.camY - current.camY) * yAlpha;
  current.camZ += (target.camZ - current.camZ) * zAlpha;
  current.fov += (target.fov - current.fov) * zAlpha;
  current.roll += (target.roll - current.roll) * rAlpha;

  if (Math.abs(target.camX - current.camX) < 0.001) current.camX = target.camX;
  if (Math.abs(target.roll - current.roll) < 0.0002) current.roll = target.roll;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export class ShadowRunnerRenderer {
  private drawQueue: DrawItem[] = Array.from({ length: 240 }, () => ({
    kind: 'obstacle',
    z: 0,
    index: 0,
  }));
  private drawCount = 0;
  private segmentOrder: number[] = [];
  private starField: Array<{ nx: number; ny: number; r: number; a: number; tw: number }>;
  private projA: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projB: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projC: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projD: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projE: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projF: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projG: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private projH: ProjectedPoint = { sx: 0, sy: 0, scale: 1, visible: false };
  private camInitialized = false;
  private lastTimeSec = 0;
  private cam: CameraRig = {
    cx: 0,
    horizonY: 0,
    camX: 0,
    camY: 4.95,
    camZ: -10.2,
    fov: 400,
    shakeX: 0,
    shakeY: 0,
    roll: 0,
  };

  constructor() {
    this.starField = Array.from({ length: 48 }, (_, i) => ({
      nx: ((i * 73 + 17) % 100) / 100,
      ny: ((i * 41 + 11) % 52) / 100,
      r: 0.9 + (i % 3) * 0.65,
      a: 0.25 + ((i * 19) % 60) / 100,
      tw: i * 1.3,
    }));
  }

  private projectInto(x: number, y: number, z: number, out: ProjectedPoint): ProjectedPoint {
    const dz = z - this.cam.camZ;
    if (dz <= NEAR_CLIP_Z) {
      out.visible = false;
      out.scale = 0;
      return out;
    }
    const scale = this.cam.fov / dz;
    out.sx = this.cam.cx + (x - this.cam.camX) * scale + this.cam.shakeX;
    out.sy = this.cam.horizonY + (this.cam.camY - y) * scale + this.cam.shakeY;
    out.scale = scale;
    out.visible = true;
    return out;
  }

  private pushDraw(kind: DrawItem['kind'], z: number, index: number): void {
    if (this.drawCount >= this.drawQueue.length) return;
    const slot = this.drawQueue[this.drawCount++];
    slot.kind = kind;
    slot.z = z;
    slot.index = index;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    width: number,
    height: number,
    timeSec: number,
  ): void {
    const world = WORLD_BY_ID[state.worldId];
    const skin = SKIN_BY_ID[state.skinId];
    const dt = this.camInitialized ? Math.max(0, Math.min(0.05, timeSec - this.lastTimeSec)) : 1 / 60;
    this.lastTimeSec = timeSec;

    const target = computeRunnerCameraTargets(
      width,
      height,
      state.player.x,
      state.player.y,
      state.player.rollAngle,
      state.player.dashTimer > 0,
      timeSec,
      state.phase === 'menu',
    );

    this.cam.cx = target.cx;
    this.cam.horizonY = target.horizonY;
    if (!this.camInitialized) {
      this.cam.camX = target.camX;
      this.cam.camY = target.camY;
      this.cam.camZ = target.camZ;
      this.cam.fov = target.fov;
      this.cam.roll = target.roll;
      this.camInitialized = true;
    } else {
      stepRunnerCamera(this.cam, target, dt);
    }

    // Impact-only trauma shake (strictly zero during normal movement)
    const shakeMag = state.trauma > 0.02 ? state.trauma * state.trauma * 10 : 0;
    this.cam.shakeX = shakeMag > 0.25 ? Math.sin(timeSec * 53) * shakeMag : 0;
    this.cam.shakeY = shakeMag > 0.25 ? Math.cos(timeSec * 47) * shakeMag : 0;

    ctx.save();
    if (Math.abs(this.cam.roll) > 0.002) {
      ctx.translate(width * 0.5, height * 0.5);
      ctx.rotate(this.cam.roll);
      ctx.translate(-width * 0.5, -height * 0.5);
    }

    // 1. Atmospheric Moonlit Sky & Horizon Silhouettes
    this.drawSkyAndHorizon(ctx, world, width, height, timeSec, state);

    // 2. Sort active track segments back-to-front and render causeway + flanking props
    this.drawTrackSegments(ctx, state, world, timeSec);

    // 3. Build painter-sorted queue for obstacles, embers, power-ups, player, Shadow Copy & particles
    this.drawCount = 0;
    for (let i = 0; i < state.obstacles.length; i++) {
      const ob = state.obstacles[i];
      if (ob.active && ob.z > -6 && ob.z < RUNNER_VISIBLE_DISTANCE) {
        this.pushDraw('obstacle', ob.z, i);
      }
    }
    for (let i = 0; i < state.embers.length; i++) {
      const em = state.embers[i];
      if (em.active && !em.collected && em.z > -5 && em.z < RUNNER_VISIBLE_DISTANCE) {
        this.pushDraw('ember', em.z, i);
      }
    }
    for (let i = 0; i < state.powerups.length; i++) {
      const pu = state.powerups[i];
      if (pu.active && !pu.collected && pu.z > -5 && pu.z < RUNNER_VISIBLE_DISTANCE) {
        this.pushDraw('powerup', pu.z, i);
      }
    }
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (pt.active && pt.z > -6 && pt.z < RUNNER_VISIBLE_DISTANCE) {
        this.pushDraw('particle', pt.z, i);
      }
    }

    this.pushDraw('player', 0, 0);

    // Shadow Copy stalks behind the player (closer to camera)
    const shadowZ = -1.6 - (1 - state.player.shadowProximity) * 3.8;
    if (state.phase !== 'menu' || state.player.shadowProximity > 0.1) {
      this.pushDraw('shadow', shadowZ, 0);
    }

    // Insertion sort (near-linear on small fixed arrays, zero allocations)
    for (let i = 1; i < this.drawCount; i++) {
      const curKind = this.drawQueue[i].kind;
      const curZ = this.drawQueue[i].z;
      const curIdx = this.drawQueue[i].index;
      let j = i - 1;
      while (j >= 0 && this.drawQueue[j].z < curZ) {
        this.drawQueue[j + 1].kind = this.drawQueue[j].kind;
        this.drawQueue[j + 1].z = this.drawQueue[j].z;
        this.drawQueue[j + 1].index = this.drawQueue[j].index;
        j -= 1;
      }
      this.drawQueue[j + 1].kind = curKind;
      this.drawQueue[j + 1].z = curZ;
      this.drawQueue[j + 1].index = curIdx;
    }

    for (let i = 0; i < this.drawCount; i++) {
      const item = this.drawQueue[i];
      if (item.kind === 'obstacle') {
        this.drawObstacle(ctx, state.obstacles[item.index], world);
      } else if (item.kind === 'ember') {
        this.drawEmber(ctx, state.embers[item.index], timeSec);
      } else if (item.kind === 'powerup') {
        this.drawPowerup(ctx, state.powerups[item.index], timeSec);
      } else if (item.kind === 'particle') {
        this.drawParticle(ctx, state.particles[item.index]);
      } else if (item.kind === 'player') {
        this.drawHero(ctx, state, skin, timeSec);
      } else if (item.kind === 'shadow') {
        this.drawShadowCopy(ctx, state, shadowZ, timeSec);
      }
    }

    // 4. Overhead gothic arches rendered after mid-depth entities for crisp depth framing
    this.drawOverheadArches(ctx, state, world);

    // 5. Speed lines & Shadow danger vignette
    this.drawAtmosphericOverlays(ctx, state, world, width, height, timeSec);

    ctx.restore();
  }

  private drawSkyAndHorizon(
    ctx: CanvasRenderingContext2D,
    world: WorldTheme,
    width: number,
    height: number,
    timeSec: number,
    state: RunnerState,
  ): void {
    const horizonY = this.cam.horizonY + this.cam.shakeY;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + height * 0.12);
    skyGrad.addColorStop(0, world.skyTop);
    skyGrad.addColorStop(0.65, world.skyBottom);
    skyGrad.addColorStop(1, hexToRgba(world.accentColor, 0.24));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-30, -30, width + 60, height + 60);

    // Stars
    for (let i = 0; i < this.starField.length; i++) {
      const s = this.starField[i];
      const sx = s.nx * width;
      const sy = s.ny * horizonY * 1.4;
      const twinkle = 0.65 + Math.sin(timeSec * 2 + s.tw) * 0.35;
      ctx.fillStyle = `rgba(248, 250, 252, ${s.a * twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eclipse Moon perched near the vanishing point axis
    const moonX = width * 0.5 - this.cam.camX * 6;
    const moonY = horizonY * 0.52;
    const moonR = Math.max(26, Math.min(width, height) * 0.088);
    const moonHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 3.1);
    moonHalo.addColorStop(0, hexToRgba(world.accentColor, 0.35));
    moonHalo.addColorStop(0.45, hexToRgba(world.particleColor, 0.12));
    moonHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 3.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
    // Dark eclipse bite for unmistakable Shadow Trap silhouette
    ctx.fillStyle = world.skyTop;
    ctx.beginPath();
    ctx.arc(moonX + moonR * 0.28, moonY - moonR * 0.12, moonR * 0.86, 0, Math.PI * 2);
    ctx.fill();

    // Distant gothic skyline / mountain ridge
    const swayX = -this.cam.camX * 10;
    ctx.fillStyle = world.tileDark;
    ctx.beginPath();
    ctx.moveTo(-40, horizonY + 8);
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const px = (i / steps) * (width + 80) - 40 + (swayX % 40);
      const centerFactor = 1 - Math.abs(i / steps - 0.5) * 1.4;
      const spire = (i % 3 === 0 ? 0.18 : i % 2 === 0 ? 0.1 : 0.05) * height;
      const py = horizonY - spire * Math.max(0.28, 0.72 - centerFactor * 0.45);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(width + 40, horizonY + 8);
    ctx.closePath();
    ctx.fill();

    // Void floor beneath the elevated bridge
    const abyssGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    abyssGrad.addColorStop(0, hexToRgba(world.skyBottom, 0.95));
    abyssGrad.addColorStop(0.25, world.tileDark);
    abyssGrad.addColorStop(1, '#06070C');
    ctx.fillStyle = abyssGrad;
    ctx.fillRect(-30, horizonY, width + 60, height - horizonY + 60);

    // Subtle floating horizon mist glow
    const mistGrad = ctx.createLinearGradient(0, horizonY - 22, 0, horizonY + 42);
    mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
    mistGrad.addColorStop(0.5, hexToRgba(world.accentColor, state.player.dashTimer > 0 ? 0.34 : 0.18));
    mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, horizonY - 22, width, 64);
  }

  private drawTrackSegments(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    world: WorldTheme,
    timeSec: number,
  ): void {
    // Reuse pre-allocated order buffer sorted farthest-to-nearest (zero GC per frame)
    const order = this.segmentOrder;
    order.length = 0;
    for (let i = 0; i < state.segments.length; i++) {
      const s = state.segments[i];
      if (s.active && s.zStart + s.length > this.cam.camZ + NEAR_CLIP_Z && s.zStart < RUNNER_VISIBLE_DISTANCE) {
        order.push(i);
      }
    }
    for (let i = 1; i < order.length; i++) {
      const curIdx = order[i];
      const curZ = state.segments[curIdx].zStart;
      let j = i - 1;
      while (j >= 0 && state.segments[order[j]].zStart < curZ) {
        order[j + 1] = order[j];
        j -= 1;
      }
      order[j + 1] = curIdx;
    }

    const activeLaneIdx = state.player.targetLane + 1;
    for (let k = 0; k < order.length; k++) {
      const seg = state.segments[order[k]];
      this.drawSingleSegment(ctx, seg, world, timeSec, activeLaneIdx);
    }
  }

  private drawSingleSegment(
    ctx: CanvasRenderingContext2D,
    seg: RunnerTrackSegment,
    world: WorldTheme,
    timeSec: number,
    activeLaneIdx: number,
  ): void {
    const segWorld = WORLD_BY_ID[seg.worldId] ?? world;
    const zNear = Math.max(this.cam.camZ + NEAR_CLIP_Z, seg.zStart);
    const zFar = Math.min(RUNNER_VISIBLE_DISTANCE, seg.zStart + seg.length);
    if (zFar <= zNear) return;

    const fogT = Math.min(1, Math.max(0, zNear / RUNNER_VISIBLE_DISTANCE));
    const isAlt = seg.index % 2 === 0;
    const laneColors = isAlt
      ? ['#1A1F2E', '#1E2436', '#1A1F2E']
      : ['#141825', '#171C2B', '#141825'];

    // Draw each of the 3 lanes individually so gaps punch crisp chasm openings
    for (let i = 0; i < 3; i++) {
      const leftX = (i - 1.5) * RUNNER_LANE_WIDTH;
      const rightX = (i - 0.5) * RUNNER_LANE_WIDTH;

      const p1 = this.projectInto(leftX, 0, zNear, this.projA);
      const p2 = this.projectInto(rightX, 0, zNear, this.projB);
      const p3 = this.projectInto(rightX, 0, zFar, this.projC);
      const p4 = this.projectInto(leftX, 0, zFar, this.projD);
      if (!p1.visible || !p2.visible || !p3.visible || !p4.visible) continue;

      if (seg.gapLanes[i]) {
        // Deep fractured abyss gap with eerie warning rim
        ctx.fillStyle = '#06050B';
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = hexToRgba('#F43F5E', 0.72 * (1 - fogT * 0.7));
        ctx.lineWidth = Math.max(1.2, p1.scale * 0.08);
        ctx.stroke();
        continue;
      }

      // Main stone lane surface
      ctx.fillStyle = laneColors[i];
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.lineTo(p4.sx, p4.sy);
      ctx.closePath();
      ctx.fill();

      // Subtle atmospheric tint wash matching active Shadow Trap realm
      const isPlayerLane = i === activeLaneIdx;
      ctx.fillStyle = hexToRgba(segWorld.tileTop, (isPlayerLane ? 0.22 : 0.13) * (1 - fogT * 0.6));
      ctx.fill();

      // Subtle horizontal slab seam line for crisp speed sensation
      ctx.strokeStyle = hexToRgba('#090B12', 0.7);
      ctx.lineWidth = Math.max(1, p1.scale * 0.045);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      // Glowing rune lane divider rails
      if (i > 0) {
        const railActive = i === activeLaneIdx || i === activeLaneIdx + 1;
        ctx.strokeStyle = hexToRgba(segWorld.accentColor, (railActive ? 0.56 : 0.3) * (1 - fogT * 0.72));
        ctx.lineWidth = Math.max(1, p1.scale * (railActive ? 0.075 : 0.052));
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.stroke();
      }
    }

    // Left & right raised obsidian parapet curbs
    const curbW = 0.55;
    const curbH = 0.55;
    for (const side of [-1, 1] as const) {
      const innerX = side * TRACK_HALF_WIDTH;
      const outerX = side * (TRACK_HALF_WIDTH + curbW);
      const a = this.projectInto(innerX, curbH, zNear, this.projA);
      const b = this.projectInto(outerX, curbH, zNear, this.projB);
      const c = this.projectInto(outerX, curbH, zFar, this.projC);
      const d = this.projectInto(innerX, curbH, zFar, this.projD);
      if (a.visible && b.visible && c.visible && d.visible) {
        ctx.fillStyle = isAlt ? segWorld.tileFill : segWorld.tileDark;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.lineTo(c.sx, c.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.closePath();
        ctx.fill();

        // Inner bevel edge highlight
        ctx.strokeStyle = hexToRgba(segWorld.tileTopHighlight, 0.58 * (1 - fogT * 0.8));
        ctx.lineWidth = Math.max(1, a.scale * 0.04);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.stroke();
      }

      // Vertical inner face dropping to bridge deck
      const baseNear = this.projectInto(innerX, 0, zNear, this.projB);
      const baseFar = this.projectInto(innerX, 0, zFar, this.projC);
      if (a.visible && d.visible && baseNear.visible && baseFar.visible) {
        ctx.fillStyle = segWorld.tileDark;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(baseNear.sx, baseNear.sy);
        ctx.lineTo(baseFar.sx, baseFar.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Distance fog blend over far segments
    if (fogT > 0.35) {
      const f1 = this.projectInto(-TRACK_HALF_WIDTH - curbW, 0, zNear, this.projA);
      const f2 = this.projectInto(TRACK_HALF_WIDTH + curbW, 0, zNear, this.projB);
      const f3 = this.projectInto(TRACK_HALF_WIDTH + curbW, 0, zFar, this.projC);
      const f4 = this.projectInto(-TRACK_HALF_WIDTH - curbW, 0, zFar, this.projD);
      if (f1.visible && f2.visible && f3.visible && f4.visible) {
        ctx.fillStyle = hexToRgba(segWorld.skyBottom, (fogT - 0.35) * 0.82);
        ctx.beginPath();
        ctx.moveTo(f1.sx, f1.sy);
        ctx.lineTo(f2.sx, f2.sy);
        ctx.lineTo(f3.sx, f3.sy);
        ctx.lineTo(f4.sx, f4.sy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Flanking environmental props (trees, lantern posts, banners, obelisks)
    const propZ = seg.zStart + seg.length * 0.5;
    if (propZ > this.cam.camZ + 2 && propZ < RUNNER_VISIBLE_DISTANCE - 8) {
      if (seg.hasLeftProp) {
        this.drawSideProp(ctx, -(TRACK_HALF_WIDTH + 1.45), propZ, seg.propKind, segWorld, timeSec, seg.index);
      }
      if (seg.hasRightProp) {
        this.drawSideProp(ctx, TRACK_HALF_WIDTH + 1.45, propZ, seg.propKind, segWorld, timeSec, seg.index + 1);
      }
    }
  }

  private drawSideProp(
    ctx: CanvasRenderingContext2D,
    x: number,
    z: number,
    kind: RunnerTrackSegment['propKind'],
    world: WorldTheme,
    timeSec: number,
    seed: number,
  ): void {
    const base = this.projectInto(x, 0, z, this.projA);
    if (!base.visible) return;
    const s = base.scale;
    const fogAlpha = Math.max(0.18, 1 - z / RUNNER_VISIBLE_DISTANCE);
    ctx.save();
    ctx.globalAlpha = fogAlpha;

    if (kind === 'lantern_post') {
      const h = 4.2 * s;
      ctx.fillStyle = '#0F121D';
      ctx.fillRect(base.sx - 0.14 * s, base.sy - h, 0.28 * s, h);
      const armDir = x < 0 ? 1 : -1;
      ctx.fillRect(base.sx, base.sy - h, armDir * 0.9 * s, 0.16 * s);
      const lx = base.sx + armDir * 0.85 * s;
      const ly = base.sy - h + 0.45 * s;
      const pulse = 0.88 + Math.sin(timeSec * 4 + seed) * 0.12;
      const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, 1.35 * s * pulse);
      halo.addColorStop(0, hexToRgba(world.accentColor, 0.65));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lx, ly, 1.35 * s * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.5, 0.22 * s), 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'tree') {
      const trunkH = 5.4 * s;
      ctx.fillStyle = '#0D1119';
      ctx.fillRect(base.sx - 0.28 * s, base.sy - trunkH, 0.56 * s, trunkH);
      ctx.fillStyle = world.tileTop;
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy - trunkH * 1.45);
      ctx.lineTo(base.sx - 1.55 * s, base.sy - trunkH * 0.55);
      ctx.lineTo(base.sx + 1.55 * s, base.sy - trunkH * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = world.tileDark;
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy - trunkH * 1.15);
      ctx.lineTo(base.sx - 1.85 * s, base.sy - trunkH * 0.28);
      ctx.lineTo(base.sx + 1.85 * s, base.sy - trunkH * 0.28);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'banner') {
      const poleH = 4.9 * s;
      ctx.fillStyle = '#1E2233';
      ctx.fillRect(base.sx - 0.1 * s, base.sy - poleH, 0.2 * s, poleH);
      const sway = Math.sin(timeSec * 3.5 + seed) * 0.25 * s;
      ctx.fillStyle = hexToRgba(world.accentColor, 0.85);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy - poleH + 0.15 * s);
      ctx.lineTo(base.sx + 0.9 * s + sway, base.sy - poleH + 0.7 * s);
      ctx.lineTo(base.sx + 0.65 * s + sway, base.sy - poleH + 2.2 * s);
      ctx.lineTo(base.sx, base.sy - poleH + 1.8 * s);
      ctx.closePath();
      ctx.fill();
    } else {
      // Pillar / obelisk
      const h = (kind === 'obelisk' ? 5.8 : 4.6) * s;
      const w = 0.92 * s;
      ctx.fillStyle = world.tileFill;
      ctx.fillRect(base.sx - w * 0.5, base.sy - h, w, h);
      ctx.fillStyle = world.tileDark;
      ctx.fillRect(base.sx + w * 0.15, base.sy - h, w * 0.35, h);
      ctx.fillStyle = hexToRgba(world.accentColor, 0.68);
      ctx.fillRect(base.sx - w * 0.1, base.sy - h * 0.82, w * 0.2, h * 0.52);
    }

    ctx.restore();
  }

  private drawOverheadArches(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    world: WorldTheme,
  ): void {
    for (let i = 0; i < state.segments.length; i++) {
      const seg = state.segments[i];
      if (!seg.active || !seg.hasOverheadArch) continue;
      const az = seg.zStart + seg.length * 0.5;
      if (az <= this.cam.camZ + 2.5 || az >= RUNNER_VISIBLE_DISTANCE - 10) continue;
      const segWorld = WORLD_BY_ID[seg.worldId] ?? world;
      const leftB = this.projectInto(-(TRACK_HALF_WIDTH + 0.55), 0, az, this.projA);
      const rightB = this.projectInto(TRACK_HALF_WIDTH + 0.55, 0, az, this.projB);
      const leftT = this.projectInto(-(TRACK_HALF_WIDTH + 0.55), 6.2, az, this.projC);
      const rightT = this.projectInto(TRACK_HALF_WIDTH + 0.55, 6.2, az, this.projD);
      if (!leftB.visible || !rightB.visible || !leftT.visible || !rightT.visible) continue;

      const s = leftB.scale;
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, 1 - az / RUNNER_VISIBLE_DISTANCE);
      ctx.fillStyle = segWorld.tileDark;
      const pw = Math.max(2, 0.6 * s);
      ctx.fillRect(leftB.sx - pw * 0.5, leftT.sy, pw, leftB.sy - leftT.sy);
      ctx.fillRect(rightB.sx - pw * 0.5, rightT.sy, pw, rightB.sy - rightT.sy);
      // Curved top lintel bar
      ctx.fillRect(leftT.sx - pw * 0.5, leftT.sy - pw * 0.4, rightT.sx - leftT.sx + pw, Math.max(3, 0.85 * s));
      ctx.fillStyle = hexToRgba(segWorld.accentColor, 0.55);
      ctx.fillRect(
        (leftT.sx + rightT.sx) * 0.5 - 0.5 * s,
        leftT.sy - 0.1 * s,
        1.0 * s,
        Math.max(1.5, 0.25 * s),
      );
      ctx.restore();
    }
  }

  private drawObstacle(
    ctx: CanvasRenderingContext2D,
    ob: RunnerObstacle,
    world: WorldTheme,
  ): void {
    const cx = laneToX(ob.lane);
    const halfW = ob.halfWidth;
    const zNear = Math.max(this.cam.camZ + NEAR_CLIP_Z, ob.z - ob.length * 0.5);
    const zFar = ob.z + ob.length * 0.5;
    if (zFar <= zNear) return;

    if (ob.kind === 'abyss_gap') {
      // Drawn cleanly inside track segment; add subtle danger ember shards at lip
      const p = this.projectInto(cx, 0.12, zNear, this.projA);
      if (p.visible) {
        const s = p.scale;
        ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
        ctx.fillRect(p.sx - halfW * s, p.sy - 0.08 * s, halfW * 2 * s, Math.max(2, 0.12 * s));
      }
      return;
    }

    const b1 = this.projectInto(cx - halfW, ob.bottomY, zNear, this.projA);
    const b2 = this.projectInto(cx + halfW, ob.bottomY, zNear, this.projB);
    const t1 = this.projectInto(cx - halfW, ob.bottomY + ob.height, zNear, this.projC);
    const t2 = this.projectInto(cx + halfW, ob.bottomY + ob.height, zNear, this.projD);
    if (!b1.visible || !b2.visible || !t1.visible || !t2.visible) return;

    const fogAlpha = Math.max(0.24, 1 - ob.z / RUNNER_VISIBLE_DISTANCE);
    ctx.save();
    ctx.globalAlpha = fogAlpha;

    // Ground contact shadow (reusing scratch points for zero-GC mobile rendering)
    const sh1 = this.projectInto(cx - halfW * 0.96, 0.02, zNear, this.projE);
    const sh2 = this.projectInto(cx + halfW * 0.96, 0.02, zNear, this.projF);
    if (sh1.visible && sh2.visible) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(
        (sh1.sx + sh2.sx) * 0.5,
        sh1.sy + sh1.scale * 0.08,
        Math.abs(sh2.sx - sh1.sx) * 0.52,
        Math.max(2, sh1.scale * 0.25),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    if (ob.kind === 'low_barrier') {
      // Jumpable spiked obsidian barricade with unmistakable warm amber top rail
      const s = b1.scale;
      const w = b2.sx - b1.sx;
      const h = b1.sy - t1.sy;
      // Front face
      ctx.fillStyle = '#251C2F';
      ctx.fillRect(t1.sx, t1.sy, w, h);
      // Warning chevron stripe across top
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(t1.sx, t1.sy, w, Math.max(3, h * 0.26));
      ctx.fillStyle = '#09090F';
      const stripes = 4;
      for (let i = 0; i < stripes; i++) {
        ctx.fillRect(t1.sx + (i + 0.25) * (w / stripes), t1.sy, (w / stripes) * 0.35, Math.max(3, h * 0.26));
      }
      // Sharp obsidian crest spikes
      ctx.fillStyle = '#FB7185';
      for (let i = 0; i < 4; i++) {
        const sx = t1.sx + (i + 0.5) * (w / 4);
        ctx.beginPath();
        ctx.moveTo(sx, t1.sy - Math.max(2, 0.28 * s));
        ctx.lineTo(sx - 0.14 * s, t1.sy);
        ctx.lineTo(sx + 0.14 * s, t1.sy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#07070C';
      ctx.lineWidth = Math.max(1.2, 0.06 * s);
      ctx.strokeRect(t1.sx, t1.sy, w, h);
    } else if (ob.kind === 'high_arch') {
      // Slide-under overhead blade arch with clear dark gap below
      const s = b1.scale;
      const w = b2.sx - b1.sx;
      const beamH = Math.max(6, (b1.sy - t1.sy) * 0.58);
      // Side support struts extending down to ground
      const groundL = this.projectInto(cx - halfW, 0, zNear, this.projE);
      const groundR = this.projectInto(cx + halfW, 0, zNear, this.projF);
      ctx.fillStyle = '#181422';
      if (groundL.visible && groundR.visible) {
        const postW = Math.max(3, 0.18 * s);
        ctx.fillRect(t1.sx, t1.sy, postW, groundL.sy - t1.sy);
        ctx.fillRect(t2.sx - postW, t2.sy, postW, groundR.sy - t2.sy);
      }
      // Heavy overhead beam
      ctx.fillStyle = '#2B1F38';
      ctx.fillRect(t1.sx, t1.sy, w, beamH);
      // Crimson-cyan danger underline telling player to SLIDE UNDER
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(t1.sx, t1.sy + beamH - Math.max(2, 0.16 * s), w, Math.max(2, 0.16 * s));
      // Hanging shadow teeth
      ctx.fillStyle = '#E2E8F0';
      const teeth = 5;
      for (let i = 0; i < teeth; i++) {
        const tx = t1.sx + (i + 0.5) * (w / teeth);
        ctx.beginPath();
        ctx.moveTo(tx - 0.11 * s, t1.sy + beamH);
        ctx.lineTo(tx + 0.11 * s, t1.sy + beamH);
        ctx.lineTo(tx, t1.sy + beamH + 0.28 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (ob.kind === 'monolith') {
      // Impassable 3D extruded crypt monolith / shadow carriage
      const ft1 = this.projectInto(cx - halfW, ob.bottomY + ob.height, zFar, this.projE);
      const ft2 = this.projectInto(cx + halfW, ob.bottomY + ob.height, zFar, this.projF);
      const fb1 = this.projectInto(cx - halfW, ob.bottomY, zFar, this.projG);
      const fb2 = this.projectInto(cx + halfW, ob.bottomY, zFar, this.projH);

      // Top roof face
      if (ft1.visible && ft2.visible) {
        ctx.fillStyle = '#332C4A';
        ctx.beginPath();
        ctx.moveTo(t1.sx, t1.sy);
        ctx.lineTo(t2.sx, t2.sy);
        ctx.lineTo(ft2.sx, ft2.sy);
        ctx.lineTo(ft1.sx, ft1.sy);
        ctx.closePath();
        ctx.fill();
      }
      // Side wall visible depending on camera offset
      if (cx > this.cam.camX && ft1.visible && fb1.visible) {
        ctx.fillStyle = '#151224';
        ctx.beginPath();
        ctx.moveTo(t1.sx, t1.sy);
        ctx.lineTo(ft1.sx, ft1.sy);
        ctx.lineTo(fb1.sx, fb1.sy);
        ctx.lineTo(b1.sx, b1.sy);
        ctx.closePath();
        ctx.fill();
      } else if (cx <= this.cam.camX && ft2.visible && fb2.visible) {
        ctx.fillStyle = '#151224';
        ctx.beginPath();
        ctx.moveTo(t2.sx, t2.sy);
        ctx.lineTo(ft2.sx, ft2.sy);
        ctx.lineTo(fb2.sx, fb2.sy);
        ctx.lineTo(b2.sx, b2.sy);
        ctx.closePath();
        ctx.fill();
      }
      // Front face with glowing shadow rune seal
      const w = b2.sx - b1.sx;
      const h = b1.sy - t1.sy;
      ctx.fillStyle = '#231E35';
      ctx.fillRect(t1.sx, t1.sy, w, h);
      ctx.strokeStyle = hexToRgba(world.accentColor, 0.72);
      ctx.lineWidth = Math.max(1.2, b1.scale * 0.08);
      ctx.strokeRect(t1.sx + w * 0.08, t1.sy + h * 0.06, w * 0.84, h * 0.88);
      // Glowing eye/crest rune on front
      const midX = (t1.sx + t2.sx) * 0.5;
      const midY = t1.sy + h * 0.38;
      ctx.fillStyle = '#A78BFA';
      ctx.beginPath();
      ctx.moveTo(midX, midY - h * 0.14);
      ctx.lineTo(midX + w * 0.16, midY);
      ctx.lineTo(midX, midY + h * 0.14);
      ctx.lineTo(midX - w * 0.16, midY);
      ctx.closePath();
      ctx.fill();
    } else if (ob.kind === 'wraith_saw') {
      // Spinning cursed sawblade
      const midX = (b1.sx + b2.sx) * 0.5;
      const r = Math.max(6, 0.78 * b1.scale);
      const midY = b1.sy - r * 0.85;
      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(ob.animPhase);
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      const spikes = 10;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i / (spikes * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r : r * 0.66;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawEmber(ctx: CanvasRenderingContext2D, em: RunnerEmber, timeSec: number): void {
    const bobY = em.y + Math.sin(em.animPhase + timeSec * 1.4) * 0.18;
    const p = this.projectInto(em.x, bobY, em.z, this.projA);
    if (!p.visible) return;
    const s = p.scale;
    const r = Math.max(3, (em.isRelic ? 0.52 : 0.34) * s);

    // Ground glow dot for crisp lane depth reading
    const gp = this.projectInto(em.x, 0.04, em.z, this.projB);
    if (gp.visible) {
      ctx.fillStyle = hexToRgba(em.isRelic ? '#38BDF8' : '#FBBF24', 0.28);
      ctx.beginPath();
      ctx.ellipse(gp.sx, gp.sy, r * 1.15, r * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing halo
    ctx.fillStyle = hexToRgba(em.isRelic ? '#38BDF8' : '#F59E0B', 0.28);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    // Faceted ember / shard diamond
    const spinW = Math.max(0.35, Math.abs(Math.cos(em.animPhase * 1.2)));
    ctx.fillStyle = em.isRelic ? '#38BDF8' : '#FBBF24';
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - r * 1.15);
    ctx.lineTo(p.sx + r * 0.85 * spinW, p.sy);
    ctx.lineTo(p.sx, p.sy + r * 1.15);
    ctx.lineTo(p.sx - r * 0.85 * spinW, p.sy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = em.isRelic ? '#E0F2FE' : '#FEF3C7';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - r * 0.15, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPowerup(ctx: CanvasRenderingContext2D, pu: RunnerPowerup, timeSec: number): void {
    const bobY = pu.y + Math.sin(pu.animPhase + timeSec * 1.8) * 0.24;
    const p = this.projectInto(laneToX(pu.lane), bobY, pu.z, this.projA);
    if (!p.visible) return;
    const r = Math.max(6, 0.62 * p.scale);
    const color =
      pu.kind === 'magnet' ? '#FB923C' : pu.kind === 'shield' ? '#FBBF24' : '#38BDF8';

    // Halo ring
    ctx.strokeStyle = hexToRgba(color, 0.85);
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * (1.2 + Math.sin(timeSec * 6) * 0.1), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0D0E18';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    if (pu.kind === 'shield') {
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy - r * 0.56);
      ctx.lineTo(p.sx + r * 0.45, p.sy - r * 0.22);
      ctx.lineTo(p.sx + r * 0.36, p.sy + r * 0.3);
      ctx.lineTo(p.sx, p.sy + r * 0.58);
      ctx.lineTo(p.sx - r * 0.36, p.sy + r * 0.3);
      ctx.lineTo(p.sx - r * 0.45, p.sy - r * 0.22);
      ctx.closePath();
      ctx.fill();
    } else if (pu.kind === 'dash') {
      ctx.beginPath();
      ctx.moveTo(p.sx + r * 0.16, p.sy - r * 0.58);
      ctx.lineTo(p.sx - r * 0.35, p.sy + r * 0.08);
      ctx.lineTo(p.sx + r * 0.02, p.sy + r * 0.08);
      ctx.lineTo(p.sx - r * 0.14, p.sy + r * 0.58);
      ctx.lineTo(p.sx + r * 0.38, p.sy - r * 0.08);
      ctx.lineTo(p.sx, p.sy - r * 0.08);
      ctx.closePath();
      ctx.fill();
    } else {
      // Magnet U silhouette
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, r * 0.26);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - r * 0.05, r * 0.36, 0, Math.PI, false);
      ctx.stroke();
      ctx.fillRect(p.sx - r * 0.49, p.sy - r * 0.44, r * 0.26, r * 0.4);
      ctx.fillRect(p.sx + r * 0.23, p.sy - r * 0.44, r * 0.26, r * 0.4);
    }
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: RunnerParticle): void {
    const p = this.projectInto(pt.x, pt.y, pt.z, this.projA);
    if (!p.visible) return;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    const radius = Math.max(1.5, pt.size * (p.scale / 52) * alpha);
    ctx.fillStyle = hexToRgba(pt.color, alpha * (pt.glow ? 0.92 : 0.7));
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawHero(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    skin: SkinDef,
    timeSec: number,
  ): void {
    const p = state.player;
    const groundPt = this.projectInto(p.x, 0.02, 0, this.projB);
    const bodyPt = this.projectInto(p.x, p.y, 0, this.projA);
    if (!bodyPt.visible) return;

    const s = bodyPt.scale;
    const sliding = p.slideTimer > 0;
    const stride = Math.sin(p.stridePhase);
    const bob = p.onGround && !sliding ? Math.abs(Math.cos(p.stridePhase)) * 0.14 * s : 0;

    // Grounded contact shadow shrinking with jump altitude
    if (groundPt.visible) {
      const shScale = Math.max(0.35, 1 - p.y * 0.18);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.52 * shScale})`;
      ctx.beginPath();
      ctx.ellipse(
        groundPt.sx,
        groundPt.sy,
        0.72 * groundPt.scale * shScale,
        0.24 * groundPt.scale * shScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Active Dash cyan phantom afterimage
    if (p.dashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(bodyPt.sx - p.vx * 2, bodyPt.sy - 0.95 * s, 0.58 * s, 0.95 * s, p.rollAngle, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Active Magnet amber aura rings
    if (p.magnetTimer > 0) {
      ctx.save();
      ctx.strokeStyle = hexToRgba('#FB923C', 0.45 + Math.sin(timeSec * 10) * 0.2);
      ctx.lineWidth = Math.max(1.5, 0.08 * s);
      ctx.beginPath();
      ctx.ellipse(bodyPt.sx, bodyPt.sy - 0.9 * s, 1.05 * s, 0.4 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(bodyPt.sx, bodyPt.sy - bob);
    ctx.rotate(p.rollAngle);
    ctx.scale(p.scaleX, p.scaleY);

    if (p.hitFlashTimer > 0 && Math.floor(timeSec * 30) % 2 === 0) {
      ctx.globalAlpha = 0.6;
    }

    const hScale = sliding ? 0.52 : 1.0;

    // Legs synced to stride distance
    if (!sliding) {
      const legL = stride * 0.22 * s;
      const legR = -stride * 0.22 * s;
      ctx.fillStyle = skin.cloakShade;
      ctx.fillRect(-0.3 * s, -0.58 * s + legL, 0.22 * s, 0.58 * s);
      ctx.fillRect(0.08 * s, -0.58 * s + legR, 0.22 * s, 0.58 * s);
      // Boots
      ctx.fillStyle = '#0B0D14';
      ctx.fillRect(-0.32 * s, -0.14 * s + legL, 0.26 * s, 0.16 * s);
      ctx.fillRect(0.06 * s, -0.14 * s + legR, 0.26 * s, 0.16 * s);
    }

    // Main Cloak Silhouette (back view)
    ctx.fillStyle = skin.cloakColor;
    ctx.strokeStyle = '#070910';
    ctx.lineWidth = Math.max(1.4, 0.06 * s);
    ctx.beginPath();
    ctx.moveTo(-0.42 * s, -1.45 * hScale * s);
    ctx.lineTo(0.42 * s, -1.45 * hScale * s);
    ctx.lineTo((0.56 + stride * 0.06) * s, -0.32 * hScale * s);
    ctx.lineTo((-0.56 + stride * 0.06) * s, -0.32 * hScale * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner Tunic Fold Highlight
    ctx.fillStyle = skin.tunicColor;
    ctx.beginPath();
    ctx.moveTo(-0.22 * s, -1.38 * hScale * s);
    ctx.lineTo(0.22 * s, -1.38 * hScale * s);
    ctx.lineTo(0.28 * s, -0.45 * hScale * s);
    ctx.lineTo(-0.28 * s, -0.45 * hScale * s);
    ctx.closePath();
    ctx.fill();

    // Flowing Animated Scarf Ribbon
    const wave = Math.sin(p.stridePhase * 1.4 + timeSec * 5) * 0.22 * s;
    ctx.fillStyle = skin.scarfColor;
    ctx.beginPath();
    ctx.moveTo(-0.26 * s, -1.42 * hScale * s);
    ctx.lineTo(0.26 * s, -1.42 * hScale * s);
    ctx.quadraticCurveTo(0.32 * s + wave, -0.95 * hScale * s, 0.14 * s + wave * 1.5, -0.58 * hScale * s);
    ctx.lineTo(-0.18 * s + wave * 1.2, -0.62 * hScale * s);
    ctx.closePath();
    ctx.fill();

    // Hip Lantern Glow
    const lanX = 0.44 * s;
    const lanY = -0.82 * hScale * s;
    const lanHalo = ctx.createRadialGradient(lanX, lanY, 0, lanX, lanY, 0.72 * s);
    lanHalo.addColorStop(0, hexToRgba(skin.lanternColor, 0.75));
    lanHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lanHalo;
    ctx.beginPath();
    ctx.arc(lanX, lanY, 0.72 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(lanX, lanY, Math.max(2, 0.12 * s), 0, Math.PI * 2);
    ctx.fill();

    // Hood / Helmet matching selected skin crestStyle
    const headY = -1.68 * hScale * s;
    ctx.fillStyle = skin.cloakShade;
    ctx.beginPath();
    ctx.arc(0, headY, 0.34 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (skin.crestStyle === 'ronin_hat') {
      ctx.fillStyle = skin.cloakColor;
      ctx.beginPath();
      ctx.moveTo(0, headY - 0.38 * s);
      ctx.lineTo(-0.62 * s, headY - 0.04 * s);
      ctx.lineTo(0.62 * s, headY - 0.04 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (skin.crestStyle === 'horned_helm' || skin.crestStyle === 'void_crown') {
      ctx.fillStyle = skin.scarfColor;
      ctx.beginPath();
      ctx.moveTo(-0.22 * s, headY - 0.2 * s);
      ctx.lineTo(-0.38 * s, headY - 0.56 * s);
      ctx.lineTo(-0.08 * s, headY - 0.3 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0.22 * s, headY - 0.2 * s);
      ctx.lineTo(0.38 * s, headY - 0.56 * s);
      ctx.lineTo(0.08 * s, headY - 0.3 * s);
      ctx.fill();
    } else if (skin.crestStyle === 'halo_crown') {
      ctx.strokeStyle = skin.scarfColor;
      ctx.lineWidth = Math.max(1.5, 0.07 * s);
      ctx.beginPath();
      ctx.ellipse(0, headY - 0.38 * s, 0.42 * s, 0.1 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Shadow Shield Dome
    if (p.shieldActive) {
      ctx.strokeStyle = hexToRgba('#FBBF24', 0.85);
      ctx.fillStyle = hexToRgba('#FBBF24', 0.12);
      ctx.lineWidth = Math.max(1.6, 0.08 * s);
      ctx.beginPath();
      ctx.arc(0, -1.0 * hScale * s, 1.05 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawShadowCopy(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    shadowZ: number,
    timeSec: number,
  ): void {
    const p = this.projectInto(state.player.x * 0.96, 0, shadowZ, this.projA);
    if (!p.visible) return;
    const s = p.scale;
    const alpha = Math.min(0.92, 0.32 + state.player.shadowProximity * 0.62);
    const sway = Math.sin(timeSec * 8) * 0.08 * s;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Smoky silhouette looming behind player
    const grad = ctx.createRadialGradient(p.sx, p.sy - 1.1 * s, 0.1 * s, p.sx, p.sy - 1.0 * s, 1.3 * s);
    grad.addColorStop(0, '#0B0414');
    grad.addColorStop(0.6, 'rgba(26, 8, 42, 0.72)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.sx + sway, p.sy - 1.05 * s, 1.0 * s, 1.38 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing menacing Shadow Copy eyes
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(p.sx - 0.2 * s + sway, p.sy - 1.62 * s, 0.1 * s, 0.06 * s, 0.2, 0, Math.PI * 2);
    ctx.ellipse(p.sx + 0.2 * s + sway, p.sy - 1.62 * s, 0.1 * s, 0.06 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAtmosphericOverlays(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    world: WorldTheme,
    width: number,
    height: number,
    timeSec: number,
  ): void {
    // Crisp radial speed lines at high velocity or during Dash
    if (state.phase === 'playing' && state.speedLinesIntensity > 0.1 && !state.reducedEffects) {
      const alpha = state.speedLinesIntensity * 0.24;
      ctx.strokeStyle = hexToRgba(state.player.dashTimer > 0 ? '#38BDF8' : world.particleColor, alpha);
      ctx.lineWidth = 1.5;
      const lines = 10;
      for (let i = 0; i < lines; i++) {
        const ang = (i / lines) * Math.PI * 2 + (timeSec * 0.6) % (Math.PI * 2);
        const r1 = Math.min(width, height) * (0.42 + ((i * 13) % 10) * 0.015);
        const r2 = Math.max(width, height) * 0.76;
        ctx.beginPath();
        ctx.moveTo(this.cam.cx + Math.cos(ang) * r1, this.cam.horizonY + Math.sin(ang) * r1);
        ctx.lineTo(this.cam.cx + Math.cos(ang) * r2, this.cam.horizonY + Math.sin(ang) * r2);
        ctx.stroke();
      }
    }

    // Danger crimson edge vignette when Shadow Copy is right behind after a stumble
    if (state.phase === 'playing' && state.player.shadowProximity > 0.55) {
      const dangerAlpha = (state.player.shadowProximity - 0.55) * 0.9 * (0.78 + Math.sin(timeSec * 12) * 0.22);
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.55,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.55,
        Math.max(width, height) * 0.74,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(225, 29, 72, ${Math.min(0.42, dangerAlpha)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }
  }
}
