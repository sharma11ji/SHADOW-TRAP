import { SKIN_BY_ID } from '../constants';
import type { SkinDef, WorldId } from '../types';
import {
  laneToX,
  RUNNER_LANE_WIDTH,
  RUNNER_VISIBLE_DISTANCE,
  SUBWAY_ZONE_NAMES,
} from './engine';
import { HOVERBOARD_BY_ID } from './progression';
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

interface ZonePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  cityFar: string;
  cityNear: string;
  ballastEven: string;
  ballastOdd: string;
  wallColor: string;
  wallTrim: string;
  accent: string;
  isTunnel?: boolean;
  isNight?: boolean;
}

const ZONE_PALETTES: Record<WorldId, ZonePalette> = {
  forest: {
    skyTop: '#1D6FD8',
    skyMid: '#56B4F5',
    skyBottom: '#BAE6FD',
    cityFar: '#3B6EA8',
    cityNear: '#274E82',
    ballastEven: '#5B6475',
    ballastOdd: '#4E5666',
    wallColor: '#B45309',
    wallTrim: '#F59E0B',
    accent: '#22D3EE',
  },
  city: {
    skyTop: '#4C1D95',
    skyMid: '#DB2777',
    skyBottom: '#FDBA74',
    cityFar: '#5B21B6',
    cityNear: '#3B0764',
    ballastEven: '#525266',
    ballastOdd: '#454558',
    wallColor: '#334155',
    wallTrim: '#EC4899',
    accent: '#F472B6',
    isNight: true,
  },
  underground: {
    skyTop: '#0B1120',
    skyMid: '#1E293B',
    skyBottom: '#334155',
    cityFar: '#0F172A',
    cityNear: '#1E293B',
    ballastEven: '#3F4756',
    ballastOdd: '#353C4A',
    wallColor: '#475569',
    wallTrim: '#FACC15',
    accent: '#38BDF8',
    isTunnel: true,
    isNight: true,
  },
  castle: {
    skyTop: '#7C2D12',
    skyMid: '#EA580C',
    skyBottom: '#FDE047',
    cityFar: '#78350F',
    cityNear: '#451A03',
    ballastEven: '#635B55',
    ballastOdd: '#564E49',
    wallColor: '#9A3412',
    wallTrim: '#FBBF24',
    accent: '#FBBF24',
  },
  shadow: {
    skyTop: '#06091B',
    skyMid: '#1E1B4B',
    skyBottom: '#0E7490',
    cityFar: '#172554',
    cityNear: '#0F172A',
    ballastEven: '#384152',
    ballastOdd: '#2E3645',
    wallColor: '#1E293B',
    wallTrim: '#22D3EE',
    accent: '#22D3EE',
    isNight: true,
  },
};

