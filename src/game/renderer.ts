import { SKIN_BY_ID, WORLD_BY_ID } from './constants';
import { EMOTE_LIST, type MultiplayerRoomState, type SharedBossState } from './onlineTypes';
import { WEAPON_BY_ID } from './v3data';
import {
  drawV7NoiseAndOverlays,
  drawV7ShadowZones,
  drawV7WorldObjects,
} from './v7renderer';
import {
  drawCinematicOverlay,
  drawLivingWorldBackdrop,
  drawLivingWorldLightingAndWeather,
  drawLivingWorldMidground,
} from './livingWorldRenderer';
import { drawPrecisionTrapsAndFloors } from './precisionTrapsRenderer';
import { drawSpecialChallengesWorld } from './specialChallengesRenderer';
import {
  computeDamageFlashAlpha,
  computeShakeOffset,
  resolveAccessibilityEffects,
} from './gameFeel';
import type { SimulationState, SkinId, WorldTheme } from './types';

interface BgCacheEntry {
  img: HTMLImageElement;
  loaded: boolean;
}

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

export class GameRenderer {
  private bgCache = new Map<string, BgCacheEntry>();
  private bakedBgCanvas: HTMLCanvasElement | null = null;
  private bakedBgKey = '';
  private motes: AmbientMote[];
  private remotePosLerp = new Map<string, { x: number; y: number }>();

  constructor() {
    this.motes = Array.from({ length: 32 }, (_, i) => ({
      x: (i * 197) % 1600,
      y: (i * 113) % 820,
      r: 1.6 + (i % 3) * 1.0,
      speed: 12 + (i % 5) * 5,
      phase: i * 0.9,
    }));

    // Lazy-load world background images on demand inside ensureBakedBackground
    // so low/mid-range Android devices only decode the active world texture.
  }

  private ensureWorldBgLoaded(world: WorldTheme): BgCacheEntry | null {
    if (typeof Image === 'undefined') return null;
    const existing = this.bgCache.get(world.id);
    if (existing) return existing;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const entry: BgCacheEntry = { img, loaded: false };
    img.onload = () => {
      entry.loaded = true;
      this.bakedBgKey = '';
    };
    img.src = world.bgImage;
    this.bgCache.set(world.id, entry);
    return entry;
  }

  private ensureBakedBackground(world: WorldTheme, width: number, height: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const cached = this.ensureWorldBgLoaded(world);
    const loadedFlag = cached?.loaded ? '1' : '0';
    const key = `${world.id}|${width}|${height}|${loadedFlag}`;
    if (this.bakedBgCanvas && this.bakedBgKey === key) {
      return this.bakedBgCanvas;
    }

    const bakedW = Math.max(width + 240, Math.round(height * 1.9));
    const bakedH = Math.max(240, height);
    const canvas = this.bakedBgCanvas ?? document.createElement('canvas');
    canvas.width = bakedW;
    canvas.height = bakedH;
    const bctx = canvas.getContext('2d');
    if (!bctx) return null;

    const grad = bctx.createLinearGradient(0, 0, 0, bakedH);
    grad.addColorStop(0, world.skyTop);
    grad.addColorStop(1, world.skyBottom);
    bctx.fillStyle = grad;
    bctx.fillRect(0, 0, bakedW, bakedH);

    if (cached && cached.loaded && cached.img.naturalWidth > 0) {
      const img = cached.img;
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const drawH = bakedH;
      const drawW = Math.max(bakedW, Math.round(drawH * imgAspect));
      bctx.save();
      bctx.globalAlpha = 0.74;
      bctx.drawImage(img, 0, 0, drawW, drawH);
      bctx.restore();
    }

    bctx.fillStyle = world.fogColor;
    bctx.fillRect(0, 0, bakedW, bakedH);

    this.bakedBgCanvas = canvas;
    this.bakedBgKey = key;
    return canvas;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    width: number,
    height: number,
    skinId: SkinId,
    multiplayer?: { room: MultiplayerRoomState; localUid: string } | null,
  ): void {
    const world = WORLD_BY_ID[sim.level.worldId];
    const skin = SKIN_BY_ID[skinId];
    const t = sim.elapsedTime;

    ctx.save();

    // 1. Pre-baked Painterly World Background
    this.drawBackground(ctx, sim, world, sim.cameraX, width, height, t);

    // 2. Camera transform + zero-drift trauma screen shake (uses unscaled shakeClock)
    const fxProfile = resolveAccessibilityEffects({
      reducedShake: Boolean(sim.reducedShake),
      reducedEffects: Boolean(sim.reducedEffects),
      graphicsQuality: sim.graphicsQuality,
      particleDensity: sim.particleDensity,
    });
    const shake = computeShakeOffset(sim.trauma, sim.shakeClock ?? t, fxProfile.shakeScale, 11);

    const scale = Math.max(0.72, Math.min(1.22, height / 720));
    const viewW = width / scale;
    const viewH = height / scale;

    ctx.scale(scale, scale);

    const camX =
      Math.max(0, Math.min(Math.max(0, sim.level.width - viewW), sim.cameraX)) + shake.x;
    const camY =
      Math.max(-40, Math.min(Math.max(0, sim.level.height - viewH), sim.cameraY)) + shake.y;

    ctx.translate(-camX, -camY);

    // 2.5. Living World Backdrop (Clouds, Waterfalls, Wind-Swaying Trees, Flying Birds/Bats/Wisps)
    drawLivingWorldBackdrop(ctx, sim, camX, viewW, t);

    // 3. Diegetic Signpost & minimal world-space mechanic cues on early levels (1-4)
    if (sim.gameMode !== 'survival' && sim.gameMode !== 'endless_survival') {
      if (sim.level.number <= 2) {
        this.drawSignpost(ctx, sim.level.spawnX + 128, 624);
      }
      if (sim.level.number <= 4) {
        this.drawEarlyWorldCues(ctx, sim, camX, viewW, t);
      }
    }

    // 4. Exit Gate & Checkpoints
    if (sim.gameMode !== 'survival' && sim.gameMode !== 'endless_survival') {
      this.drawExitGate(ctx, sim, world, t);
      this.drawCheckpoints(ctx, sim, t);
    }

    // 5. Platforms (including Gate Barriers, Fragile Bridges, Elevators), Living World Midground (Grass, Foliage, Torches, Moving Bridges, Ripples), Shadow Zones, Hidden Walls, Jump Pads, Switches, v7 World Objects & Breakables
    this.drawPlatforms(ctx, sim, world, camX, viewW, t);
    drawLivingWorldMidground(ctx, sim, camX, viewW, t);
    drawV7ShadowZones(ctx, sim, camX, viewW, t);
    this.drawHiddenWalls(ctx, sim, world, t);
    this.drawJumpPads(ctx, sim, t);
    this.drawSwitches(ctx, sim, t);
    drawV7WorldObjects(ctx, sim, camX, viewW, t);
    this.drawBreakables(ctx, sim, camX, viewW, t);

    // 6. Traps (Spikes, Timed Spikes, Pendulums, Spinning Sawblades) + v9 Precision Traps + v10 Special Challenges & Trap Bosses
    this.drawTraps(ctx, sim, camX, viewW, t);
    drawPrecisionTrapsAndFloors(ctx, sim, camX, viewW, t);
    drawSpecialChallengesWorld(ctx, sim, camX, viewW, t);

    // 7. Collectibles (Coins, Shadow Gems, Keys, Hidden Memory Orb)
    this.drawCollectibles(ctx, sim, t);

    // 8. Ghost Replay Runner, Blight Puddles & Shadow Copy
    this.drawGhostRunner(ctx, sim, t);
    this.drawPuddles(ctx, sim, t);
    this.drawShadowSystem(ctx, sim, t);

    // 9. Enemies, Boss & All Projectiles (Enemy + Player Charged Energy Waves)
    this.drawEnemies(ctx, sim, camX, viewW, t);
    this.drawBoss(ctx, sim, t);
    this.drawProjectiles(ctx, sim, t);
    this.drawPlayerProjectiles(ctx, sim, t);

    // 10. Dash Ghosts, Remote Multiplayer Players, Shared Raid Boss, Local Hero & Sword Slash Arcs
    this.drawDashGhosts(ctx, sim);
    if (multiplayer) {
      if (multiplayer.room.boss) {
        this.drawSharedRaidBoss(ctx, multiplayer.room.boss, t);
      }
      this.drawRemotePlayers(ctx, multiplayer.room, multiplayer.localUid, t);
    }
    this.drawPlayer(ctx, sim, skin, t);
    this.drawPlayerAttackArc(ctx, sim);
    drawV7NoiseAndOverlays(ctx, sim, camX, viewW, t);

    // 11. Animated Water Surface & Combat/Impact Effects
    this.drawWaterSurface(ctx, sim, world, camX, viewW, t);
    this.drawShockwaves(ctx, sim);
    this.drawParticles(ctx, sim);
    this.drawFloatingTexts(ctx, sim);

    ctx.restore();

    // 12. Screen-space Dynamic Lighting, Night Fireflies, Leaves, Dynamic Weather & Cinema Letterbox
    if (sim.livingWorld) {
      drawLivingWorldLightingAndWeather(ctx, sim, width, height, camX, camY, scale, t);
    } else {
      this.drawWeatherOverlay(ctx, sim, width, height, t);
    }

    if (sim.player.transformed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.45)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, width - 10, height - 10);
      ctx.restore();
    } else if (sim.player.timeSlowTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, width - 10, height - 10);
      ctx.fillStyle = 'rgba(13, 38, 56, 0.14)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Brief red impact flash (softened cleanly under Reduced Motion, zero blur filters)
    const dmgAlpha = computeDamageFlashAlpha(
      sim.damageFlashTimer ?? 0,
      sim.reducedEffects ? 0.2 : 0.28,
      fxProfile.maxFlashAlpha,
    );
    if (dmgAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${(dmgAlpha * 0.48).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = `rgba(251, 113, 133, ${Math.min(0.68, dmgAlpha * 1.9).toFixed(3)})`;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, width - 14, height - 14);
      ctx.restore();
    }

    // Smooth cinematic death fade leading into Game Over screen
    const deathFade = sim.deathFadeProgress ?? 0;
    if (deathFade > 0.01 && sim.pendingEndPhase === 'gameover') {
      ctx.save();
      ctx.fillStyle = `rgba(9, 9, 15, ${(Math.min(1, deathFade) * 0.56).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    drawCinematicOverlay(ctx, sim, width, height);
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    world: WorldTheme,
    cameraX: number,
    width: number,
    height: number,
    t: number,
  ): void {
    const baked = this.ensureBakedBackground(world, width, height);
    if (baked) {
      const span = Math.max(1, baked.width - width);
      const sx = Math.floor((cameraX * 0.14) % span);
      ctx.drawImage(baked, sx, 0, width, height, 0, 0, width, height);
    } else {
      ctx.fillStyle = world.skyTop;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.save();
    // Volumetric Light Shafts (medium & high quality)
    if (sim.graphicsQuality !== 'low') {
      ctx.fillStyle = world.lightShaftColor;
      const shaftCount = sim.graphicsQuality === 'high' ? 4 : 2;
      for (let i = 0; i < shaftCount; i++) {
        const baseX = ((i * 390 - cameraX * 0.18) % (width + 420) + (width + 420)) % (width + 420) - 180;
        const sway = Math.sin(t * 0.6 + i * 1.7) * 16;
        ctx.beginPath();
        ctx.moveTo(baseX + sway, 0);
        ctx.lineTo(baseX + 86 + sway, 0);
        ctx.lineTo(baseX - 95 + sway, height);
        ctx.lineTo(baseX - 185 + sway, height);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Parallax ground fog wisps
    if (sim.graphicsQuality !== 'low') {
      ctx.fillStyle = world.fogColor;
      for (let i = 0; i < 3; i++) {
        const fx =
          ((i * 520 - cameraX * 0.24 - t * (16 + i * 7)) % (width + 520) + (width + 520)) %
            (width + 520) -
          260;
        const fy = height * (0.72 + i * 0.08) + Math.sin(t * 0.8 + i) * 10;
        ctx.globalAlpha = sim.weather === 'fog' ? 0.36 : 0.22;
        ctx.beginPath();
        ctx.ellipse(fx + 180, fy, 230, 38, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Floating ambient motes (scaled by graphicsQuality)
    const moteLimit =
      sim.graphicsQuality === 'low' ? 10 : sim.graphicsQuality === 'medium' ? 20 : this.motes.length;
    ctx.fillStyle = world.particleColor;
    for (let i = 0; i < moteLimit; i++) {
      const m = this.motes[i];
      const mx = ((m.x - cameraX * 0.32 + t * m.speed * 0.35) % (width + 60) + width + 60) % (width + 60) - 30;
      const my = (m.y + Math.sin(t * 1.3 + m.phase) * 24) % height;
      ctx.globalAlpha = Math.max(0.1, 0.25 + 0.3 * Math.sin(t * 2.1 + m.phase));
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWeatherOverlay(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    width: number,
    height: number,
    t: number,
  ): void {
    if (sim.graphicsQuality === 'low' && sim.lightningFlash <= 0) return;
    ctx.save();

    if (sim.weather === 'rain' || sim.weather === 'thunderstorm') {
      const count = sim.graphicsQuality === 'high' ? 42 : 22;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const rx = ((i * 173 - t * 240) % (width + 120) + (width + 120)) % (width + 120) - 60;
        const ry = ((i * 97 + t * 560) % (height + 80) + (height + 80)) % (height + 80) - 40;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 9, ry + 22);
      }
      ctx.stroke();
    } else if (sim.weather === 'ash') {
      const count = sim.graphicsQuality === 'high' ? 28 : 14;
      ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      for (let i = 0; i < count; i++) {
        const ax = ((i * 191 + Math.sin(t * 1.5 + i) * 35 - t * 32) % width + width) % width;
        const ay = ((i * 83 + t * 44) % height + height) % height;
        ctx.beginPath();
        ctx.arc(ax, ay, 1.8 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sim.weather === 'fog') {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.08)';
      ctx.fillRect(0, height * 0.58, width, height * 0.42);
    }

    if (sim.lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(224, 242, 254, ${(sim.lightningFlash * 0.34).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawSignpost(ctx: CanvasRenderingContext2D, x: number, groundY: number): void {
    ctx.save();
    ctx.fillStyle = '#4A3628';
    ctx.strokeStyle = '#080D12';
    ctx.lineWidth = 2.2;
    ctx.fillRect(x - 4, groundY - 46, 8, 46);
    ctx.strokeRect(x - 4, groundY - 46, 8, 46);

    ctx.fillStyle = '#6B4E37';
    ctx.beginPath();
    ctx.moveTo(x - 16, groundY - 42);
    ctx.lineTo(x + 14, groundY - 42);
    ctx.lineTo(x + 24, groundY - 33);
    ctx.lineTo(x + 14, groundY - 24);
    ctx.lineTo(x - 16, groundY - 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#F4B942';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, groundY - 37);
    ctx.lineTo(x + 6, groundY - 33);
    ctx.lineTo(x - 4, groundY - 29);
    ctx.stroke();
    ctx.restore();
  }

  private drawEarlyWorldCues(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    camX: number,
    viewW: number,
    t: number,
  ): void {
    const px = sim.player.x + sim.player.w * 0.5;
    const py = sim.player.y + sim.player.h * 0.5;
    const bob = Math.sin(t * 4.5) * 4;
    const drawGlyph = (x: number, y: number, glyph: string, color: string) => {
      if (x < camX - 80 || x > camX + viewW + 80) return;
      const dist = Math.hypot(px - x, py - y);
      if (dist > 280) return;
      const alpha = Math.max(0, Math.min(0.85, (280 - dist) / 140));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(6, 7, 12, 0.88)';
      ctx.strokeText(glyph, x, y + bob);
      ctx.fillStyle = color;
      ctx.fillText(glyph, x, y + bob);
      ctx.restore();
    };

    // Level 1: Jump cue near first elevated platform gap & Key beacon
    if (sim.level.number === 1) {
      drawGlyph(sim.level.spawnX + 195, sim.level.spawnY - 18, '↑', '#F8FAFC');
      const firstKey = sim.level.keys.find((k) => !sim.keysCollected.has(k.id));
      if (firstKey) {
        drawGlyph(firstKey.x, firstKey.y - 34, '↓', '#FDE68A');
      }
    }

    // Levels 1-3: Attack cue above the first living enemy when approached
    if (sim.level.number <= 3) {
      const firstEnemy = sim.enemies.find((e) => !e.dead);
      if (firstEnemy) {
        drawGlyph(firstEnemy.x + 18, firstEnemy.y - 32, '⚔', '#FB7185');
      }
    }

    // Levels 1-4: Dash / Jump cue near first jump pad or breakable wall
    const firstPad = sim.jumpPads[0];
    if (firstPad) {
      drawGlyph(firstPad.x + firstPad.w * 0.5, firstPad.y - 36, '⇑', '#38BDF8');
    }
    const firstBreakable = sim.breakables.find((b) => !b.broken);
    if (firstBreakable) {
      drawGlyph(firstBreakable.x + firstBreakable.w * 0.5, firstBreakable.y - 22, '⚔', '#FBBF24');
    }
  }

  private drawPlatforms(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    world: WorldTheme,
    camX: number,
    viewW: number,
    t: number,
  ): void {
    for (const plat of sim.platforms) {
      if ((plat.kind === 'crumble' || plat.kind === 'fragile_bridge') && plat.crumbleState === 'fallen') continue;
      if (plat.kind === 'gate_barrier' && plat.gateOpen) continue;
      if (plat.x + plat.w < camX - 80 || plat.x > camX + viewW + 80) continue;

      let ox = 0;
      let oy = 0;
      if ((plat.kind === 'crumble' || plat.kind === 'fragile_bridge') && plat.crumbleState === 'shaking') {
        ox = Math.sin(t * 62) * 3.5;
        oy = Math.cos(t * 52) * 2.2;
      }

      const x = plat.x + ox;
      const y = plat.y + oy;
      const w = plat.w;
      const h = plat.h;

      ctx.save();

      if (plat.kind === 'gate_barrier') {
        ctx.fillStyle = '#1E1B4B';
        this.roundRect(ctx, x, y, w, h, 4);
        ctx.fill();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        // Glowing rune lock bars
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
        for (let ry = y + 14; ry < y + h - 10; ry += 22) {
          ctx.fillRect(x + 5, ry, w - 10, 6);
        }
        ctx.restore();
        continue;
      }

      if (plat.kind === 'fragile_bridge') {
        ctx.fillStyle = plat.crumbleState === 'shaking' ? '#7C2D12' : '#57361C';
        this.roundRect(ctx, x, y, w, h, 4);
        ctx.fill();
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Wooden plank seams & fracture cracks
        ctx.strokeStyle = plat.crumbleState === 'shaking' ? '#FDBA74' : '#29170B';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let px = x + 20; px < x + w - 10; px += 22) {
          ctx.moveTo(px, y + 2);
          ctx.lineTo(px + 2, y + h - 2);
        }
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (plat.kind === 'elevator') {
        ctx.fillStyle = '#1E293B';
        this.roundRect(ctx, x, y, w, h, 5);
        ctx.fill();
        ctx.fillStyle = '#7C3AED';
        ctx.fillRect(x + 4, y + 2, w - 8, 5);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        this.roundRect(ctx, x, y, w, h, 5);
        ctx.stroke();
        // Up/Down mechanical chevron indicator
        const ecx = x + w * 0.5;
        const ecy = y + h * 0.62;
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ecx - 6, ecy + 2);
        ctx.lineTo(ecx, ecy - 3);
        ctx.lineTo(ecx + 6, ecy + 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.fillStyle =
        plat.kind === 'crumble' ? '#3B2840' : plat.kind === 'moving' ? '#253549' : world.tileFill;
      this.roundRect(ctx, x, y, w, h, 6);
      ctx.fill();

      if (h > 36) {
        ctx.fillStyle = world.tileDark;
        ctx.fillRect(x + 2, y + 36, w - 4, h - 38);
      }

      ctx.strokeStyle = 'rgba(0,0,0,0.26)';
      ctx.lineWidth = 1.5;
      const maxSeamY = y + Math.min(h, 130);
      ctx.beginPath();
      for (let by = y + 24; by < maxSeamY; by += 28) {
        ctx.moveTo(x + 3, by);
        ctx.lineTo(x + w - 3, by);
      }
      ctx.stroke();

      const capH = Math.min(12, h * 0.45);
      ctx.fillStyle =
        plat.kind === 'crumble' ? '#9F1239' : plat.kind === 'moving' ? '#B45309' : world.tileTop;
      this.roundRect(ctx, x + 1, y + 1, w - 2, capH, 5);
      ctx.fill();

      ctx.fillStyle =
        plat.kind === 'crumble'
          ? '#FB7185'
          : plat.kind === 'moving'
            ? '#FDE68A'
            : world.tileTopHighlight;
      ctx.fillRect(x + 6, y + 2, Math.max(0, w - 12), 3);

      if (plat.kind === 'moving') {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(x + 12, y + h * 0.65, 3.2, 0, Math.PI * 2);
        ctx.arc(x + w - 12, y + h * 0.65, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (plat.kind === 'crumble') {
        ctx.strokeStyle = plat.crumbleState === 'shaking' ? '#FDA4AF' : '#1A0F20';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.3, y + 4);
        ctx.lineTo(x + w * 0.35, y + h * 0.55);
        ctx.lineTo(x + w * 0.28, y + h - 3);
        ctx.moveTo(x + w * 0.68, y + 4);
        ctx.lineTo(x + w * 0.62, y + h * 0.6);
        ctx.lineTo(x + w * 0.72, y + h - 3);
        ctx.stroke();
      }

      if (h >= 120 && w <= 72) {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        for (let ny = y + 24; ny < y + h - 20; ny += 28) {
          ctx.fillRect(x + 2, ny, 5, 10);
          ctx.fillRect(x + w - 7, ny + 8, 5, 10);
        }
      }

      ctx.strokeStyle = world.inkOutline;
      ctx.lineWidth = 2.6;
      this.roundRect(ctx, x, y, w, h, 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHiddenWalls(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    world: WorldTheme,
    t: number,
  ): void {
    for (const hw of sim.hiddenWalls) {
      ctx.save();
      ctx.globalAlpha = hw.alpha;
      ctx.fillStyle = world.tileFill;
      this.roundRect(ctx, hw.x, hw.y, hw.w, hw.h, 5);
      ctx.fill();

      const shimmer = 0.35 + 0.35 * Math.sin(t * 3.2);
      ctx.strokeStyle = hw.revealed
        ? 'rgba(253, 224, 71, 0.55)'
        : hw.treasureRoomId
          ? `rgba(232, 121, 249, ${(shimmer + 0.2).toFixed(2)})`
          : `rgba(253, 224, 71, ${shimmer.toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hw.x + hw.w * 0.35, hw.y + 8);
      ctx.lineTo(hw.x + hw.w * 0.58, hw.y + hw.h * 0.42);
      ctx.lineTo(hw.x + hw.w * 0.42, hw.y + hw.h * 0.74);
      ctx.lineTo(hw.x + hw.w * 0.62, hw.y + hw.h - 8);
      ctx.stroke();

      ctx.strokeStyle = world.inkOutline;
      ctx.lineWidth = 2.2;
      this.roundRect(ctx, hw.x, hw.y, hw.w, hw.h, 5);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawJumpPads(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const jp of sim.jumpPads) {
      const bounce = jp.bounceTimer > 0 ? Math.sin((jp.bounceTimer / 0.36) * Math.PI) * 9 : 0;
      const cx = jp.x + jp.w * 0.5;
      const baseY = jp.y + 14;
      ctx.save();

      ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 6 - bounce * 0.5, jp.w * 0.58, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#070B10';
      ctx.lineWidth = 2.2;
      this.roundRect(ctx, jp.x + 2, baseY - 7, jp.w - 4, 8, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = bounce > 0 ? '#6EE7B7' : '#10B981';
      this.roundRect(ctx, jp.x + 5, baseY - 14 - bounce, jp.w - 10, 8, 4);
      ctx.fill();
      ctx.stroke();

      const chevY = baseY - 22 - bounce - Math.abs(Math.sin(t * 5)) * 4;
      ctx.strokeStyle = '#A7F3D0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, chevY + 4);
      ctx.lineTo(cx, chevY - 2);
      ctx.lineTo(cx + 7, chevY + 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSwitches(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const sw of sim.switches) {
      const cx = sw.x + 14;
      const by = sw.y + 24;
      ctx.save();
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#070B10';
      ctx.lineWidth = 2.2;
      this.roundRect(ctx, sw.x, sw.y + 12, 28, 12, 3);
      ctx.fill();
      ctx.stroke();

      const orbColor = sw.activated ? '#34D399' : '#38BDF8';
      const pulse = Math.sin(t * 6) * 2;
      ctx.fillStyle = sw.activated ? 'rgba(52, 211, 153, 0.28)' : 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, by - 16, 16 + pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = orbColor;
      ctx.beginPath();
      ctx.moveTo(cx, by - 28);
      ctx.lineTo(cx + 8, by - 16);
      ctx.lineTo(cx, by - 6);
      ctx.lineTo(cx - 8, by - 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBreakables(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    camX: number,
    viewW: number,
    t: number,
  ): void {
    for (const br of sim.breakables) {
      if (br.broken) continue;
      if (br.x + br.w < camX - 80 || br.x > camX + viewW + 80) continue;
      ctx.save();
      const flash = br.hitFlashTimer > 0;
      if (br.kind === 'crate') {
        ctx.fillStyle = flash ? '#FFFFFF' : '#78350F';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.4;
        this.roundRect(ctx, br.x, br.y, br.w, br.h, 4);
        ctx.fill();
        ctx.stroke();
        // Diagonal timber cross-brace
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(br.x + 5, br.y + 5);
        ctx.lineTo(br.x + br.w - 5, br.y + br.h - 5);
        ctx.moveTo(br.x + br.w - 5, br.y + 5);
        ctx.lineTo(br.x + 5, br.y + br.h - 5);
        ctx.stroke();
      } else if (br.kind === 'breakable_wall') {
        ctx.fillStyle = flash ? '#FFFFFF' : '#334155';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.4;
        this.roundRect(ctx, br.x, br.y, br.w, br.h, 3);
        ctx.fill();
        ctx.stroke();
        // Cracked masonry seams with subtle amber fracture shimmer
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(br.x + br.w * 0.25, br.y + 8);
        ctx.lineTo(br.x + br.w * 0.72, br.y + br.h * 0.36);
        ctx.lineTo(br.x + br.w * 0.32, br.y + br.h * 0.64);
        ctx.lineTo(br.x + br.w * 0.75, br.y + br.h - 8);
        ctx.stroke();
      } else if (br.kind === 'explosive_barrel') {
        const cx = br.x + br.w * 0.5;
        ctx.fillStyle = flash ? '#FFFFFF' : '#991B1B';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.4;
        this.roundRect(ctx, br.x + 2, br.y + 3, br.w - 4, br.h - 3, 6);
        ctx.fill();
        ctx.stroke();
        // Iron barrel bands
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(br.x + 2, br.y + 9, br.w - 4, 4);
        ctx.fillRect(br.x + 2, br.y + br.h - 11, br.w - 4, 4);
        // Flame hazard emblem
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.moveTo(cx, br.y + 15);
        ctx.lineTo(cx + 6, br.y + 22);
        ctx.lineTo(cx, br.y + 28);
        ctx.lineTo(cx - 6, br.y + 22);
        ctx.closePath();
        ctx.fill();
        // Flickering fuse spark at top
        const sparkR = 2.5 + Math.sin(t * 16 + br.x) * 1.1;
        ctx.fillStyle = '#FB923C';
        ctx.beginPath();
        ctx.arc(cx, br.y + 1, sparkR, 0, Math.PI * 2);
        ctx.fill();
      } else if (br.kind === 'treasure_container') {
        const cx = br.x + br.w * 0.5;
        ctx.fillStyle = flash ? '#FFFFFF' : '#4C1D95';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.4;
        this.roundRect(ctx, br.x, br.y + 6, br.w, br.h - 6, 5);
        ctx.fill();
        ctx.stroke();
        // Gilded trim & arched lid
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(br.x + 2, br.y + 14, br.w - 4, 4);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2;
        this.roundRect(ctx, br.x + 2, br.y + 6, br.w - 4, br.h - 8, 4);
        ctx.stroke();
        // Glowing gem clasp
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(cx, br.y + 16, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (br.kind === 'crystal') {
        const cx = br.x + br.w * 0.5;
        const glow = 0.22 + Math.sin(t * 5 + br.x) * 0.08;
        ctx.fillStyle = `rgba(168, 85, 247, ${glow.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, br.y + br.h * 0.5, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = flash ? '#FFFFFF' : '#A855F7';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, br.y);
        ctx.lineTo(br.x + br.w - 2, br.y + br.h * 0.45);
        ctx.lineTo(br.x + br.w - 5, br.y + br.h);
        ctx.lineTo(br.x + 5, br.y + br.h);
        ctx.lineTo(br.x + 2, br.y + br.h * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E9D5FF';
        ctx.beginPath();
        ctx.moveTo(cx, br.y + 5);
        ctx.lineTo(cx + 6, br.y + br.h * 0.45);
        ctx.lineTo(cx, br.y + br.h * 0.68);
        ctx.closePath();
        ctx.fill();
      } else {
        // Ancient Urn (Heart loot)
        const cx = br.x + br.w * 0.5;
        ctx.fillStyle = flash ? '#FFFFFF' : '#991B1B';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(cx, br.y + br.h * 0.58, br.w * 0.46, br.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(cx - 8, br.y + 2, 16, 6);
        ctx.strokeRect(cx - 8, br.y + 2, 16, 6);
      }
      ctx.restore();
    }
  }

  private drawWaterSurface(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    world: WorldTheme,
    camX: number,
    viewW: number,
    t: number,
  ): void {
    const waterY = sim.level.height - 46;
    const startX = Math.max(0, Math.floor(camX / 48) * 48 - 48);
    const endX = Math.min(sim.level.width + 48, camX + viewW + 96);

    ctx.save();
    ctx.fillStyle = world.waterColor;
    ctx.beginPath();
    ctx.moveTo(startX, sim.level.height + 60);
    for (let x = startX; x <= endX; x += 32) {
      const wave = Math.sin(x * 0.025 + t * 2.8) * 4 + Math.cos(x * 0.05 - t * 1.9) * 2.2;
      ctx.lineTo(x, waterY + wave);
    }
    ctx.lineTo(endX, sim.level.height + 60);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = world.waterHighlight;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 32) {
      const wave = Math.sin(x * 0.025 + t * 2.8) * 4 + Math.cos(x * 0.05 - t * 1.9) * 2.2;
      if (x === startX) ctx.moveTo(x, waterY + wave);
      else ctx.lineTo(x, waterY + wave);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawDashGhosts(ctx: CanvasRenderingContext2D, sim: SimulationState): void {
    for (const g of sim.dashGhosts) {
      if (!g.active) continue;
      const alpha = (g.life / g.maxLife) * 0.48;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(g.x + 14, g.y + 42);
      ctx.scale(g.facing, 1);
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.lineTo(-9, -30);
      ctx.quadraticCurveTo(0, -44, 10, -28);
      ctx.lineTo(12, -8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawGhostRunner(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    if (!sim.ghostActive) return;
    const cx = sim.ghostX + 14;
    const bottomY = sim.ghostY + 42;
    ctx.save();
    ctx.globalAlpha = 0.42 + Math.sin(t * 8) * 0.06;
    ctx.translate(cx, bottomY);
    ctx.scale(sim.ghostFacing, 1);

    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, -6);
    ctx.lineTo(-9, -28);
    ctx.quadraticCurveTo(0, -44, 10, -28);
    ctx.lineTo(12, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.scale(sim.ghostFacing, 1);
    ctx.fillStyle = '#BAE6FD';
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BEST', 0, -49);
    ctx.restore();
  }

  private drawTraps(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    camX: number,
    viewW: number,
    t: number,
  ): void {
    const minX = camX - 180;
    const maxX = camX + viewW + 180;
    for (const trap of sim.traps) {
      if (trap.x + (trap.w || 0) < minX || trap.x > maxX) continue;
      if (trap.kind === 'spikes' || trap.kind === 'timed_spikes') {
        const count = Math.max(2, Math.floor(trap.w / 16));
        const sw = trap.w / count;
        const baseY = trap.y + trap.h;

        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#070B10';
        ctx.lineWidth = 2;
        ctx.fillRect(trap.x, baseY - 5, trap.w, 6);
        ctx.strokeRect(trap.x, baseY - 5, trap.w, 6);

        if (trap.state === 'idle') continue;

        const isTelegraph = trap.state === 'telegraph';
        const spikeH = isTelegraph ? trap.h * 0.36 : trap.h;
        const jitterX = isTelegraph ? Math.sin(t * 60) * 1.5 : 0;

        ctx.save();
        if (isTelegraph) {
          // Crisp low-cost amber telegraph bar so rising spikes read unmistakably on mobile
          ctx.fillStyle = `rgba(251, 191, 36, ${0.28 + Math.abs(Math.sin(t * 14)) * 0.36})`;
          ctx.fillRect(trap.x - 2, baseY - 8, trap.w + 4, 8);
        }
        for (let i = 0; i < count; i++) {
          const sx = trap.x + i * sw + jitterX;
          ctx.beginPath();
          ctx.moveTo(sx + 1, baseY - 3);
          ctx.lineTo(sx + sw * 0.5, baseY - spikeH);
          ctx.lineTo(sx + sw - 1, baseY - 3);
          ctx.closePath();

          ctx.fillStyle = isTelegraph ? '#F59E0B' : '#CBD5E1';
          ctx.fill();
          ctx.strokeStyle = '#090D12';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = isTelegraph ? '#FEF08A' : '#E11D48';
          ctx.beginPath();
          ctx.moveTo(sx + sw * 0.5, baseY - spikeH);
          ctx.lineTo(sx + sw * 0.35, baseY - spikeH + 6);
          ctx.lineTo(sx + sw * 0.65, baseY - spikeH + 6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (trap.kind === 'pendulum') {
        ctx.save();
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(trap.x, trap.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(trap.x, trap.y);
        ctx.lineTo(trap.bobX, trap.bobY);
        ctx.stroke();

        ctx.translate(trap.bobX, trap.bobY);
        ctx.rotate(-trap.angle);
        ctx.fillStyle = '#94A3B8';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0.2, Math.PI - 0.2);
        ctx.quadraticCurveTo(0, 4, -21, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0.25, Math.PI - 0.25);
        ctx.stroke();

        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      } else if (trap.kind === 'sawblade') {
        const cx = trap.x + trap.w * 0.5;
        const cy = trap.y + trap.h * 0.5;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(trap.angle);
        ctx.fillStyle = '#CBD5E1';
        ctx.strokeStyle = '#090D12';
        ctx.lineWidth = 2.2;
        const teeth = 8;
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
          const ang = (i * Math.PI) / teeth;
          const r = i % 2 === 0 ? 19 : 12;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawCheckpoints(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const cp of sim.level.checkpoints) {
      const lit = sim.checkpointsActivated.has(cp.id);
      ctx.save();
      const bx = cp.x;
      const by = cp.y;

      if (lit) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.beginPath();
        ctx.arc(bx, by - 48, 44, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#090D12';
      ctx.lineWidth = 2.4;
      this.roundRect(ctx, bx - 8, by - 40, 16, 40, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(bx - 16, by - 44);
      ctx.lineTo(bx + 16, by - 44);
      ctx.lineTo(bx + 10, by - 34);
      ctx.lineTo(bx - 10, by - 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (lit) {
        const flicker = Math.sin(t * 14) * 3;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(bx - 10, by - 44);
        ctx.quadraticCurveTo(bx - 8, by - 64 + flicker, bx, by - 70 - flicker * 0.6);
        ctx.quadraticCurveTo(bx + 9, by - 62 - flicker, bx + 10, by - 44);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.moveTo(bx - 5, by - 44);
        ctx.quadraticCurveTo(bx, by - 60, bx + 5, by - 44);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawExitGate(ctx: CanvasRenderingContext2D, sim: SimulationState, world: WorldTheme, t: number): void {
    const g = sim.level.exitGate;
    if (!g || g.w < 12 || g.h < 12) return;
    const unlocked = sim.gateUnlocked;
    const cx = g.x + g.w * 0.5;
    const cy = g.y + g.h * 0.5;

    ctx.save();
    if (unlocked) {
      const pulse = 68 + Math.sin(t * 4) * 8;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#2B3544';
    ctx.strokeStyle = world.inkOutline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g.x - 8, g.y + g.h);
    ctx.lineTo(g.x - 8, g.y + 34);
    ctx.arc(cx, g.y + 34, Math.max(4, g.w * 0.5 + 8), Math.PI, 0, false);
    ctx.lineTo(g.x + g.w + 8, g.y + g.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(g.x + 4, g.y + g.h);
    ctx.lineTo(g.x + 4, g.y + 34);
    ctx.arc(cx, g.y + 34, Math.max(2, g.w * 0.5 - 4), Math.PI, 0, false);
    ctx.lineTo(g.x + g.w - 4, g.y + g.h);
    ctx.closePath();

    if (unlocked) {
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 16 + Math.sin(t * 5) * 2, t * 2, t * 2 + Math.PI * 1.35);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0F151D';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      for (let bx = g.x + 16; bx < g.x + g.w - 10; bx += 14) {
        ctx.beginPath();
        ctx.moveTo(bx, g.y + 12);
        ctx.lineTo(bx, g.y + g.h);
        ctx.stroke();
      }
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCollectibles(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const coin of sim.level.coins) {
      if (sim.coinsCollected.has(coin.id)) continue;
      const bob = Math.sin(t * 4.5 + coin.x * 0.05) * 4;
      const spin = Math.max(0.32, Math.abs(Math.cos(t * 3.8 + coin.x * 0.03)));
      ctx.save();
      ctx.translate(coin.x, coin.y + bob);
      if (sim.graphicsQuality !== 'low') {
        ctx.fillStyle = coin.secret ? 'rgba(253, 224, 71, 0.30)' : 'rgba(251, 191, 36, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, coin.secret ? 17 : 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.scale(spin, 1);
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = '#090D12';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(-2, -2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Pooled ember/gem collection disappear & flash pop animations
    if (sim.collectPopups) {
      for (let i = 0; i < sim.collectPopups.length; i++) {
        const cp = sim.collectPopups[i];
        if (!cp.active) continue;
        const norm = Math.max(0, cp.life / cp.maxLife);
        const expand = 1 - norm;
        ctx.save();
        ctx.translate(cp.x, cp.y - expand * 8);
        ctx.globalAlpha = norm;
        if (sim.graphicsQuality !== 'low' && !sim.reducedEffects) {
          ctx.strokeStyle = cp.color;
          ctx.lineWidth = 2.2 * norm;
          ctx.beginPath();
          ctx.arc(0, 0, (cp.isGem ? 14 : 11) + expand * (cp.isGem ? 24 : 18), 0, Math.PI * 2);
          ctx.stroke();
        }
        const coreR = (cp.isGem ? 11 : 8.5) * (0.2 + norm * 0.9);
        ctx.fillStyle = sim.reducedEffects ? cp.color : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, coreR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    for (const gem of sim.level.gems ?? []) {
      if (sim.gemsCollected.has(gem.id)) continue;
      const bob = Math.sin(t * 4.2 + gem.x * 0.04) * 5;
      ctx.save();
      ctx.translate(gem.x, gem.y + bob);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#070B10';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(9, -2);
      ctx.lineTo(0, 12);
      ctx.lineTo(-9, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(4.5, -2);
      ctx.lineTo(0, 2);
      ctx.lineTo(-4.5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Hidden Story Memory Orb
    const mem = sim.level.memoryOrb;
    if (mem && !sim.memoryCollected) {
      const bob = Math.sin(t * 3.8) * 6;
      ctx.save();
      ctx.translate(mem.x, mem.y + bob);
      ctx.fillStyle = 'rgba(232, 121, 249, 0.3)';
      ctx.beginPath();
      ctx.arc(0, 0, 24 + Math.sin(t * 6) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 14, t * 2, t * 2 + Math.PI * 1.4);
      ctx.stroke();
      ctx.fillStyle = '#F5D0FE';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const key of sim.level.keys) {
      if (sim.keysCollected.has(key.id)) continue;
      const bob = Math.sin(t * 3.6 + key.x * 0.04) * 6;
      ctx.save();
      ctx.translate(key.x, key.y + bob);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(Math.sin(t * 2.5) * 0.14);
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#090D12';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-9, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(-9, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.rect(-2, -2.5, 19, 5);
      ctx.rect(8, 2.5, 3.5, 5.5);
      ctx.rect(13.5, 2.5, 3.5, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShadowSystem(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    const sh = sim.shadow;
    const p = sim.player;

    if (sh.trail.length > 2) {
      ctx.save();
      const start = Math.max(0, sh.headIndex);
      ctx.fillStyle = '#E11D48';
      for (let i = start; i < sh.trail.length; i += 4) {
        const sample = sh.trail[i];
        const ratio = (i - start) / Math.max(1, sh.trail.length - start);
        ctx.globalAlpha = (1 - ratio) * 0.28;
        ctx.beginPath();
        ctx.arc(sample.x + p.w * 0.5, sample.y + p.h - 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!sh.active && sh.warningTimer > 0) {
      const cx = sh.x + p.w * 0.5;
      const cy = sh.y + p.h * 0.5;
      const prog = Math.min(1, sh.warningTimer / 0.65);
      ctx.save();
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, 28 - prog * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(225, 29, 72, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * prog, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (sh.active) {
      const cx = sh.x + p.w * 0.5;
      const bottomY = sh.y + p.h;
      const pulse = Math.sin(sh.pulsePhase) * 2.5;
      ctx.save();
      ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, bottomY - 22, 32 + pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(cx, bottomY);
      ctx.scale(sh.facing, 1);
      ctx.fillStyle = '#09050F';
      ctx.strokeStyle = '#E11D48';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, -4 + Math.sin(t * 15) * 2);
      ctx.lineTo(-10, -24);
      ctx.quadraticCurveTo(-12, -40, 0, -44);
      ctx.quadraticCurveTo(12, -40, 11, -24);
      ctx.lineTo(15, -4 + Math.cos(t * 14) * 2);
      ctx.lineTo(6, -9);
      ctx.lineTo(0, -3);
      ctx.lineTo(-6, -9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(4, -30, 3.4, 2.1, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(4.8, -30.2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    camX: number,
    viewW: number,
    t: number,
  ): void {
    const minX = camX - 160;
    const maxX = camX + viewW + 160;
    for (const e of sim.enemies) {
      if (e.dead && e.koTimer <= 0) continue;
      if (e.x < minX || e.x > maxX) continue;

      ctx.save();
      if (e.dead) {
        ctx.globalAlpha = Math.max(0, e.koTimer / 0.45);
      } else if (e.cloaked) {
        ctx.globalAlpha = 0.22 + Math.sin(t * 8) * 0.06;
      }

      const isTelegraph = e.state === 'telegraph';
      const flash = e.hitFlashTimer > 0;
      const isFlying = e.kind === 'swooper' || e.kind === 'demon';

      // Fast canvas telegraph warning ring & hit-impact confirmation burst (zero shadowBlur)
      if (!e.dead && isTelegraph) {
        const cx = isFlying ? e.x : e.x + 18;
        const cy = isFlying ? e.y : e.y + 18;
        const pulse = 0.5 + 0.5 * Math.sin(t * 24);
        ctx.strokeStyle = `rgba(244, 63, 94, ${0.42 + pulse * 0.48})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 24 + pulse * 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (!e.dead && flash) {
        const cx = isFlying ? e.x : e.x + 18;
        const cy = isFlying ? e.y : e.y + 18;
        const ringAlpha = sim.reducedEffects ? 0.36 : 0.85;
        ctx.strokeStyle = `rgba(254, 240, 138, ${ringAlpha})`;
        ctx.lineWidth = sim.reducedEffects ? 2 : 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 22 + (0.14 - Math.min(0.14, e.hitFlashTimer)) * 85, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Mini Enemy HP bar when damaged
      if (!e.dead && e.hp < e.maxHp) {
        const bx = isFlying ? e.x - 18 : e.x;
        const by = isFlying ? e.y - 26 : e.y - 12;
        ctx.fillStyle = 'rgba(9, 13, 18, 0.85)';
        ctx.fillRect(bx, by, 36, 5);
        ctx.fillStyle = e.burnTimer > 0 ? '#FB923C' : '#F43F5E';
        ctx.fillRect(bx + 1, by + 1, Math.max(0, (34 * e.hp) / Math.max(1, e.maxHp)), 3);
      }

      // Ground contact shadow
      if (!isFlying && e.kind !== 'crusher') {
        ctx.fillStyle = 'rgba(5, 8, 12, 0.42)';
        ctx.beginPath();
        ctx.ellipse(e.x + 18, e.y + (e.kind === 'guardian' || e.kind === 'elite_warrior' ? 42 : 37), 15, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!e.dead && e.alertTimer > 0) {
        ctx.fillStyle = '#FDE047';
        ctx.strokeStyle = '#070B10';
        ctx.lineWidth = 3;
        ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const ax = isFlying ? e.x : e.x + 18;
        const ay = isFlying ? e.y - 28 : e.y - 14;
        ctx.strokeText('!', ax, ay);
        ctx.fillText('!', ax, ay);
      } else if (!e.dead && e.animKind === 'search') {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#070B10';
        ctx.lineWidth = 2.6;
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const ax = isFlying ? e.x : e.x + 18;
        const ay = (isFlying ? e.y - 26 : e.y - 14) + Math.sin(t * 6) * 2;
        ctx.strokeText('?', ax, ay);
        ctx.fillText('?', ax, ay);
      }

      // v8.0 9-State Enemy Pose Modulation (idle/patrol/run/attack/defend/jump/hurt/search/death)
      const eAnim = e.animKind ?? 'idle';
      const eBlend = e.animBlend ?? 1;
      const ePivotX = isFlying ? e.x : e.x + 18;
      const ePivotY = isFlying ? e.y : e.y + 36;
      if (eAnim !== 'idle') {
        ctx.translate(ePivotX, ePivotY);
        if (eAnim === 'run') {
          ctx.rotate(e.facing * 0.13 * eBlend);
          ctx.translate(0, -Math.abs(Math.sin(t * 13 + e.animPhase)) * 3.5);
        } else if (eAnim === 'patrol') {
          ctx.translate(0, -Math.abs(Math.sin(t * 6.5 + e.animPhase)) * 1.8);
        } else if (eAnim === 'attack') {
          ctx.rotate(e.facing * (isTelegraph ? -0.14 : 0.22) * eBlend);
          ctx.scale(1.06, 0.96);
        } else if (eAnim === 'defend') {
          ctx.scale(0.95, 1.04);
        } else if (eAnim === 'jump') {
          ctx.scale(0.92, 1.12);
        } else if (eAnim === 'hurt') {
          ctx.rotate(-e.facing * 0.22 * eBlend);
        } else if (eAnim === 'search') {
          ctx.rotate(Math.sin(t * 4.2 + e.x * 0.03) * 0.12);
        } else if (eAnim === 'death') {
          const dProg = 1 - Math.max(0, e.koTimer / 0.45);
          ctx.rotate(-e.facing * dProg * 0.85);
          ctx.scale(1 + dProg * 0.12, Math.max(0.25, 1 - dProg * 0.65));
        }
        ctx.translate(-ePivotX, -ePivotY);
      } else {
        // Subtle idle breathing
        const breath = Math.sin(t * 3.2 + e.x * 0.02) * 0.03;
        ctx.translate(ePivotX, ePivotY);
        ctx.scale(1 - breath * 0.5, 1 + breath);
        ctx.translate(-ePivotX, -ePivotY);
      }

      if (e.kind === 'prowler') {
        const cx = e.x + 18;
        const cy = e.y + 36;
        const bob = Math.abs(Math.sin(e.animPhase)) * 3;
        ctx.translate(cx, cy);
        ctx.scale(e.facing, 1);
        ctx.fillStyle = flash ? '#FFFFFF' : '#140C1C';
        ctx.strokeStyle = isTelegraph ? '#FB7185' : '#07040A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-18, -8 - bob);
        ctx.quadraticCurveTo(-16, -28 - bob, -2, -30 - bob);
        ctx.lineTo(8, -36 - bob);
        ctx.lineTo(10, -27 - bob);
        ctx.quadraticCurveTo(20, -24 - bob, 18, -10 - bob);
        ctx.lineTo(14, 0);
        ctx.lineTo(6, -6);
        ctx.lineTo(-6, -6);
        ctx.lineTo(-14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isTelegraph ? '#FEF08A' : '#F43F5E';
        ctx.beginPath();
        ctx.arc(9, -20 - bob, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'swooper') {
        ctx.translate(e.x, e.y);
        const wingFlap = Math.sin(t * 14 + e.x) * 10;
        ctx.fillStyle = flash ? '#FFFFFF' : '#1C112B';
        ctx.strokeStyle = isTelegraph ? '#FDE047' : '#09040E';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-18, -16 - wingFlap, -26, -2 + wingFlap * 0.5);
        ctx.lineTo(-12, 8);
        ctx.lineTo(0, 12);
        ctx.lineTo(12, 8);
        ctx.lineTo(26, -2 + wingFlap * 0.5);
        ctx.quadraticCurveTo(18, -16 - wingFlap, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0B0612';
        ctx.beginPath();
        ctx.arc(0, 2, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isTelegraph ? '#FEF08A' : '#FB7185';
        ctx.beginPath();
        ctx.arc(-4, 1, 2.3, 0, Math.PI * 2);
        ctx.arc(4, 1, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'sentinel') {
        const cx = e.x + 18;
        const cy = e.y + 22;
        const floatY = Math.sin(t * 3.5) * 4;
        ctx.translate(cx, cy + floatY);
        ctx.fillStyle = flash ? '#FFFFFF' : '#1E152E';
        ctx.strokeStyle = isTelegraph ? '#E879F9' : '#08040D';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(15, -10);
        ctx.lineTo(12, 18);
        ctx.lineTo(0, 24);
        ctx.lineTo(-12, 18);
        ctx.lineTo(-15, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isTelegraph ? '#F0ABFC' : '#A855F7';
        ctx.beginPath();
        ctx.arc(0, -6, isTelegraph ? 8 : 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'stalker') {
        const cx = e.x + 17;
        const cy = e.y + 38;
        ctx.translate(cx, cy);
        ctx.scale(e.facing, 1);
        const sway = Math.sin(t * 7 + e.animPhase) * 2.5;
        ctx.fillStyle = flash ? '#FFFFFF' : '#160B24';
        ctx.strokeStyle = isTelegraph ? '#E879F9' : '#08040C';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-13, -4);
        ctx.lineTo(-10, -28 + sway);
        ctx.lineTo(-14, -42 + sway);
        ctx.lineTo(-4, -34 + sway);
        ctx.lineTo(4, -34 + sway);
        ctx.lineTo(14, -42 + sway);
        ctx.lineTo(10, -28 + sway);
        ctx.lineTo(13, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#D946EF';
        ctx.beginPath();
        ctx.ellipse(4.5, -24 + sway, 3.2, 1.8, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'crusher') {
        const chainTopY = Math.max(0, (e.ceilingY ?? 60) - 80);
        const cx = e.x + 22;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(cx, chainTopY);
        ctx.lineTo(cx, e.y + 4);
        ctx.stroke();
        ctx.setLineDash([]);
        const bx = e.x + (isTelegraph ? Math.sin(t * 68) * 3.5 : 0);
        ctx.fillStyle = flash ? '#FFFFFF' : isTelegraph ? '#3B1D36' : '#262335';
        ctx.strokeStyle = isTelegraph ? '#FB7185' : '#07050B';
        ctx.lineWidth = 2.8;
        this.roundRect(ctx, bx, e.y, 44, 42, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isTelegraph || e.state === 'attack' ? '#FEF08A' : '#F43F5E';
        ctx.fillRect(bx + 10, e.y + 16, 8, 5);
        ctx.fillRect(bx + 26, e.y + 16, 8, 5);
      } else if (e.kind === 'splitter') {
        ctx.translate(e.x + 18, e.y + 38);
        ctx.scale(e.facing, 1);
        ctx.fillStyle = flash ? '#FFFFFF' : '#182422';
        ctx.strokeStyle = isTelegraph ? '#4ADE80' : '#060D0B';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.quadraticCurveTo(-18, -32, 0, -36);
        ctx.quadraticCurveTo(18, -30, 15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(3, -18, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'hunter') {
        // Shadow Hunter: sleek agile hooded predator with twin claws
        ctx.translate(e.x + 18, e.y + 38);
        ctx.scale(e.facing, 1);
        ctx.fillStyle = flash ? '#FFFFFF' : '#1E1B2E';
        ctx.strokeStyle = isTelegraph ? '#F59E0B' : '#07040B';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-14, -2);
        ctx.lineTo(-12, -26);
        ctx.lineTo(-4, -38);
        ctx.lineTo(10, -34);
        ctx.lineTo(15, -18);
        ctx.lineTo(10, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Glowing amber hunter visor + claw streak
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(3, -29, 8, 3.2);
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(10, -16);
        ctx.lineTo(20, -10);
        ctx.moveTo(10, -11);
        ctx.lineTo(19, -5);
        ctx.stroke();
      } else if (e.kind === 'archer') {
        // Dark Archer: hooded marksman with glowing recurve bow
        ctx.translate(e.x + 18, e.y + 38);
        ctx.scale(e.facing, 1);
        ctx.fillStyle = flash ? '#FFFFFF' : '#1F132B';
        ctx.strokeStyle = isTelegraph ? '#F472B6' : '#07040B';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-11, -2);
        ctx.lineTo(-10, -30);
        ctx.quadraticCurveTo(0, -40, 10, -30);
        ctx.lineTo(11, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bow arc
        ctx.strokeStyle = isTelegraph ? '#FEF08A' : '#F472B6';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(10, -20, 14, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.fillStyle = '#F472B6';
        ctx.beginPath();
        ctx.arc(5, -28, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'demon') {
        // Flying Demon: crimson horned wings + fiery core
        ctx.translate(e.x, e.y);
        const flap = Math.sin(t * 13 + e.x) * 11;
        ctx.fillStyle = flash ? '#FFFFFF' : '#450A0A';
        ctx.strokeStyle = isTelegraph ? '#FDE047' : '#09040A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(-26, -16 - flap);
        ctx.lineTo(-18, 8);
        ctx.lineTo(0, 14);
        ctx.lineTo(18, 8);
        ctx.lineTo(26, -16 - flap);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Horns & blazing eyes
        ctx.strokeStyle = '#FB923C';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-5, -10);
        ctx.lineTo(-11, -22);
        ctx.moveTo(5, -10);
        ctx.lineTo(11, -22);
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(-4, -2, 2.6, 0, Math.PI * 2);
        ctx.arc(4, -2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'guardian') {
        // Armored Guardian: heavy steel knight with front tower-shield!
        ctx.translate(e.x + 19, e.y + 42);
        ctx.scale(e.facing, 1);
        ctx.fillStyle = flash ? '#FFFFFF' : '#1E293B';
        ctx.strokeStyle = isTelegraph ? '#FDE047' : '#070B10';
        ctx.lineWidth = 2.6;
        this.roundRect(ctx, -14, -38, 26, 36, 5);
        ctx.fill();
        ctx.stroke();
        // Front Energy Tower Shield
        ctx.fillStyle = e.state === 'defend' ? '#38BDF8' : '#475569';
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 2.4;
        this.roundRect(ctx, 10, -36, 9, 34, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-4, -30, 10, 4);
      } else if (e.kind === 'assassin') {
        // Invisible Assassin: sleek twin-dagger shade
        ctx.translate(e.x + 18, e.y + 38);
        ctx.scale(e.facing, 1);
        ctx.fillStyle = flash ? '#FFFFFF' : '#0F0A1E';
        ctx.strokeStyle = isTelegraph ? '#FB7185' : '#A855F7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, -2);
        ctx.lineTo(-8, -32);
        ctx.lineTo(4, -38);
        ctx.lineTo(12, -22);
        ctx.lineTo(8, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FB7185';
        ctx.fillRect(3, -30, 6, 2.4);
      } else if (e.kind === 'elite_warrior') {
        // Elite Shadow Warrior: tall caped duelist with glowing greatsword
        ctx.translate(e.x + 19, e.y + 42);
        ctx.scale(e.facing, 1);
        // Flowing crimson cape
        ctx.fillStyle = '#881337';
        ctx.beginPath();
        ctx.moveTo(-10, -34);
        ctx.lineTo(-22, -4);
        ctx.lineTo(-4, -8);
        ctx.closePath();
        ctx.fill();
        // Armored body
        ctx.fillStyle = flash ? '#FFFFFF' : '#171126';
        ctx.strokeStyle = isTelegraph ? '#FDE047' : '#F43F5E';
        ctx.lineWidth = 2.5;
        this.roundRect(ctx, -11, -38, 22, 36, 5);
        ctx.fill();
        ctx.stroke();
        // Glowing blade
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(8, -20);
        ctx.lineTo(26, -34);
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(2, -31, 6, 3);
      }

      ctx.restore();
    }
  }

  private drawPuddles(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const pd of sim.puddles) {
      if (!pd.active) continue;
      const alpha = Math.min(1, pd.life / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      ctx.fillStyle = '#10B981';
      ctx.strokeStyle = '#064E3B';
      ctx.lineWidth = 2;
      this.roundRect(ctx, pd.x, pd.y, pd.w, 10, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#A7F3D0';
      const b1 = Math.sin(t * 7 + pd.x) * 3;
      const b2 = Math.cos(t * 6 + pd.x * 0.5) * 3;
      ctx.beginPath();
      ctx.arc(pd.x + 14, pd.y - Math.abs(b1), 2.5, 0, Math.PI * 2);
      ctx.arc(pd.x + pd.w - 14, pd.y - Math.abs(b2), 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, sim: SimulationState): void {
    ctx.save();
    for (const sw of sim.shockwaves) {
      if (!sw.active) continue;
      const ratio = Math.max(0, sw.life / sw.maxLife);
      ctx.globalAlpha = ratio * 0.8;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2 + ratio * 4;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    const b = sim.boss;
    if (!b) return;

    if (b.sealActive && b.state !== 'defeated') {
      const pulse = Math.sin(t * 10) * 4;
      ctx.save();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
      ctx.fillRect(b.sealX - 24, b.sealY - 140, 48, 140);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.beginPath();
      ctx.ellipse(b.sealX, b.sealY - 2, 34 + pulse, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(b.sealX, b.sealY - 2, 26 + pulse * 0.5, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SEAL', b.sealX, b.sealY - 22 - Math.abs(pulse));
      ctx.restore();
    }

    const cx = b.x + b.w * 0.5;
    const bottomY = b.y + b.h;

    if (b.state === 'defeated') {
      const fade = Math.max(0, Math.min(1, b.defeatTimer / 1.1));
      if (fade <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(cx, bottomY - b.h * 0.5 - (1 - fade) * 32);
      ctx.scale(1 + (1 - fade) * 0.5, Math.max(0.15, fade));
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.save();

    if (b.state === 'telegraph_dash') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
      const dir = b.facing;
      const laneX = dir > 0 ? cx : cx - 320;
      ctx.fillRect(laneX, bottomY - 46, 320, 44);
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2;
      ctx.strokeRect(laneX, bottomY - 46, 320, 44);
    } else if (b.state === 'telegraph_slam') {
      ctx.fillStyle = 'rgba(251, 113, 133, 0.22)';
      ctx.fillRect(cx - 46, b.y, 92, Math.max(20, b.floorY - b.y));
    }

    ctx.fillStyle = 'rgba(5, 8, 12, 0.46)';
    ctx.beginPath();
    ctx.ellipse(cx, b.floorY - 1, 40, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    const isVuln = b.state === 'vulnerable' || b.critWindowTimer > 0;
    const auraColor = isVuln
      ? 'rgba(250, 204, 21, 0.3)'
      : b.phase === 3
        ? 'rgba(232, 121, 249, 0.34)'
        : b.phase === 2
          ? 'rgba(244, 63, 94, 0.26)'
          : 'rgba(139, 92, 246, 0.2)';
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(cx, bottomY - b.h * 0.52, (b.isSecretBoss ? 72 : 58) + Math.sin(t * 7) * 5, 0, Math.PI * 2);
    ctx.fill();

    // Critical window target ring!
    if (b.critWindowTimer > 0) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(cx, bottomY - b.h * 0.5, 48 + Math.sin(t * 14) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.translate(cx, bottomY);
    ctx.scale(b.facing, 1);

    const breathe = Math.sin(b.animPhase) * 3;
    const flash = b.hitFlashTimer > 0;

    ctx.fillStyle = flash ? '#FFFFFF' : b.isSecretBoss ? '#0F0720' : '#120B1C';
    ctx.strokeStyle = isVuln
      ? '#FACC15'
      : b.phase === 3
        ? '#E879F9'
        : b.phase === 2
          ? '#F43F5E'
          : b.accentColor;
    ctx.lineWidth = 3.2;

    ctx.beginPath();
    ctx.moveTo(-36, -4);
    ctx.lineTo(-30, -60 - breathe);
    ctx.quadraticCurveTo(0, -88 - breathe, 30, -60 - breathe);
    ctx.lineTo(36, -4);
    ctx.lineTo(18, -14);
    ctx.lineTo(0, -4);
    ctx.lineTo(-18, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#FEF08A' : isVuln ? '#F59E0B' : b.accentColor;
    ctx.beginPath();
    ctx.moveTo(0, -54 - breathe);
    ctx.lineTo(14, -36 - breathe);
    ctx.lineTo(0, -18 - breathe);
    ctx.lineTo(-14, -36 - breathe);
    ctx.closePath();
    ctx.fill();

    // Boss crown silhouettes (including Secret Boss Ancient Architect!)
    if (b.kind === 'ancient_architect') {
      ctx.save();
      ctx.translate(0, -78 - breathe);
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(-t * 2.8);
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.restore();
    } else if (b.kind === 'forest_warden') {
      ctx.strokeStyle = b.accentColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-14, -72 - breathe);
      ctx.lineTo(-26, -96 - breathe);
      ctx.moveTo(14, -72 - breathe);
      ctx.lineTo(26, -96 - breathe);
      ctx.stroke();
    } else if (b.kind === 'clockwork_reaper') {
      ctx.save();
      ctx.translate(0, -68 - breathe);
      ctx.rotate(t * 2.2);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (b.kind === 'abyss_golem') {
      ctx.fillStyle = b.accentColor;
      ctx.beginPath();
      ctx.moveTo(-26, -64 - breathe);
      ctx.lineTo(-18, -94 - breathe);
      ctx.lineTo(-6, -70 - breathe);
      ctx.moveTo(26, -64 - breathe);
      ctx.lineTo(18, -94 - breathe);
      ctx.lineTo(6, -70 - breathe);
      ctx.fill();
    } else if (b.kind === 'vampire_sovereign') {
      ctx.fillStyle = '#9F1239';
      ctx.beginPath();
      ctx.moveTo(-30, -56 - breathe);
      ctx.lineTo(-22, -88 - breathe);
      ctx.lineTo(0, -72 - breathe);
      ctx.lineTo(22, -88 - breathe);
      ctx.lineTo(30, -56 - breathe);
      ctx.closePath();
      ctx.fill();
    } else if (b.kind === 'eclipse_overlord') {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, -86 - breathe, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#09040E';
      ctx.beginPath();
      ctx.arc(0, -86 - breathe, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = isVuln ? '#FEF08A' : b.phase >= 2 ? '#FFFFFF' : '#FB7185';
    ctx.beginPath();
    ctx.ellipse(9, -62 - breathe, 5, 2.8, -0.25, 0, Math.PI * 2);
    ctx.ellipse(-5, -62 - breathe, 4, 2.4, 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const proj of sim.projectiles) {
      if (!proj.active) continue;
      ctx.save();
      ctx.fillStyle = proj.leavesPuddle ? 'rgba(52, 211, 153, 0.32)' : 'rgba(232, 121, 249, 0.3)';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FAF5FF';
      ctx.strokeStyle = proj.color || '#9333EA';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius * (0.9 + Math.sin(t * 20) * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayerProjectiles(ctx: CanvasRenderingContext2D, sim: SimulationState, t: number): void {
    for (const proj of sim.playerProjectiles) {
      if (!proj.active) continue;
      const dir = proj.vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.scale(dir, 1);

      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius + 10, 0, Math.PI * 2);
      ctx.fill();

      // Crescent energy wave arc
      ctx.strokeStyle = proj.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-6, 0, proj.radius + 4, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();

      ctx.strokeStyle = proj.glow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-4, 0, proj.radius + Math.sin(t * 25) * 1.5, -Math.PI * 0.38, Math.PI * 0.38);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayerAttackArc(ctx: CanvasRenderingContext2D, sim: SimulationState): void {
    const p = sim.player;
    const atk = p.attack;
    if (atk.kind === 'none' || atk.timer <= 0) return;

    const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
    const prog = 1 - atk.timer / Math.max(0.01, atk.duration);
    const alpha = Math.max(0, 1 - prog * 0.85);
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (atk.kind === 'eclipse_finisher') {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 8 * alpha;
      ctx.beginPath();
      ctx.arc(cx, cy, 40 + prog * 310, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 14 * alpha;
      ctx.beginPath();
      ctx.arc(cx, cy, 24 + prog * 230, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (atk.kind === 'ground_slam') {
      const r = 40 + prog * (95 + sim.skillTree.heavy_breaker * 20);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 6 * alpha;
      ctx.beginPath();
      ctx.ellipse(cx, p.y + p.h - 2, r, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.translate(cx, cy);
    ctx.scale(atk.facing, 1);

    const reach =
      atk.kind === 'heavy' || atk.kind === 'shadow_strike'
        ? weapon.reach + 14
        : weapon.reach * 0.88;
    const startA = atk.kind === 'basic_2' ? Math.PI * 0.45 : -Math.PI * 0.55;
    const endA = atk.kind === 'basic_2' ? -Math.PI * 0.55 : Math.PI * 0.48;
    const curA = startA + (endA - startA) * Math.min(1, prog * 1.4);

    // Outer glow slash ribbon
    ctx.strokeStyle = p.transformed ? '#E879F9' : atk.kind === 'heavy' ? '#F59E0B' : weapon.bladeGlow;
    ctx.lineWidth = atk.kind === 'heavy' ? 14 : 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4, 0, reach * 0.68, Math.min(startA, curA), Math.max(startA, curA));
    ctx.stroke();

    // Inner razor white-steel arc
    ctx.strokeStyle = atk.isCrit ? '#FEF08A' : '#FFFFFF';
    ctx.lineWidth = atk.kind === 'heavy' ? 5 : 3.2;
    ctx.beginPath();
    ctx.arc(6, 0, reach * 0.72, Math.min(startA, curA), Math.max(startA, curA));
    ctx.stroke();

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    sim: SimulationState,
    skin: (typeof SKIN_BY_ID)[SkinId],
    t: number,
  ): void {
    const p = sim.player;
    const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
    const cx = p.x + p.w * 0.5;
    const bottomY = p.y + p.h;

    if (p.respawnSpiralTimer > 0) {
      const prog = p.respawnSpiralTimer / 0.7;
      ctx.save();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = prog * 0.85;
      ctx.beginPath();
      ctx.arc(cx, bottomY - 22, 18 + (1 - prog) * 24, t * 8, t * 8 + Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
    }

    if (p.animState === 'ascending') {
      const prog = Math.min(1, p.animTimer / 0.85);
      ctx.save();
      const beamW = 36 + prog * 28;
      ctx.fillStyle = `rgba(253, 224, 71, ${(0.18 + prog * 0.16).toFixed(2)})`;
      ctx.fillRect(cx - beamW * 0.5, bottomY - 340, beamW, 350);
      ctx.restore();
    }

    if (p.animState === 'dying') {
      const total = Math.max(0.1, sim.reducedEffects ? 0.28 : 0.42);
      const prog = Math.max(0, Math.min(1, 1 - p.animTimer / total));
      const scaleOut = Math.max(0.35, 1 - prog * 0.42);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - prog * 0.92);
      ctx.translate(cx, bottomY - 21 - Math.sin(prog * Math.PI) * 16);
      if (sim.graphicsQuality !== 'low' && !sim.reducedEffects) {
        ctx.strokeStyle = `rgba(251, 113, 133, ${(1 - prog) * 0.7})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 16 + prog * 34, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.scale(scaleOut, scaleOut);
      ctx.rotate(prog * Math.PI * (sim.reducedEffects ? 0.5 : 1.25) * p.facing);
      ctx.fillStyle = '#FB7185';
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(14, 0);
      ctx.lineTo(0, 22);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.save();
    if (p.invisTimer > 0) {
      ctx.globalAlpha = 0.34 + Math.sin(t * 14) * 0.08;
    } else if (p.invulnTimer > 0 && Math.floor(t * 16) % 2 === 0 && p.hitFlashTimer <= 0) {
      ctx.globalAlpha = 0.55;
    }

    // Shadow Transformation 2.0 Dark Eclipse Aura!
    if (p.transformed) {
      ctx.fillStyle = 'rgba(232, 121, 249, 0.24)';
      ctx.beginPath();
      ctx.arc(cx, bottomY - 22, 40 + Math.sin(t * 12) * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, bottomY - 22, 31, t * 4, t * 4 + Math.PI * 1.3);
      ctx.stroke();
    }

    // Charged Attack visual ring while holding Attack
    if (p.attack.chargeTime > 0.12) {
      const ratio = Math.min(1, p.attack.chargeTime / 0.42);
      ctx.strokeStyle = ratio >= 1 ? '#FDE047' : weapon.bladeGlow;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, bottomY - 22, 26 - ratio * 6, 0, Math.PI * 2 * ratio);
      ctx.stroke();
    }

    if (p.onGround) {
      ctx.fillStyle = 'rgba(5, 8, 12, 0.44)';
      ctx.beginPath();
      ctx.ellipse(cx, bottomY + 1, p.isSliding ? 18 : 13, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm lantern aura (+ subtle warm glow during consecutive ember streaks)
    if (sim.graphicsQuality !== 'low') {
      const lanternX = cx + p.facing * 13;
      const lanternY = bottomY - (p.isSliding ? 12 : 21);
      const chain = sim.emberChainCount ?? 0;
      const chainBoost = !sim.reducedEffects && chain >= 3 ? Math.min(0.14, (chain - 2) * 0.025) : 0;
      ctx.fillStyle = p.transformed
        ? 'rgba(232, 121, 249, 0.16)'
        : p.invisTimer > 0
          ? 'rgba(192, 132, 252, 0.14)'
          : `rgba(251, 191, 36, ${(0.12 + chainBoost).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(lanternX, lanternY, 64 + chainBoost * 90, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing cloth scarf
    if (p.scarfPoints.length > 1) {
      ctx.strokeStyle = '#080C10';
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p.scarfPoints[0].x, p.scarfPoints[0].y);
      for (let i = 1; i < p.scarfPoints.length; i++) {
        ctx.lineTo(p.scarfPoints[i].x, p.scarfPoints[i].y);
      }
      ctx.stroke();

      ctx.strokeStyle = p.transformed ? '#E879F9' : skin.scarfColor;
      ctx.lineWidth = 4.2;
      ctx.stroke();
    }

    ctx.translate(cx, bottomY);
    const anim = p.animPhase ?? 'idle';
    const blend = p.animBlend ?? 1;
    const cycle = p.animCycle ?? t * 4;

    // v8.0 Smooth 15-State Character Animation Pose Transforms
    let poseLean = 0;
    let poseScaleX = p.scaleX;
    let poseScaleY = p.scaleY;
    let poseOffsetY = 0;

    if (anim === 'idle') {
      const breathe = Math.sin(t * 2.8) * 0.028;
      poseScaleY *= 1 + breathe;
      poseScaleX *= 1 - breathe * 0.5;
    } else if (anim === 'walk') {
      poseLean = 0.06 * blend;
    } else if (anim === 'run') {
      poseLean = 0.16 * blend;
    } else if (anim === 'jump') {
      poseScaleX *= 0.91;
      poseScaleY *= 1.1;
      poseLean = 0.07;
    } else if (anim === 'double_jump') {
      poseScaleX *= 0.92;
      poseScaleY *= 1.08;
      poseLean = Math.sin(cycle * 3.2) * 0.35;
    } else if (anim === 'fall') {
      poseScaleX *= 1.05;
      poseScaleY *= 0.95;
      poseLean = -0.08;
    } else if (anim === 'land') {
      poseScaleX *= 1.16;
      poseScaleY *= 0.84;
      poseOffsetY = 2;
    } else if (anim === 'climb') {
      poseLean = -0.14;
      poseScaleX *= 0.93;
    } else if (anim === 'slide') {
      poseScaleX *= 1.2;
      poseScaleY *= 0.62;
      poseLean = -0.18;
    } else if (anim === 'dash') {
      poseScaleX *= 1.24;
      poseScaleY *= 0.86;
      poseLean = 0.24;
    } else if (anim === 'attack') {
      poseLean = 0.2 * blend;
    } else if (anim === 'hurt') {
      poseLean = -0.24;
    } else if (anim === 'dodge') {
      poseScaleX *= 1.12;
      poseScaleY *= 0.82;
      poseLean = 0.28;
    } else if (anim === 'victory') {
      poseOffsetY = -4 - Math.sin(t * 6) * 2.5;
      poseScaleY *= 1.06;
    }

    ctx.translate(0, poseOffsetY);
    ctx.scale(p.facing * poseScaleX, poseScaleY);
    ctx.rotate(poseLean);

    // Subtle double-jump / dodge / dash visual motion rings
    if (anim === 'double_jump') {
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -4, 15, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (anim === 'dash' || anim === 'dodge') {
      ctx.strokeStyle = anim === 'dodge' ? 'rgba(56, 189, 248, 0.5)' : 'rgba(192, 132, 252, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-24, -26);
      ctx.lineTo(-10, -26);
      ctx.moveTo(-28, -16);
      ctx.lineTo(-12, -16);
      ctx.stroke();
    }

    const strideAmp = anim === 'run' ? 7.2 : anim === 'walk' ? 4.4 : 0;
    const stride =
      anim === 'run' || anim === 'walk'
        ? Math.sin(p.walkDist * 0.13) * strideAmp
        : anim === 'jump' || anim === 'double_jump'
          ? 4.2
          : anim === 'fall'
            ? -3.2
            : 0;
    const bob =
      anim === 'run'
        ? Math.abs(Math.cos(p.walkDist * 0.13)) * 3.4
        : anim === 'walk'
          ? Math.abs(Math.cos(p.walkDist * 0.13)) * 1.8
          : anim === 'idle'
            ? Math.sin(t * 2.8) * 1.1
            : 0;

    // Boots (with jump tuck / wall brace / walk & run stride)
    ctx.strokeStyle = '#070B10';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (anim === 'jump' || anim === 'double_jump') {
      ctx.moveTo(-4, -12);
      ctx.lineTo(-7, -5);
      ctx.moveTo(4, -12);
      ctx.lineTo(8, -7);
    } else if (anim === 'climb') {
      ctx.moveTo(-4, -13);
      ctx.lineTo(5, -8);
      ctx.moveTo(3, -10);
      ctx.lineTo(8, -2);
    } else {
      ctx.moveTo(-4, -12);
      ctx.lineTo(-4 - stride, -2);
      ctx.moveTo(4, -12);
      ctx.lineTo(4 + stride, -2);
    }
    ctx.stroke();

    // Cloak torso (flares outward slightly when falling or sprinting)
    const flash = p.hitFlashTimer > 0;
    const flare = anim === 'fall' ? 3.5 : anim === 'run' || anim === 'dash' ? 2.5 : 0;
    ctx.fillStyle = flash ? '#FFFFFF' : p.transformed ? '#1E0B36' : skin.cloakColor;
    ctx.strokeStyle = p.transformed ? '#E879F9' : '#070B10';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12 - flare, -9 - bob);
    ctx.lineTo(-9, -28 - bob);
    ctx.lineTo(9, -28 - bob);
    ctx.lineTo(11 + flare * 0.4, -10 - bob);
    ctx.quadraticCurveTo(0, -6 - bob, -12 - flare, -9 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head base
    ctx.fillStyle = flash ? '#FFFFFF' : p.transformed ? '#120722' : skin.cloakColor;
    ctx.beginPath();
    ctx.moveTo(-11, -26 - bob);
    ctx.quadraticCurveTo(-13, -43 - bob, 1, -44 - bob);
    ctx.quadraticCurveTo(12, -41 - bob, 10, -26 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Face cavity + glowing eye
    ctx.fillStyle = skin.crestStyle === 'mask' ? '#EDE9FE' : '#0B1117';
    ctx.beginPath();
    ctx.ellipse(3.5, -33 - bob, 5.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.transformed ? '#FDE047' : skin.crestStyle === 'mask' ? '#7E22CE' : skin.eyeGlow;
    ctx.beginPath();
    ctx.arc(5.5, -33.5 - bob, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Hero Crest Styles (including 6th Secret Hero void_crown!)
    if (skin.crestStyle === 'ronin_hat') {
      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = '#070B10';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-19, -38 - bob);
      ctx.lineTo(0, -50 - bob);
      ctx.lineTo(19, -38 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (skin.crestStyle === 'horned_helm') {
      ctx.strokeStyle = '#5EEAD4';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-6, -42 - bob);
      ctx.lineTo(-13, -52 - bob);
      ctx.moveTo(6, -42 - bob);
      ctx.lineTo(13, -52 - bob);
      ctx.stroke();
    } else if (skin.crestStyle === 'halo_crown') {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, -50 - bob, 10, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (skin.crestStyle === 'void_crown' || p.transformed) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-9, -43 - bob);
      ctx.lineTo(-6, -53 - bob);
      ctx.lineTo(0, -47 - bob);
      ctx.lineTo(6, -53 - bob);
      ctx.lineTo(9, -43 - bob);
      ctx.stroke();
    }

    // Equipped Weapon held at hero's side / swinging / raised in victory!
    ctx.save();
    ctx.translate(6, -18 - bob);
    const swingAngle =
      p.attack.timer > 0
        ? p.attack.kind === 'basic_2'
          ? -1.2 + (1 - p.attack.timer / Math.max(0.01, p.attack.duration)) * 2.4
          : 1.2 - (1 - p.attack.timer / Math.max(0.01, p.attack.duration)) * 2.5
        : anim === 'victory'
          ? -1.25
          : anim === 'run' || anim === 'dash'
            ? 0.25 + Math.sin(p.walkDist * 0.13) * 0.14
            : anim === 'idle'
              ? -0.42 + Math.sin(t * 2.8) * 0.05
              : -0.42;
    ctx.rotate(swingAngle);
    ctx.strokeStyle = weapon.bladeGlow;
    ctx.lineWidth = p.transformed ? 5.2 : 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(24, -10);
    ctx.stroke();
    ctx.strokeStyle = weapon.bladeColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.lineTo(25, -10.5);
    ctx.stroke();
    ctx.fillStyle = weapon.hiltColor;
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();

    ctx.restore();

    if (p.shieldCharges > 0) {
      const shieldR = 29 + Math.sin(t * 8) * 1.8;
      ctx.save();
      ctx.translate(cx, bottomY - p.h * 0.5);
      ctx.strokeStyle = '#F4B942';
      ctx.fillStyle = 'rgba(244, 185, 66, 0.14)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + t * 0.7;
        const sx = Math.cos(a) * shieldR;
        const sy = Math.sin(a) * shieldR;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, sim: SimulationState): void {
    ctx.save();
    for (const pt of sim.particles) {
      if (!pt.active) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, sim: SimulationState): void {
    ctx.save();
    ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of sim.floatingTexts) {
      if (!ft.active) continue;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgba(7, 11, 16, 0.92)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private drawSharedRaidBoss(
    ctx: CanvasRenderingContext2D,
    boss: SharedBossState,
    t: number,
  ): void {
    ctx.save();
    const bob = Math.sin(t * 4) * 5;
    const bx = boss.x;
    const by = boss.y + bob;

    // Telegraph / Vulnerable aura
    if (boss.state === 'telegraph_dash' || boss.state === 'telegraph_slam') {
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by + 26, 62 + Math.sin(t * 24) * 6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (boss.state === 'vulnerable') {
      ctx.strokeStyle = '#F4B942';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by + 26, 56 + Math.sin(t * 10) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Boss armored silhouette
    ctx.fillStyle = '#0D131D';
    ctx.strokeStyle = boss.accentColor;
    ctx.lineWidth = 3;
    this.roundRect(ctx, bx - 44, by - 36, 88, 108, 20);
    ctx.fill();
    ctx.stroke();

    // Crown horns
    ctx.fillStyle = boss.accentColor;
    ctx.beginPath();
    ctx.moveTo(bx - 30, by - 34);
    ctx.lineTo(bx - 42, by - 64);
    ctx.lineTo(bx - 12, by - 36);
    ctx.moveTo(bx + 30, by - 34);
    ctx.lineTo(bx + 42, by - 64);
    ctx.lineTo(bx + 12, by - 36);
    ctx.fill();

    // Glowing eyes
    ctx.fillStyle = boss.state === 'vulnerable' ? '#FDE68A' : '#FB7185';
    const eyeOff = boss.facing * 8;
    ctx.beginPath();
    ctx.arc(bx - 12 + eyeOff, by - 6, 5.5, 0, Math.PI * 2);
    ctx.arc(bx + 12 + eyeOff, by - 6, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Phase label above boss
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(
      boss.state === 'vulnerable' ? `${boss.name} · STRIKE NOW!` : `${boss.name} · Phase ${boss.phase}`,
      bx,
      by - 72,
    );

    // Synchronized Boss Projectiles
    for (const proj of boss.projectiles) {
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawRemotePlayers(
    ctx: CanvasRenderingContext2D,
    room: MultiplayerRoomState,
    localUid: string,
    t: number,
  ): void {
    const isPvp = room.mode === 'pvp_1v1' || room.mode === 'pvp_2v2';
    ctx.save();
    for (const p of room.players) {
      if (p.uid === localUid) {
        // Draw floating emote on local player too if active
        if (p.emote) {
          const sym = EMOTE_LIST.find((e) => e.id === p.emote)?.symbol ?? '✨';
          ctx.font = '20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(sym, p.x + 14, p.y - 38 + Math.sin(t * 8) * 4);
        }
        continue;
      }

      const prev = this.remotePosLerp.get(p.uid) ?? { x: p.x, y: p.y };
      const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
      const rx = dist > 260 ? p.x : prev.x + (p.x - prev.x) * 0.34;
      const ry = dist > 260 ? p.y : prev.y + (p.y - prev.y) * 0.34;
      this.remotePosLerp.set(p.uid, { x: rx, y: ry });

      const skin = SKIN_BY_ID[p.skinId] ?? SKIN_BY_ID.lantern_wanderer;
      const weapon = WEAPON_BY_ID[p.weaponId] ?? WEAPON_BY_ID.shadow_sword;
      const cx = rx + 14;
      const cy = ry + 22;

      ctx.save();
      ctx.globalAlpha = p.reconnecting ? 0.45 : p.downed ? 0.65 : 1;

      // Team / Co-op outline halo
      const ringColor = isPvp ? (p.team === 1 ? '#38BDF8' : '#FB7185') : '#34D399';
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, ry + 42, 18, 6, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Downed revive circle
      if (p.downed) {
        ctx.strokeStyle = '#F4B942';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.08, p.reviveProgress));
        ctx.stroke();
      }

      // Cloak body
      ctx.fillStyle = skin.cloakColor;
      ctx.strokeStyle = '#090F14';
      ctx.lineWidth = 2.4;
      this.roundRect(ctx, rx + 2, ry + 10, 24, 30, 8);
      ctx.fill();
      ctx.stroke();

      // Head & glowing eyes
      ctx.fillStyle = skin.cloakShade;
      ctx.beginPath();
      ctx.arc(cx, ry + 10, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = skin.eyeGlow;
      ctx.beginPath();
      ctx.arc(cx + p.facing * 4, ry + 10, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Equipped Weapon blade
      ctx.strokeStyle = weapon.bladeColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx + p.facing * 10, ry + 24);
      ctx.lineTo(cx + p.facing * 32, ry + (p.attackKind !== 'none' ? 14 : 20));
      ctx.stroke();

      // Sword slash arc when attacking
      if (p.attackKind !== 'none') {
        ctx.strokeStyle = weapon.bladeGlow;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(
          cx + p.facing * 12,
          cy,
          36,
          p.facing === 1 ? -0.9 : Math.PI - 0.9,
          p.facing === 1 ? 0.9 : Math.PI + 0.9,
        );
        ctx.stroke();
      }

      // Username + HP Bar
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const label = p.reconnecting
        ? `${p.username} (Reconnecting...)`
        : p.downed
          ? `${p.username} [Press E to Revive]`
          : p.username;
      ctx.strokeStyle = 'rgba(5, 10, 15, 0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(label, cx, ry - 18);
      ctx.fillStyle = ringColor;
      ctx.fillText(label, cx, ry - 18);

      // Compact HP bar
      const barW = 42;
      ctx.fillStyle = 'rgba(7, 13, 19, 0.85)';
      ctx.fillRect(cx - barW / 2, ry - 13, barW, 5);
      ctx.fillStyle = p.hp > 40 ? '#34D399' : '#FB7185';
      ctx.fillRect(cx - barW / 2, ry - 13, barW * Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp))), 5);

      // Emote bubble
      if (p.emote) {
        const sym = EMOTE_LIST.find((e) => e.id === p.emote)?.symbol ?? '✨';
        ctx.font = '20px sans-serif';
        ctx.fillText(sym, cx, ry - 34 + Math.sin(t * 8) * 4);
      }

      ctx.restore();
    }
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