const TRAIN_LIVERIES = [
  { body: '#DC2626', side: '#991B1B', roof: '#E2E8F0', stripe: '#FACC15', cab: '#1E293B' },
  { body: '#0284C7', side: '#0369A1', roof: '#F1F5F9', stripe: '#38BDF8', cab: '#0F172A' },
  { body: '#D97706', side: '#B45309', roof: '#FEF3C7', stripe: '#EC4899', cab: '#1E293B' },
  { body: '#059669', side: '#047857', roof: '#E2E8F0', stripe: '#A3E635', cab: '#0F172A' },
] as const;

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
 * phone and tablet viewports so all 3 lanes, the player, train roofs, and deep
 * track lookahead stay clearly framed without clipping.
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
    camY: 4.95 + playerY * 0.72 + (isMenu ? Math.sin(timeSec * 0.8) * 0.14 : 0),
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
    this.starField = Array.from({ length: 42 }, (_, i) => ({
      nx: ((i * 73 + 17) % 100) / 100,
      ny: ((i * 41 + 11) % 48) / 100,
      r: 1.0 + (i % 3) * 0.65,
      a: 0.3 + ((i * 19) % 60) / 100,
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
    const palette = ZONE_PALETTES[state.worldId] ?? ZONE_PALETTES.forest;
    const skin = SKIN_BY_ID[state.skinId];
    const dt = this.camInitialized ? Math.max(0, Math.min(0.05, timeSec - this.lastTimeSec)) : 1 / 60;
    this.lastTimeSec = timeSec;

    const target = computeRunnerCameraTargets(
      width,
      height,
      state.player.x,
      state.player.y,
      state.player.rollAngle,
      state.player.dashTimer > 0 || state.player.jetpackTimer > 0,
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

    const shakeMag = state.trauma > 0.02 ? state.trauma * state.trauma * 10 : 0;
    this.cam.shakeX = shakeMag > 0.25 ? Math.sin(timeSec * 53) * shakeMag : 0;
    this.cam.shakeY = shakeMag > 0.25 ? Math.cos(timeSec * 47) * shakeMag : 0;

    ctx.save();
    if (Math.abs(this.cam.roll) > 0.002) {
      ctx.translate(width * 0.5, height * 0.5);
      ctx.rotate(this.cam.roll);
      ctx.translate(-width * 0.5, -height * 0.5);
    }

    // 1. Vibrant Metro Sky, Clouds / Stars & City Skyline
    this.drawSkyAndHorizon(ctx, palette, width, height, timeSec, state);

    // 2. 3 Railway Tracks with sleepers, steel rails, station walls & props
    this.drawTrackSegments(ctx, state, palette, timeSec);

    // 3. Painter-sorted queue for trains, ramps, barriers, coins, powerups, hero, Guard+Dog & particles
    this.drawCount = 0;
    for (let i = 0; i < state.obstacles.length; i++) {
      const ob = state.obstacles[i];
      if (ob.active && ob.z + ob.length * 0.5 > -6 && ob.z - ob.length * 0.5 < RUNNER_VISIBLE_DISTANCE) {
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

    const guardZ = -1.6 - (1 - state.player.shadowProximity) * 3.8;
    if (state.phase !== 'menu' || state.player.shadowProximity > 0.1) {
      this.pushDraw('shadow', guardZ, 0);
    }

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
        this.drawObstacle(ctx, state.obstacles[item.index], palette, timeSec);
      } else if (item.kind === 'ember') {
        this.drawCoinOrKey(ctx, state.embers[item.index], timeSec);
      } else if (item.kind === 'powerup') {
        this.drawPowerup(ctx, state.powerups[item.index], timeSec);
      } else if (item.kind === 'particle') {
        this.drawParticle(ctx, state.particles[item.index]);
      } else if (item.kind === 'player') {
        this.drawHero(ctx, state, skin, timeSec);
      } else if (item.kind === 'shadow') {
        this.drawInspectorAndDog(ctx, state, guardZ, timeSec);
      }
    }

    // 4. Overhead railway catenary gantries
    this.drawOverheadGantries(ctx, state, palette);

    // 5. Zone Transition Banner + Speed lines + Guard Danger Vignette
    this.drawAtmosphericOverlays(ctx, state, palette, width, height, timeSec);

    ctx.restore();
  }

  private drawSkyAndHorizon(
    ctx: CanvasRenderingContext2D,
    palette: ZonePalette,
    width: number,
    height: number,
    timeSec: number,
    state: RunnerState,
  ): void {
    const horizonY = this.cam.horizonY + this.cam.shakeY;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + height * 0.08);
    skyGrad.addColorStop(0, palette.skyTop);
    skyGrad.addColorStop(0.62, palette.skyMid);
    skyGrad.addColorStop(1, palette.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-30, -30, width + 60, height + 60);

    if (palette.isNight) {
      for (let i = 0; i < this.starField.length; i++) {
        const s = this.starField[i];
        const sx = s.nx * width;
        const sy = s.ny * horizonY * 1.2;
        const twinkle = 0.6 + Math.sin(timeSec * 2.2 + s.tw) * 0.4;
        ctx.fillStyle = `rgba(248, 250, 252, ${s.a * twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Bright sun & stylized puffy Subway Surfers clouds
      const sunX = width * 0.72 - this.cam.camX * 5;
      const sunY = horizonY * 0.42;
      const sunR = Math.max(22, Math.min(width, height) * 0.068);
      const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.8);
      sunHalo.addColorStop(0, 'rgba(254, 249, 195, 0.9)');
      sunHalo.addColorStop(0.5, 'rgba(253, 224, 71, 0.25)');
      sunHalo.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = sunHalo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Fluffy vector clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let c = 0; c < 4; c++) {
        const cx = (((c * 0.29 + timeSec * 0.012) % 1.2) - 0.1) * width - this.cam.camX * 4;
        const cy = horizonY * (0.28 + (c % 2) * 0.22);
        const cr = 16 + (c % 3) * 6;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.arc(cx + cr * 0.9, cy - cr * 0.25, cr * 0.82, 0, Math.PI * 2);
        ctx.arc(cx + cr * 1.75, cy + cr * 0.08, cr * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Layered Metro City Skyline
    const swayFar = -this.cam.camX * 6;
    ctx.fillStyle = palette.cityFar;
    const farCount = 12;
    const bwFar = (width + 80) / farCount;
    for (let i = 0; i < farCount; i++) {
      const bx = i * bwFar - 40 + (swayFar % bwFar);
      const bh = (0.12 + ((i * 37) % 15) * 0.012) * height;
      ctx.fillRect(bx, horizonY - bh, bwFar * 0.92, bh + 10);
    }

    const swayNear = -this.cam.camX * 11;
    ctx.fillStyle = palette.cityNear;
    const nearCount = 9;
    const bwNear = (width + 90) / nearCount;
    for (let i = 0; i < nearCount; i++) {
      const bx = i * bwNear - 45 + (swayNear % bwNear);
      const bh = (0.08 + ((i * 53) % 12) * 0.011) * height;
      ctx.fillRect(bx, horizonY - bh, bwNear * 0.88, bh + 10);
      if (palette.isNight) {
        ctx.fillStyle = hexToRgba('#FDE047', 0.45);
        for (let wy = 8; wy < bh - 10; wy += 12) {
          ctx.fillRect(bx + 6, horizonY - bh + wy, 4, 5);
          if (bwNear > 32) ctx.fillRect(bx + 16, horizonY - bh + wy, 4, 5);
        }
        ctx.fillStyle = palette.cityNear;
      }
    }

    // Ground / Yard floor below horizon
    const yardGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    yardGrad.addColorStop(0, palette.cityNear);
    yardGrad.addColorStop(0.28, '#1E293B');
    yardGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = yardGrad;
    ctx.fillRect(-30, horizonY, width + 60, height - horizonY + 60);
  }

  private drawTrackSegments(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    palette: ZonePalette,
    timeSec: number,
  ): void {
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
      this.drawSingleSegment(ctx, seg, palette, timeSec, activeLaneIdx);
    }
  }

  private drawSingleSegment(
    ctx: CanvasRenderingContext2D,
    seg: RunnerTrackSegment,
    palette: ZonePalette,
    timeSec: number,
    activeLaneIdx: number,
  ): void {
    const segPal = ZONE_PALETTES[seg.worldId] ?? palette;
    const zNear = Math.max(this.cam.camZ + NEAR_CLIP_Z, seg.zStart);
    const zFar = Math.min(RUNNER_VISIBLE_DISTANCE, seg.zStart + seg.length);
    if (zFar <= zNear) return;

    const fogT = Math.min(1, Math.max(0, zNear / RUNNER_VISIBLE_DISTANCE));
    const isAlt = seg.index % 2 === 0;

    // 3 Railway Track Lanes
    for (let i = 0; i < 3; i++) {
      const leftX = (i - 1.5) * RUNNER_LANE_WIDTH;
      const rightX = (i - 0.5) * RUNNER_LANE_WIDTH;

      const p1 = this.projectInto(leftX, 0, zNear, this.projA);
      const p2 = this.projectInto(rightX, 0, zNear, this.projB);
      const p3 = this.projectInto(rightX, 0, zFar, this.projC);
      const p4 = this.projectInto(leftX, 0, zFar, this.projD);
      if (!p1.visible || !p2.visible || !p3.visible || !p4.visible) continue;

      if (seg.gapLanes[i]) {
        ctx.fillStyle = '#070910';
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexToRgba('#EF4444', 0.8 * (1 - fogT * 0.7));
        ctx.lineWidth = Math.max(1.5, p1.scale * 0.08);
        ctx.stroke();
        continue;
      }

      // Crushed stone railway ballast
      ctx.fillStyle = isAlt ? segPal.ballastEven : segPal.ballastOdd;
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.lineTo(p4.sx, p4.sy);
      ctx.closePath();
      ctx.fill();

      // Subtle highlight on active player lane
      if (i === activeLaneIdx) {
        ctx.fillStyle = hexToRgba(segPal.accent, 0.09 * (1 - fogT * 0.7));
        ctx.fill();
      }

      // Repeating Wooden Railway Sleepers (4 ties per segment!)
      const ties = 4;
      const laneCenter = (i - 1) * RUNNER_LANE_WIDTH;
      for (let t = 0; t < ties; t++) {
        const tz = seg.zStart + (t + 0.5) * (seg.length / ties);
        if (tz <= zNear || tz >= zFar) continue;
        const tl = this.projectInto(laneCenter - 0.96, 0.02, tz, this.projE);
        const tr = this.projectInto(laneCenter + 0.96, 0.02, tz, this.projF);
        if (tl.visible && tr.visible) {
          ctx.strokeStyle = hexToRgba('#78350F', 0.92 * (1 - fogT * 0.65));
          ctx.lineWidth = Math.max(1.5, tl.scale * 0.24);
          ctx.beginPath();
          ctx.moveTo(tl.sx, tl.sy);
          ctx.lineTo(tr.sx, tr.sy);
          ctx.stroke();
        }
      }

      // Twin gleaming Steel Rails per lane
      for (const railOff of [-0.68, 0.68]) {
        const rx = laneCenter + railOff;
        const rNear = this.projectInto(rx, 0.05, zNear, this.projE);
        const rFar = this.projectInto(rx, 0.05, zFar, this.projF);
        if (rNear.visible && rFar.visible) {
          ctx.strokeStyle = hexToRgba('#E2E8F0', 0.88 * (1 - fogT * 0.65));
          ctx.lineWidth = Math.max(1.2, rNear.scale * 0.095);
          ctx.beginPath();
          ctx.moveTo(rNear.sx, rNear.sy);
          ctx.lineTo(rFar.sx, rFar.sy);
          ctx.stroke();
        }
      }

      // Lane separator yellow line
      if (i > 0) {
        ctx.strokeStyle = hexToRgba('#FACC15', 0.34 * (1 - fogT * 0.72));
        ctx.lineWidth = Math.max(1, p1.scale * 0.045);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.stroke();
      }
    }

    // Left & Right Subway Platform Walls / Curbs
    const curbW = 0.85;
    const curbH = 0.75;
    for (const side of [-1, 1] as const) {
      const innerX = side * TRACK_HALF_WIDTH;
      const outerX = side * (TRACK_HALF_WIDTH + curbW);
      const a = this.projectInto(innerX, curbH, zNear, this.projA);
      const b = this.projectInto(outerX, curbH, zNear, this.projB);
      const c = this.projectInto(outerX, curbH, zFar, this.projC);
      const d = this.projectInto(innerX, curbH, zFar, this.projD);
      if (a.visible && b.visible && c.visible && d.visible) {
        ctx.fillStyle = isAlt ? '#CBD5E1' : '#94A3B8';
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.lineTo(c.sx, c.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.closePath();
        ctx.fill();

        // Yellow safety edge strip along platform curb!
        ctx.strokeStyle = hexToRgba('#FACC15', 0.88 * (1 - fogT * 0.75));
        ctx.lineWidth = Math.max(1.5, a.scale * 0.09);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.stroke();
      }

      const baseNear = this.projectInto(innerX, 0, zNear, this.projE);
      const baseFar = this.projectInto(innerX, 0, zFar, this.projF);
      if (a.visible && d.visible && baseNear.visible && baseFar.visible) {
        ctx.fillStyle = isAlt ? segPal.wallColor : '#334155';
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(baseNear.sx, baseNear.sy);
        ctx.lineTo(baseFar.sx, baseFar.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Distance atmospheric blend
    if (fogT > 0.42) {
      const f1 = this.projectInto(-TRACK_HALF_WIDTH - curbW, 0, zNear, this.projA);
      const f2 = this.projectInto(TRACK_HALF_WIDTH + curbW, 0, zNear, this.projB);
      const f3 = this.projectInto(TRACK_HALF_WIDTH + curbW, 0, zFar, this.projC);
      const f4 = this.projectInto(-TRACK_HALF_WIDTH - curbW, 0, zFar, this.projD);
      if (f1.visible && f2.visible && f3.visible && f4.visible) {
        ctx.fillStyle = hexToRgba(segPal.skyBottom, (fogT - 0.42) * 0.65);
        ctx.beginPath();
        ctx.moveTo(f1.sx, f1.sy);
        ctx.lineTo(f2.sx, f2.sy);
        ctx.lineTo(f3.sx, f3.sy);
        ctx.lineTo(f4.sx, f4.sy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Flanking trackside props (station signs, graffiti walls, signal lights, trees)
    const propZ = seg.zStart + seg.length * 0.5;
    if (propZ > this.cam.camZ + 2 && propZ < RUNNER_VISIBLE_DISTANCE - 10) {
      if (seg.hasLeftProp) {
        this.drawSideProp(ctx, -(TRACK_HALF_WIDTH + 1.55), propZ, seg.propKind, segPal, timeSec, seg.index);
      }
      if (seg.hasRightProp) {
        this.drawSideProp(ctx, TRACK_HALF_WIDTH + 1.55, propZ, seg.propKind, segPal, timeSec, seg.index + 1);
      }
    }
  }

  private drawSideProp(
    ctx: CanvasRenderingContext2D,
    x: number,
    z: number,
    kind: RunnerTrackSegment['propKind'],
    palette: ZonePalette,
    timeSec: number,
    seed: number,
  ): void {
    const base = this.projectInto(x, 0.75, z, this.projA);
    if (!base.visible) return;
    const s = base.scale;
    const fogAlpha = Math.max(0.2, 1 - z / RUNNER_VISIBLE_DISTANCE);
    ctx.save();
    ctx.globalAlpha = fogAlpha;

    if (kind === 'station_sign') {
      const h = 3.8 * s;
      ctx.fillStyle = '#334155';
      ctx.fillRect(base.sx - 0.1 * s, base.sy - h, 0.2 * s, h);
      const signW = 1.9 * s;
      const signH = 0.85 * s;
      const dir = x < 0 ? 1 : -1;
      const sx = x < 0 ? base.sx - signW * 0.3 : base.sx - signW * 0.7;
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(sx, base.sy - h, signW, signH);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = Math.max(1.2, 0.08 * s);
      ctx.strokeRect(sx, base.sy - h, signW, signH);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx + signW * 0.14, base.sy - h + signH * 0.35, signW * 0.72, Math.max(2, signH * 0.28));
      void dir;
    } else if (kind === 'graffiti_wall') {
      const w = 1.6 * s;
      const h = 3.4 * s;
      ctx.fillStyle = '#475569';
      ctx.fillRect(base.sx - w * 0.5, base.sy - h, w, h);
      const artColors = ['#EC4899', '#22D3EE', '#FACC15', '#A3E635'];
      ctx.fillStyle = artColors[seed % artColors.length];
      ctx.beginPath();
      ctx.arc(base.sx, base.sy - h * 0.55, w * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = artColors[(seed + 1) % artColors.length];
      ctx.fillRect(base.sx - w * 0.38, base.sy - h * 0.32, w * 0.76, h * 0.16);
    } else if (kind === 'signal_tower') {
      const h = 4.6 * s;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(base.sx - 0.14 * s, base.sy - h, 0.28 * s, h);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(base.sx - 0.34 * s, base.sy - h - 0.2 * s, 0.68 * s, 1.3 * s);
      const greenOn = Math.floor(timeSec * 1.5 + seed) % 2 === 0;
      ctx.fillStyle = greenOn ? '#22C55E' : '#334155';
      ctx.beginPath();
      ctx.arc(base.sx, base.sy - h + 0.18 * s, Math.max(2, 0.18 * s), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = greenOn ? '#334155' : '#EF4444';
      ctx.beginPath();
      ctx.arc(base.sx, base.sy - h + 0.68 * s, Math.max(2, 0.18 * s), 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'lantern_post') {
      const h = 4.4 * s;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(base.sx - 0.12 * s, base.sy - h, 0.24 * s, h);
      const armDir = x < 0 ? 1 : -1;
      ctx.fillRect(base.sx, base.sy - h, armDir * 0.9 * s, 0.16 * s);
      const lx = base.sx + armDir * 0.85 * s;
      const ly = base.sy - h + 0.38 * s;
      const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, 1.2 * s);
      halo.addColorStop(0, hexToRgba(palette.accent, 0.7));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lx, ly, 1.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.8, 0.2 * s), 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'tree') {
      const trunkH = 3.8 * s;
      ctx.fillStyle = '#78350F';
      ctx.fillRect(base.sx - 0.22 * s, base.sy - trunkH, 0.44 * s, trunkH);
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.arc(base.sx, base.sy - trunkH * 1.15, 1.25 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22C55E';
      ctx.beginPath();
      ctx.arc(base.sx - 0.35 * s, base.sy - trunkH * 1.25, 0.85 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const h = 4.6 * s;
      const w = 0.85 * s;
      ctx.fillStyle = '#334155';
      ctx.fillRect(base.sx - w * 0.5, base.sy - h, w, h);
      ctx.fillStyle = palette.wallTrim;
      ctx.fillRect(base.sx - w * 0.14, base.sy - h * 0.82, w * 0.28, h * 0.55);
    }

    ctx.restore();
  }

  private drawOverheadGantries(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    palette: ZonePalette,
  ): void {
    for (let i = 0; i < state.segments.length; i++) {
      const seg = state.segments[i];
      if (!seg.active || !seg.hasOverheadArch) continue;
      const az = seg.zStart + seg.length * 0.5;
      if (az <= this.cam.camZ + 2.5 || az >= RUNNER_VISIBLE_DISTANCE - 10) continue;
      const leftB = this.projectInto(-(TRACK_HALF_WIDTH + 0.6), 0, az, this.projA);
      const rightB = this.projectInto(TRACK_HALF_WIDTH + 0.6, 0, az, this.projB);
      const leftT = this.projectInto(-(TRACK_HALF_WIDTH + 0.6), 6.2, az, this.projC);
      const rightT = this.projectInto(TRACK_HALF_WIDTH + 0.6, 6.2, az, this.projD);
      if (!leftB.visible || !rightB.visible || !leftT.visible || !rightT.visible) continue;

      const s = leftB.scale;
      ctx.save();
      ctx.globalAlpha = Math.max(0.18, 1 - az / RUNNER_VISIBLE_DISTANCE);
      ctx.fillStyle = palette.isTunnel ? '#1E293B' : '#334155';
      const pw = Math.max(2, 0.36 * s);
      ctx.fillRect(leftB.sx - pw * 0.5, leftT.sy, pw, leftB.sy - leftT.sy);
      ctx.fillRect(rightB.sx - pw * 0.5, rightT.sy, pw, rightB.sy - rightT.sy);
      ctx.fillRect(leftT.sx - pw * 0.5, leftT.sy - pw * 0.4, rightT.sx - leftT.sx + pw, Math.max(3, 0.52 * s));
      // Overhead signal light box
      ctx.fillStyle = palette.isTunnel ? '#FEF08A' : palette.accent;
      ctx.fillRect((leftT.sx + rightT.sx) * 0.5 - 0.6 * s, leftT.sy + 0.1 * s, 1.2 * s, Math.max(2, 0.22 * s));
      ctx.restore();
    }
  }

  private drawObstacle(
    ctx: CanvasRenderingContext2D,
    ob: RunnerObstacle,
    palette: ZonePalette,
    timeSec: number,
  ): void {
    const cx = laneToX(ob.lane);
    const halfW = ob.halfWidth;
    const zNear = Math.max(this.cam.camZ + NEAR_CLIP_Z, ob.z - ob.length * 0.5);
    const zFar = ob.z + ob.length * 0.5;
    if (zFar <= zNear) return;

    if (ob.kind === 'abyss_gap') {
      const p = this.projectInto(cx, 0.12, zNear, this.projA);
      if (p.visible) {
        const s = p.scale;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.fillRect(p.sx - halfW * s, p.sy - 0.08 * s, halfW * 2 * s, Math.max(2, 0.14 * s));
      }
      return;
    }

    const fogAlpha = Math.max(0.28, 1 - ob.z / RUNNER_VISIBLE_DISTANCE);
    ctx.save();
    ctx.globalAlpha = fogAlpha;

    // Sloped Yellow/Orange Boarding Ramp leading onto a Train Roof!
    if (ob.kind === 'train_ramp' || ob.isRamp) {
      const nb1 = this.projectInto(cx - halfW, 0, zNear, this.projA);
      const nb2 = this.projectInto(cx + halfW, 0, zNear, this.projB);
      const ft1 = this.projectInto(cx - halfW, ob.roofY, zFar, this.projC);
      const ft2 = this.projectInto(cx + halfW, ob.roofY, zFar, this.projD);
      const fb1 = this.projectInto(cx - halfW, 0, zFar, this.projE);
      const fb2 = this.projectInto(cx + halfW, 0, zFar, this.projF);
      if (nb1.visible && nb2.visible && ft1.visible && ft2.visible) {
        // Side faces if visible
        if (cx > this.cam.camX && fb1.visible) {
          ctx.fillStyle = '#B45309';
          ctx.beginPath();
          ctx.moveTo(nb1.sx, nb1.sy);
          ctx.lineTo(ft1.sx, ft1.sy);
          ctx.lineTo(fb1.sx, fb1.sy);
          ctx.closePath();
          ctx.fill();
        } else if (cx <= this.cam.camX && fb2.visible) {
          ctx.fillStyle = '#B45309';
          ctx.beginPath();
          ctx.moveTo(nb2.sx, nb2.sy);
          ctx.lineTo(ft2.sx, ft2.sy);
          ctx.lineTo(fb2.sx, fb2.sy);
          ctx.closePath();
          ctx.fill();
        }
        // Sloped deck
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(nb1.sx, nb1.sy);
        ctx.lineTo(nb2.sx, nb2.sy);
        ctx.lineTo(ft2.sx, ft2.sy);
        ctx.lineTo(ft1.sx, ft1.sy);
        ctx.closePath();
        ctx.fill();

        // Guiding upward chevron stripes on ramp
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = Math.max(1.5, nb1.scale * 0.12);
        for (const frac of [0.25, 0.55, 0.82]) {
          const lz = zNear + (zFar - zNear) * frac;
          const ly = ob.roofY * frac + 0.04;
          const cl = this.projectInto(cx - halfW * 0.65, ly, lz, this.projE);
          const cr = this.projectInto(cx + halfW * 0.65, ly, lz, this.projF);
          const cm = this.projectInto(cx, ly + 0.15, lz + 0.6, this.projG);
          if (cl.visible && cr.visible && cm.visible) {
            ctx.beginPath();
            ctx.moveTo(cl.sx, cl.sy);
            ctx.lineTo(cm.sx, cm.sy);
            ctx.lineTo(cr.sx, cr.sy);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      return;
    }

    const b1 = this.projectInto(cx - halfW, ob.bottomY, zNear, this.projA);
    const b2 = this.projectInto(cx + halfW, ob.bottomY, zNear, this.projB);
    const t1 = this.projectInto(cx - halfW, ob.bottomY + ob.height, zNear, this.projC);
    const t2 = this.projectInto(cx + halfW, ob.bottomY + ob.height, zNear, this.projD);
    if (!b1.visible || !b2.visible || !t1.visible || !t2.visible) {
      ctx.restore();
      return;
    }

    if (ob.kind === 'low_barrier') {
      // Classic Subway Surfers Red & White Striped Railway Sawhorse Barrier
      const s = b1.scale;
      const w = b2.sx - b1.sx;
      const h = b1.sy - t1.sy;
      // Legs
      ctx.fillStyle = '#334155';
      const legW = Math.max(2, w * 0.08);
      ctx.fillRect(t1.sx + w * 0.08, t1.sy + h * 0.45, legW, h * 0.55);
      ctx.fillRect(t2.sx - w * 0.08 - legW, t1.sy + h * 0.45, legW, h * 0.55);
      // Red & White striped crossbar
      const barH = Math.max(5, h * 0.48);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(t1.sx, t1.sy, w, barH);
      ctx.fillStyle = '#F8FAFC';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(t1.sx + (i * 2 + 0.35) * (w / 8), t1.sy, (w / 8) * 0.9, barH);
      }
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(1.2, 0.05 * s);
      ctx.strokeRect(t1.sx, t1.sy, w, barH);
    } else if (ob.kind === 'high_arch') {
      // Elevated Railway Sign / Signal Board -> SLIDE UNDER
      const s = b1.scale;
      const w = b2.sx - b1.sx;
      const beamH = Math.max(6, (b1.sy - t1.sy) * 0.56);
      const groundL = this.projectInto(cx - halfW, 0, zNear, this.projE);
      const groundR = this.projectInto(cx + halfW, 0, zNear, this.projF);
      ctx.fillStyle = '#475569';
      if (groundL.visible && groundR.visible) {
        const postW = Math.max(3, 0.16 * s);
        ctx.fillRect(t1.sx, t1.sy, postW, groundL.sy - t1.sy);
        ctx.fillRect(t2.sx - postW, t2.sy, postW, groundR.sy - t2.sy);
      }
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(t1.sx, t1.sy, w, beamH);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(t1.sx, t1.sy, w, Math.max(2, beamH * 0.18));
      // Glowing cyan "SLIDE" underline bar
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(t1.sx, t1.sy + beamH - Math.max(2, 0.16 * s), w, Math.max(2, 0.16 * s));
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = Math.max(1.2, 0.05 * s);
      ctx.strokeRect(t1.sx, t1.sy, w, beamH);
    } else if (ob.kind === 'monolith' || ob.kind === 'train_moving') {
      // Full 3D Extruded Subway Train Car!
      const livery = TRAIN_LIVERIES[ob.trainVariant % TRAIN_LIVERIES.length];
      const ft1 = this.projectInto(cx - halfW, ob.bottomY + ob.height, zFar, this.projE);
      const ft2 = this.projectInto(cx + halfW, ob.bottomY + ob.height, zFar, this.projF);
      const fb1 = this.projectInto(cx - halfW, ob.bottomY, zFar, this.projG);
      const fb2 = this.projectInto(cx + halfW, ob.bottomY, zFar, this.projH);

      // Train Roof Deck (corrugated silver roof with AC unit)
      if (ft1.visible && ft2.visible) {
        ctx.fillStyle = livery.roof;
        ctx.beginPath();
        ctx.moveTo(t1.sx, t1.sy);
        ctx.lineTo(t2.sx, t2.sy);
        ctx.lineTo(ft2.sx, ft2.sy);
        ctx.lineTo(ft1.sx, ft1.sy);
        ctx.closePath();
        ctx.fill();

        // Roof ridge stripes
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.lineWidth = Math.max(1, b1.scale * 0.04);
        ctx.beginPath();
        ctx.moveTo((t1.sx + t2.sx) * 0.5, t1.sy);
        ctx.lineTo((ft1.sx + ft2.sx) * 0.5, ft1.sy);
        ctx.stroke();
      }

      // Side Wall facing camera (with passenger windows & graffiti stripe)
      if (cx > this.cam.camX && ft1.visible && fb1.visible) {
        ctx.fillStyle = livery.side;
        ctx.beginPath();
        ctx.moveTo(t1.sx, t1.sy);
        ctx.lineTo(ft1.sx, ft1.sy);
        ctx.lineTo(fb1.sx, fb1.sy);
        ctx.lineTo(b1.sx, b1.sy);
        ctx.closePath();
        ctx.fill();
      } else if (cx <= this.cam.camX && ft2.visible && fb2.visible) {
        ctx.fillStyle = livery.side;
        ctx.beginPath();
        ctx.moveTo(t2.sx, t2.sy);
        ctx.lineTo(ft2.sx, ft2.sy);
        ctx.lineTo(fb2.sx, fb2.sy);
        ctx.lineTo(b2.sx, b2.sy);
        ctx.closePath();
        ctx.fill();
      }

      // Front Cab Face
      const w = b2.sx - b1.sx;
      const h = b1.sy - t1.sy;
      ctx.fillStyle = livery.body;
      ctx.fillRect(t1.sx, t1.sy, w, h);

      // Livery accent stripe
      ctx.fillStyle = livery.stripe;
      ctx.fillRect(t1.sx, t1.sy + h * 0.52, w, Math.max(2, h * 0.14));

      // Cab Windshield
      ctx.fillStyle = livery.cab;
      ctx.fillRect(t1.sx + w * 0.12, t1.sy + h * 0.16, w * 0.76, h * 0.3);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.fillRect(t1.sx + w * 0.16, t1.sy + h * 0.19, w * 0.28, h * 0.22);

      // Destination LED board
      ctx.fillStyle = ob.kind === 'train_moving' ? '#FACC15' : '#38BDF8';
      ctx.fillRect(t1.sx + w * 0.26, t1.sy + h * 0.05, w * 0.48, Math.max(2, h * 0.07));

      // Twin Headlights (blazing bright on moving express trains!)
      const isMoving = ob.kind === 'train_moving';
      const hlPulse = isMoving ? 0.85 + Math.sin(timeSec * 14) * 0.15 : 0.45;
      const hlR = Math.max(2.2, w * 0.085);
      for (const lxFrac of [0.24, 0.76]) {
        const hx = t1.sx + w * lxFrac;
        const hy = t1.sy + h * 0.78;
        if (isMoving) {
          const glow = ctx.createRadialGradient(hx, hy, hlR * 0.2, hx, hy, hlR * 3.8);
          glow.addColorStop(0, `rgba(254, 249, 195, ${0.9 * hlPulse})`);
          glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(hx, hy, hlR * 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = isMoving ? '#FEF9C3' : '#CBD5E1';
        ctx.beginPath();
        ctx.arc(hx, hy, hlR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cowcatcher / lower bumper
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(t1.sx, b1.sy - h * 0.1, w, h * 0.1);
      ctx.strokeStyle = '#090D16';
      ctx.lineWidth = Math.max(1.2, b1.scale * 0.05);
      ctx.strokeRect(t1.sx, t1.sy, w, h);
    } else if (ob.kind === 'wraith_saw') {
      const midX = (b1.sx + b2.sx) * 0.5;
      const r = Math.max(6, 0.78 * b1.scale);
      const midY = b1.sy - r * 0.85;
      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(ob.animPhase);
      ctx.fillStyle = '#64748B';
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
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    void palette;
  }

  private drawCoinOrKey(ctx: CanvasRenderingContext2D, em: RunnerEmber, timeSec: number): void {
    const bobY = em.y + Math.sin(em.animPhase + timeSec * 1.4) * 0.16;
    const p = this.projectInto(em.x, bobY, em.z, this.projA);
    if (!p.visible) return;
    const s = p.scale;
    const r = Math.max(3.5, (em.isKey ? 0.48 : em.isRelic ? 0.44 : 0.34) * s);

    if (em.isKey) {
      // Glowing Cyan Subway Key!
      ctx.fillStyle = 'rgba(34, 211, 238, 0.32)';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22D3EE';
      ctx.fillStyle = '#67E8F9';
      ctx.lineWidth = Math.max(2, r * 0.28);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - r * 0.45, r * 0.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(p.sx - r * 0.14, p.sy - r * 0.05, r * 0.28, r * 1.05);
      ctx.fillRect(p.sx + r * 0.12, p.sy + r * 0.55, r * 0.38, r * 0.22);
      ctx.fillRect(p.sx + r * 0.12, p.sy + r * 0.2, r * 0.28, r * 0.2);
      return;
    }

    if (em.isRelic) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r * 1.7, 0, Math.PI * 2);
      ctx.fill();
      const spinW = Math.max(0.35, Math.abs(Math.cos(em.animPhase * 1.2)));
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy - r * 1.15);
      ctx.lineTo(p.sx + r * 0.85 * spinW, p.sy);
      ctx.lineTo(p.sx, p.sy + r * 1.15);
      ctx.lineTo(p.sx - r * 0.85 * spinW, p.sy);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // Classic Spinning Golden Subway Coin
    const spinW = Math.max(0.28, Math.abs(Math.cos(em.animPhase * 1.3)));
    ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, r * spinW, r, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, r * 0.78 * spinW, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.ellipse(p.sx - r * 0.15 * spinW, p.sy - r * 0.22, r * 0.28 * spinW, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPowerup(ctx: CanvasRenderingContext2D, pu: RunnerPowerup, timeSec: number): void {
    const bobY = pu.y + Math.sin(pu.animPhase + timeSec * 1.8) * 0.24;
    const p = this.projectInto(laneToX(pu.lane), bobY, pu.z, this.projA);
    if (!p.visible) return;
    const r = Math.max(7, 0.65 * p.scale);
    const colorMap: Record<RunnerPowerup['kind'], string> = {
      magnet: '#EF4444',
      jetpack: '#F97316',
      sneakers: '#22C55E',
      multiplier: '#EC4899',
      hoverboard: '#22D3EE',
      shield: '#FBBF24',
      dash: '#38BDF8',
    };
    const color = colorMap[pu.kind] ?? '#FBBF24';

    ctx.strokeStyle = hexToRgba(color, 0.9);
    ctx.lineWidth = Math.max(1.8, r * 0.16);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * (1.22 + Math.sin(timeSec * 6) * 0.1), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    if (pu.kind === 'jetpack') {
      ctx.fillRect(p.sx - r * 0.42, p.sy - r * 0.45, r * 0.32, r * 0.72);
      ctx.fillRect(p.sx + r * 0.1, p.sy - r * 0.45, r * 0.32, r * 0.72);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(p.sx - r * 0.4, p.sy + r * 0.28);
      ctx.lineTo(p.sx - r * 0.26, p.sy + r * 0.65);
      ctx.lineTo(p.sx - r * 0.12, p.sy + r * 0.28);
      ctx.moveTo(p.sx + r * 0.12, p.sy + r * 0.28);
      ctx.lineTo(p.sx + r * 0.26, p.sy + r * 0.65);
      ctx.lineTo(p.sx + r * 0.4, p.sy + r * 0.28);
      ctx.fill();
    } else if (pu.kind === 'sneakers') {
      ctx.fillRect(p.sx - r * 0.45, p.sy + r * 0.08, r * 0.9, r * 0.32);
      ctx.fillRect(p.sx - r * 0.45, p.sy - r * 0.38, r * 0.45, r * 0.52);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(p.sx - r * 0.45, p.sy + r * 0.28, r * 0.9, r * 0.14);
    } else if (pu.kind === 'multiplier') {
      ctx.font = `900 ${Math.max(9, Math.round(r * 0.85))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2X', p.sx, p.sy + 1);
    } else if (pu.kind === 'hoverboard') {
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate(-0.35);
      ctx.fillRect(-r * 0.58, -r * 0.18, r * 1.16, r * 0.36);
      ctx.restore();
    } else if (pu.kind === 'magnet') {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, r * 0.26);
      ctx.beginPath();
      ctx.arc(p.sx, p.sy - r * 0.05, r * 0.36, 0, Math.PI, false);
      ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(p.sx - r * 0.49, p.sy - r * 0.44, r * 0.26, r * 0.36);
      ctx.fillRect(p.sx + r * 0.23, p.sy - r * 0.44, r * 0.26, r * 0.36);
    } else {
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy - r * 0.56);
      ctx.lineTo(p.sx + r * 0.45, p.sy - r * 0.22);
      ctx.lineTo(p.sx + r * 0.36, p.sy + r * 0.3);
      ctx.lineTo(p.sx, p.sy + r * 0.58);
      ctx.lineTo(p.sx - r * 0.36, p.sy + r * 0.3);
      ctx.lineTo(p.sx - r * 0.45, p.sy - r * 0.22);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: RunnerParticle): void {
    const p = this.projectInto(pt.x, pt.y, pt.z, this.projA);
    if (!p.visible) return;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    const radius = Math.max(1.5, pt.size * (p.scale / 52) * alpha);
    ctx.fillStyle = hexToRgba(pt.color, alpha * (pt.glow ? 0.92 : 0.72));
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
    const shadowFloorY = Math.max(0, p.groundY) + 0.02;
    const groundPt = this.projectInto(p.x, shadowFloorY, 0, this.projB);
    const bodyPt = this.projectInto(p.x, p.y, 0, this.projA);
    if (!bodyPt.visible) return;

    const s = bodyPt.scale;
    const sliding = p.slideTimer > 0;
    const onBoard = p.hoverboardTimer > 0;
    const flying = p.jetpackTimer > 0;
    const hasSneakers = p.sneakersTimer > 0;
    const stride = Math.sin(p.stridePhase);
    const bob = p.onGround && !sliding && !onBoard && !flying ? Math.abs(Math.cos(p.stridePhase)) * 0.14 * s : 0;

    // Contact shadow on track or train roof
    if (groundPt.visible) {
      const altAboveFloor = Math.max(0, p.y - shadowFloorY);
      const shScale = Math.max(0.28, 1 - altAboveFloor * 0.16);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.48 * shScale})`;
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

    if (p.magnetTimer > 0) {
      ctx.save();
      ctx.strokeStyle = hexToRgba('#EF4444', 0.55 + Math.sin(timeSec * 10) * 0.2);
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

    const hScale = sliding ? 0.54 : 1.0;

    // Hoverboard deck under hero's feet!
    if (onBoard) {
      const board = HOVERBOARD_BY_ID[p.boardId] ?? HOVERBOARD_BY_ID.classic;
      ctx.save();
      ctx.fillStyle = hexToRgba(board.glowColor, 0.35);
      ctx.beginPath();
      ctx.ellipse(0, -0.05 * s, 0.78 * s, 0.28 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = board.deckColor;
      ctx.strokeStyle = board.trimColor;
      ctx.lineWidth = Math.max(1.6, 0.08 * s);
      ctx.beginPath();
      ctx.ellipse(0, -0.1 * s, 0.65 * s, 0.22 * s, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Jetpack Twin Rockets strapped to back!
    if (flying) {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-0.46 * s, -1.35 * s, 0.22 * s, 0.75 * s);
      ctx.fillRect(0.24 * s, -1.35 * s, 0.22 * s, 0.75 * s);
      ctx.fillStyle = '#F97316';
      ctx.fillRect(-0.46 * s, -1.35 * s, 0.22 * s, 0.22 * s);
      ctx.fillRect(0.24 * s, -1.35 * s, 0.22 * s, 0.22 * s);
      // Roaring exhaust flames
      const flameLen = (0.45 + Math.sin(timeSec * 40) * 0.14) * s;
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(-0.44 * s, -0.6 * s);
      ctx.lineTo(-0.35 * s, -0.6 * s + flameLen);
      ctx.lineTo(-0.26 * s, -0.6 * s);
      ctx.moveTo(0.26 * s, -0.6 * s);
      ctx.lineTo(0.35 * s, -0.6 * s + flameLen);
      ctx.lineTo(0.44 * s, -0.6 * s);
      ctx.fill();
    }

    // Legs & Sneakers (or Super Sneakers!)
    if (!sliding) {
      const legL = onBoard || flying ? 0 : stride * 0.24 * s;
      const legR = onBoard || flying ? 0 : -stride * 0.24 * s;
      ctx.fillStyle = skin.cloakShade;
      ctx.fillRect(-0.3 * s, -0.64 * s + legL, 0.22 * s, 0.56 * s);
      ctx.fillRect(0.08 * s, -0.64 * s + legR, 0.22 * s, 0.56 * s);

      const shoeScale = hasSneakers ? 1.45 : 1.0;
      ctx.fillStyle = hasSneakers ? '#22C55E' : '#F8FAFC';
      ctx.fillRect(-0.33 * s, -0.18 * s + legL, 0.28 * s * shoeScale, 0.18 * s * shoeScale);
      ctx.fillRect(0.05 * s, -0.18 * s + legR, 0.28 * s * shoeScale, 0.18 * s * shoeScale);
    }

    // Hoodie / Street Jacket Torso
    ctx.fillStyle = skin.cloakColor;
    ctx.strokeStyle = '#070910';
    ctx.lineWidth = Math.max(1.4, 0.06 * s);
    ctx.beginPath();
    ctx.moveTo(-0.4 * s, -1.45 * hScale * s);
    ctx.lineTo(0.4 * s, -1.45 * hScale * s);
    ctx.lineTo(0.48 * s, -0.52 * hScale * s);
    ctx.lineTo(-0.48 * s, -0.52 * hScale * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pumping Arms
    if (!sliding) {
      const armSwing = stride * 0.26 * s;
      ctx.fillStyle = skin.tunicColor;
      ctx.fillRect(-0.56 * s, -1.36 * s - armSwing, 0.18 * s, 0.55 * s);
      ctx.fillRect(0.38 * s, -1.36 * s + armSwing, 0.18 * s, 0.55 * s);
    }

    // Flowing Scarf / Backpack Accent
    const wave = Math.sin(p.stridePhase * 1.4 + timeSec * 5) * 0.2 * s;
    ctx.fillStyle = skin.scarfColor;
    ctx.beginPath();
    ctx.moveTo(-0.24 * s, -1.42 * hScale * s);
    ctx.lineTo(0.24 * s, -1.42 * hScale * s);
    ctx.quadraticCurveTo(0.3 * s + wave, -0.95 * hScale * s, 0.14 * s + wave * 1.4, -0.62 * hScale * s);
    ctx.lineTo(-0.18 * s + wave * 1.2, -0.64 * hScale * s);
    ctx.closePath();
    ctx.fill();

    // Head + Subway Surfer Cap / Crest
    const headY = -1.68 * hScale * s;
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, headY, 0.32 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stylized Cap / Hood matching skin
    ctx.fillStyle = skin.scarfColor;
    ctx.beginPath();
    ctx.arc(0, headY - 0.06 * s, 0.34 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-0.34 * s, headY - 0.1 * s, 0.68 * s, 0.12 * s);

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

  private drawInspectorAndDog(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    guardZ: number,
    timeSec: number,
  ): void {
    const p = this.projectInto(state.player.x * 0.94, 0, guardZ, this.projA);
    if (!p.visible) return;
    const s = p.scale;
    const alpha = Math.min(0.96, 0.42 + state.player.shadowProximity * 0.54);
    const runSwing = Math.sin(timeSec * 18) * 0.2 * s;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. Railway Inspector Guard (Blue uniform + peaked cap + baton)
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(p.sx - 0.45 * s, p.sy - 1.65 * s, 0.9 * s, 1.1 * s);
    // Legs
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(p.sx - 0.34 * s, p.sy - 0.6 * s + runSwing, 0.24 * s, 0.6 * s);
    ctx.fillRect(p.sx + 0.1 * s, p.sy - 0.6 * s - runSwing, 0.24 * s, 0.6 * s);
    // Head + Guard Cap
    ctx.fillStyle = '#FED7AA';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - 1.9 * s, 0.32 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E40AF';
    ctx.fillRect(p.sx - 0.38 * s, p.sy - 2.24 * s, 0.76 * s, 0.28 * s);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(p.sx - 0.08 * s, p.sy - 2.18 * s, 0.16 * s, 0.12 * s);
    // Flashlight / Whistle wave
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(p.sx + 0.58 * s, p.sy - 1.25 * s - runSwing, 0.15 * s, 0, Math.PI * 2);
    ctx.fill();

    // 2. Guard Dog bounding beside Inspector!
    const dogX = p.sx + 0.88 * s;
    const dogHop = Math.abs(Math.cos(timeSec * 16)) * 0.16 * s;
    const dogY = p.sy - dogHop;
    ctx.fillStyle = '#B45309';
    ctx.fillRect(dogX - 0.32 * s, dogY - 0.62 * s, 0.64 * s, 0.38 * s);
    ctx.beginPath();
    ctx.arc(dogX + 0.24 * s, dogY - 0.74 * s, 0.22 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350F';
    ctx.fillRect(dogX - 0.28 * s, dogY - 0.28 * s, 0.14 * s, 0.28 * s);
    ctx.fillRect(dogX + 0.14 * s, dogY - 0.28 * s, 0.14 * s, 0.28 * s);

    ctx.restore();
  }

  private drawAtmosphericOverlays(
    ctx: CanvasRenderingContext2D,
    state: RunnerState,
    palette: ZonePalette,
    width: number,
    height: number,
    timeSec: number,
  ): void {
    // Zone Transition Banner
    if (state.phase === 'playing' && state.realmBannerTimer > 0) {
      const alpha = Math.min(1, state.realmBannerTimer * 1.4);
      const zoneName = SUBWAY_ZONE_NAMES[state.realmBannerWorldId]?.en ?? 'Metro Central';
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      const bw = Math.min(280, width * 0.72);
      const bx = (width - bw) * 0.5;
      const by = height * 0.16;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 42, 12);
      ctx.fill();
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(zoneName.toUpperCase(), width * 0.5, by + 21);
      ctx.restore();
    }

    // Radial speed lines during Jetpack / Dash / High speed
    if (state.phase === 'playing' && state.speedLinesIntensity > 0.1 && !state.reducedEffects) {
      const alpha = state.speedLinesIntensity * 0.26;
      ctx.strokeStyle = hexToRgba(
        state.player.jetpackTimer > 0 ? '#FDE047' : palette.accent,
        alpha,
      );
      ctx.lineWidth = 1.6;
      const lines = 10;
      for (let i = 0; i < lines; i++) {
        const ang = (i / lines) * Math.PI * 2 + ((timeSec * 0.6) % (Math.PI * 2));
        const r1 = Math.min(width, height) * (0.42 + ((i * 13) % 10) * 0.015);
        const r2 = Math.max(width, height) * 0.76;
        ctx.beginPath();
        ctx.moveTo(this.cam.cx + Math.cos(ang) * r1, this.cam.horizonY + Math.sin(ang) * r1);
        ctx.lineTo(this.cam.cx + Math.cos(ang) * r2, this.cam.horizonY + Math.sin(ang) * r2);
        ctx.stroke();
      }
    }

    // Danger pulse when Guard is right on your heels!
    if (state.phase === 'playing' && state.player.shadowProximity > 0.58) {
      const dangerAlpha =
        (state.player.shadowProximity - 0.58) * 0.85 * (0.78 + Math.sin(timeSec * 12) * 0.22);
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.55,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.55,
        Math.max(width, height) * 0.74,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(239, 68, 68, ${Math.min(0.42, dangerAlpha)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }
  }
}
