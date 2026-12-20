import { SKIN_BY_ID, WORLD_BY_ID } from './constants';
import { OPEN_WORLD_QUESTS, REGION_BY_ID } from './openWorldData';
import type { OpenWorldSimState, RuntimeOwEnemy } from './openWorldEngine';
import { ARMOR_BY_ID, createDefaultOpenWorldSave, getDayNightState, MOUNT_BY_ID } from './openWorldSystems';
import type { DamageElement } from './openWorldTypes';
import type { RoomPlayerState } from './onlineTypes';
import { WEAPON_BY_ID } from './v3data';

const bgCache = new Map<string, HTMLImageElement>();
const bgScaledCache = new Map<string, { w: number; h: number; canvas: HTMLCanvasElement }>();

function getBgImage(src: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = bgCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    bgCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function getScaledBgCanvas(src: string, img: HTMLImageElement, drawW: number, drawH: number): HTMLCanvasElement | HTMLImageElement {
  if (typeof document === 'undefined') return img;
  const w = Math.max(1, Math.round(drawW));
  const h = Math.max(1, Math.round(drawH));
  const existing = bgScaledCache.get(src);
  if (existing && existing.w === w && existing.h === h) {
    return existing.canvas;
  }
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return img;
  octx.drawImage(img, 0, 0, w, h);
  bgScaledCache.set(src, { w, h, canvas: off });
  return off;
}

const WEAKNESS_ICON: Record<DamageElement, { label: string; color: string }> = {
  fire: { label: 'FIRE', color: '#FB923C' },
  crystal: { label: 'CRYS', color: '#22D3EE' },
  armor_break: { label: 'HVY', color: '#FBBF24' },
  frost: { label: 'ICE', color: '#60A5FA' },
  shadow: { label: 'SHDW', color: '#C084FC' },
};

export function renderOpenWorldFrame(
  ctx: CanvasRenderingContext2D,
  state: OpenWorldSimState,
  viewportW: number,
  viewportH: number,
  remotePlayers: RoomPlayerState[] = [],
): void {
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  const dn = getDayNightState(ow.worldTimeSec);
  const reg = REGION_BY_ID[state.zone.regionId];
  const worldTheme = WORLD_BY_ID[state.dungeon ? state.dungeon.worldThemeId : reg.worldThemeId];
  const quality = state.save.graphicsQuality;
  const t = state.elapsedTime;

  const scale = viewportH / state.height;
  const viewWorldW = viewportW / scale;
  const shakeX =
    state.trauma > 0 && !state.save.reducedShake ? (Math.random() - 0.5) * state.trauma * 16 : 0;
  const shakeY =
    state.trauma > 0 && !state.save.reducedShake ? (Math.random() - 0.5) * state.trauma * 12 : 0;

  const camX = Math.max(0, Math.min(Math.max(0, state.width - viewWorldW), state.cameraX)) + shakeX;

  ctx.save();

  // 1. SKY & PARALLAX BACKDROP
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewportH);
  skyGrad.addColorStop(0, worldTheme.skyTop);
  skyGrad.addColorStop(1, worldTheme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, viewportW, viewportH);

  // Illustrated world key-art parallax layer (1:1 cached blit)
  const bgImg = getBgImage(worldTheme.bgImage);
  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = state.dungeon ? 0.28 : dn.isNight ? 0.38 : 0.58;
    const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
    const drawH = viewportH;
    const drawW = Math.max(viewportW, drawH * imgRatio);
    const cachedBg = getScaledBgCanvas(worldTheme.bgImage, bgImg, drawW, drawH);
    const parallaxOffset = -Math.round((camX * 0.14) % drawW);
    ctx.drawImage(cachedBg, parallaxOffset, 0);
    if (parallaxOffset + drawW < viewportW) {
      ctx.drawImage(cachedBg, parallaxOffset + Math.round(drawW), 0);
    }
    ctx.restore();
  }

  // Sun / Moon & Stars (Overworld only)
  if (!state.dungeon) {
    const arcX = viewportW * (0.14 + 0.72 * (dn.sunMoonAngle / Math.PI));
    const arcY = viewportH * (0.42 - Math.sin(dn.sunMoonAngle) * 0.30);

    if (dn.isNight || dn.phase === 'sunset') {
      const starAlpha = dn.isNight ? 0.78 : 0.25;
      const starCount = quality === 'low' ? 18 : 44;
      ctx.fillStyle = `rgba(226, 232, 240, ${starAlpha})`;
      for (let i = 0; i < starCount; i++) {
        const sx = ((i * 197.3) % viewportW);
        const sy = ((i * 89.7) % (viewportH * 0.48));
        const twinkle = 0.55 + 0.45 * Math.sin(t * 2.4 + i);
        ctx.globalAlpha = starAlpha * twinkle;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Celestial orb
    const orbColor = dn.isNight ? '#E2E8F0' : dn.phase === 'sunrise' ? '#FDBA74' : dn.phase === 'sunset' ? '#FB7185' : '#FEF08A';
    const orbGrad = ctx.createRadialGradient(arcX, arcY, 4, arcX, arcY, 56);
    orbGrad.addColorStop(0, orbColor);
    orbGrad.addColorStop(0.35, dn.isNight ? 'rgba(148, 163, 184, 0.45)' : 'rgba(251, 191, 36, 0.35)');
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(arcX, arcY, 56, 0, Math.PI * 2);
    ctx.fill();

    // Distant silhouette ridges parallax
    ctx.fillStyle = dn.isNight ? 'rgba(8, 10, 20, 0.62)' : 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, viewportH);
    for (let x = 0; x <= viewportW + 80; x += 80) {
      const worldSample = x + camX * 0.26;
      const h = Math.sin(worldSample * 0.004) * 58 + Math.cos(worldSample * 0.011) * 28;
      ctx.lineTo(x, viewportH * 0.64 - h);
    }
    ctx.lineTo(viewportW, viewportH);
    ctx.closePath();
    ctx.fill();
  }

  // ---- WORLD SPACE TRANSFORM ----
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-camX, shakeY);

  // 2. PROPS (Campfires, Lanterns, Banners, Crystals, Pillars)
  const props = state.dungeon ? state.dungeon.props : state.zone.props;
  for (const prop of props) {
    if (prop.x < camX - 160 || prop.x > camX + viewWorldW + 160) continue;
    drawProp(ctx, prop.kind, prop.x, prop.y, prop.color ?? worldTheme.accentColor, t);
  }

  // 3. PORTALS, SHRINES & DUNGEON ENTRANCES
  if (!state.dungeon) {
    for (const portal of state.zone.portals) {
      if (portal.x < camX - 180 || portal.x > camX + viewWorldW + 180) continue;
      const discovered = portal.shrineId ? ow.discoveredShrines.includes(portal.shrineId) : false;
      drawPortal(ctx, portal.kind, portal.x, portal.y, portal.label, discovered, t, worldTheme.accentColor);
    }
  } else if (state.dungeonExitReady) {
    drawPortal(ctx, 'dungeon_entrance', state.width - 200, 515, 'Exit Dungeon (E)', true, t, '#34D399');
  }

  // 4. PLATFORMS & SECRET WALLS
  for (const plat of state.platforms) {
    if (plat.x + plat.w < camX - 80 || plat.x > camX + viewWorldW + 80) continue;
    if (plat.kind === 'secret_wall') {
      ctx.save();
      ctx.globalAlpha = plat.revealed ? 0.22 : 0.86;
      ctx.fillStyle = worldTheme.tileFill;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.strokeStyle = worldTheme.accentColor;
      ctx.setLineDash([4, 6]);
      ctx.strokeRect(plat.x + 1, plat.y + 1, plat.w - 2, plat.h - 2);
      ctx.restore();
      continue;
    }

    // Main platform body
    ctx.fillStyle = plat.kind === 'moving' ? '#334155' : worldTheme.tileFill;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

    // Subtle stone masonry lines inside dungeons for distinct subterranean feel
    if (state.dungeon && plat.kind === 'solid' && plat.h >= 24) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.lineWidth = 1;
      for (let by = plat.y + 18; by < plat.y + plat.h - 4; by += 18) {
        ctx.beginPath();
        ctx.moveTo(plat.x, by);
        ctx.lineTo(plat.x + plat.w, by);
        ctx.stroke();
      }
    }

    // Top turf / stone trim
    ctx.fillStyle = plat.kind === 'moving' ? worldTheme.accentColor : worldTheme.tileTop;
    ctx.fillRect(plat.x, plat.y, plat.w, Math.min(8, plat.h));
    ctx.fillStyle = worldTheme.tileTopHighlight;
    ctx.fillRect(plat.x, plat.y, plat.w, 2);

    ctx.strokeStyle = worldTheme.inkOutline;
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
  }

  // 5. HAZARDS (Water, Spikes, Thorns, Sawblades)
  const hazards = state.dungeon ? state.dungeon.hazards : state.zone.hazards;
  for (const hz of hazards) {
    if (hz.x + hz.w < camX - 80 || hz.x > camX + viewWorldW + 80) continue;
    if (hz.kind === 'water') {
      ctx.fillStyle = worldTheme.waterColor;
      ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
      ctx.strokeStyle = worldTheme.waterHighlight;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let wx = hz.x; wx <= hz.x + hz.w; wx += 14) {
        const wy = hz.y + Math.sin(t * 4 + wx * 0.08) * 3.5;
        if (wx === hz.x) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    } else if (hz.kind === 'sawblade') {
      ctx.save();
      ctx.translate(hz.x + hz.w * 0.5, hz.y + hz.h * 0.5);
      ctx.rotate(t * 8);
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const r = i % 2 === 0 ? hz.w * 0.5 : hz.w * 0.34;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = hz.kind === 'thorns' ? '#15803D' : '#94A3B8';
      const step = 16;
      for (let sx = hz.x; sx < hz.x + hz.w - 4; sx += step) {
        ctx.beginPath();
        ctx.moveTo(sx, hz.y + 26);
        ctx.lineTo(sx + step * 0.5, hz.y);
        ctx.lineTo(sx + step, hz.y + 26);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 6. RUNE PUZZLE SWITCHES
  const switches = state.dungeon ? state.dungeon.puzzleSwitches : state.zone.puzzleSwitches;
  for (const sw of switches) {
    const solved = ow.solvedPuzzles.includes(sw.puzzleGroupId);
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(sw.x - 14, sw.y - 24, 28, 38);
    ctx.fillStyle = solved ? '#34D399' : sw.color;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y - 8, 16 + Math.sin(t * 5) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y - 8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. TREASURE CHESTS
  for (const chest of state.chests) {
    if (chest.x < camX - 80 || chest.x > camX + viewWorldW + 80) continue;
    ctx.save();
    const trim = chest.rarity === 'epic' ? '#E879F9' : chest.rarity === 'rare' ? '#FBBF24' : '#D97706';
    ctx.fillStyle = chest.opened ? '#334155' : '#451A03';
    ctx.fillRect(chest.x - 18, chest.y + 8, 36, 26);
    ctx.strokeStyle = chest.opened ? '#64748B' : trim;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(chest.x - 18, chest.y + 8, 36, 26);
    if (!chest.opened) {
      ctx.fillStyle = trim;
      ctx.fillRect(chest.x - 4, chest.y + 15, 8, 9);
      if (chest.isEventChest) {
        ctx.strokeStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(chest.x, chest.y + 18, 24 + Math.sin(t * 5) * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 8. RESCUE MISSION TRAVELER (if active)
  if (state.rescueTarget?.active && !state.rescueTarget.rescued) {
    const rt = state.rescueTarget;
    ctx.save();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(rt.x - 10, rt.y + 12, 20, 34);
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(rt.x, rt.y + 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HELP! (E)', rt.x, rt.y - 12 + Math.sin(t * 6) * 3);
    ctx.restore();
  }

  // 9. INTERACTIVE NPCs WITH QUEST MARKERS
  for (const npc of state.npcs) {
    if (npc.nightOnly && !dn.isNight) continue;
    if (npc.x < camX - 100 || npc.x > camX + viewWorldW + 100) continue;
    drawNpc(ctx, npc.x, npc.y, npc.name, npc.cloakColor, npc.accentColor, npc.id, ow, dn.isNight, t);
  }

  // 10. ENEMIES & BOSSES
  for (const e of state.enemies) {
    if (e.dead || e.x + e.w < camX - 120 || e.x > camX + viewWorldW + 120) continue;
    drawEnemy(ctx, e, t);
  }

  // 11. REMOTE CO-OP PLAYERS (v4/v5 Multiplayer Open World & Dungeon Co-op)
  for (const rp of remotePlayers) {
    if (rp.x < camX - 100 || rp.x > camX + viewWorldW + 100) continue;
    const rSkin = SKIN_BY_ID[rp.skinId] ?? SKIN_BY_ID.lantern_wanderer;
    ctx.save();
    ctx.fillStyle = rSkin.cloakColor;
    ctx.fillRect(rp.x, rp.y + 10, 28, 34);
    ctx.fillStyle = rSkin.cloakShade;
    ctx.beginPath();
    ctx.arc(rp.x + 14, rp.y + 10, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(rp.username, rp.x + 14, rp.y - 10);
    ctx.restore();
  }

  // 12. PLAYER + MOUNT + WEAPON SLASH
  drawPlayerAndMount(ctx, state, t);

  // 13. PROJECTILES
  for (const proj of state.projectiles) {
    ctx.save();
    ctx.fillStyle = proj.color;
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 14. POOLED PARTICLES & FLOATING COMBAT TEXT
  for (const part of state.particles) {
    if (!part.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, part.life / Math.max(0.01, part.maxLife));
    ctx.fillStyle = part.color;
    ctx.beginPath();
    ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const ft of state.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = 3;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  ctx.restore(); // end world space

  // 15. WEATHER (Rain, Snow, Embers, Fog) & DAY/NIGHT ATMOSPHERIC LIGHTING
  const weather = state.dungeon ? state.dungeon.weather : state.zone.weather;
  if (quality !== 'low') {
    drawWeather(ctx, weather, viewportW, viewportH, t, quality === 'high' ? 1 : 0.5);
  }

  if (!state.dungeon) {
    // Day/Night color wash
    ctx.fillStyle = dn.skyTint;
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Night darkness with warm player lantern light hole
    const darkness = state.player.buffKind === 'defense_boost' ? dn.ambientDarkness * 0.45 : dn.ambientDarkness;
    if (darkness > 0.08) {
      const pxScreen = (state.player.x + 14 - camX) * scale;
      const pyScreen = (state.player.y + 18) * scale;
      const lightR = state.player.buffKind === 'defense_boost' ? 320 : 210;
      const lightGrad = ctx.createRadialGradient(pxScreen, pyScreen, 24, pxScreen, pyScreen, lightR);
      lightGrad.addColorStop(0, 'rgba(0,0,0,0)');
      lightGrad.addColorStop(1, `rgba(4, 7, 18, ${darkness.toFixed(2)})`);
      ctx.fillStyle = lightGrad;
      ctx.fillRect(0, 0, viewportW, viewportH);
    }
  } else {
    const vGrad = ctx.createRadialGradient(
      viewportW * 0.5,
      viewportH * 0.55,
      viewportH * 0.28,
      viewportW * 0.5,
      viewportH * 0.55,
      viewportW * 0.72,
    );
    vGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vGrad.addColorStop(1, 'rgba(4, 7, 15, 0.42)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, viewportW, viewportH);
  }

  if (state.lightningFlash > 0.01) {
    ctx.fillStyle = `rgba(226, 232, 240, ${(state.lightningFlash * 0.45).toFixed(2)})`;
    ctx.fillRect(0, 0, viewportW, viewportH);
  }

  ctx.restore();
}

function drawProp(
  ctx: CanvasRenderingContext2D,
  kind: string,
  x: number,
  groundY: number,
  color: string,
  t: number,
): void {
  ctx.save();
  if (kind === 'campfire') {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x - 14, groundY - 6, 28, 6);
    const flicker = Math.sin(t * 14 + x) * 3;
    const grad = ctx.createRadialGradient(x, groundY - 14, 2, x, groundY - 14, 54);
    grad.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
    grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, groundY - 14, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.moveTo(x - 10, groundY - 6);
    ctx.lineTo(x, groundY - 26 - flicker);
    ctx.lineTo(x + 10, groundY - 6);
    ctx.fill();
  } else if (kind === 'lantern') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 3, groundY - 72, 6, 72);
    ctx.fillRect(x - 3, groundY - 72, 22, 4);
    const sway = Math.sin(t * 2.5 + x) * 3;
    const lx = x + 16 + sway;
    const ly = groundY - 56;
    const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lx, ly, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(lx - 4, ly - 6, 8, 12);
  } else if (kind === 'banner') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 2, groundY - 90, 4, 90);
    const wave = Math.sin(t * 4 + x) * 5;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 2, groundY - 86);
    ctx.lineTo(x + 30, groundY - 82 + wave * 0.5);
    ctx.lineTo(x + 24, groundY - 46 + wave);
    ctx.lineTo(x + 2, groundY - 54);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'crystal') {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(x + 2, groundY - 18, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(x - 12, groundY);
    ctx.lineTo(x - 4, groundY - 42);
    ctx.lineTo(x + 10, groundY);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 2, groundY);
    ctx.lineTo(x + 14, groundY - 28);
    ctx.lineTo(x + 20, groundY);
    ctx.fill();
  } else if (kind === 'ruin_pillar') {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x - 16, groundY - 110, 32, 110);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 20, groundY - 114, 40, 10);
  } else if (kind === 'tree_arch') {
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(x, groundY, 72, Math.PI, 0);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x - 3, groundY - 44, 6, 44);
    ctx.fillRect(x - 18, groundY - 40, 36, 12);
  }
  ctx.restore();
}

function drawPortal(
  ctx: CanvasRenderingContext2D,
  kind: string,
  x: number,
  y: number,
  label: string,
  active: boolean,
  t: number,
  accent: string,
): void {
  ctx.save();
  if (kind === 'shrine') {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x - 20, y + 36, 40, 24);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 36);
    ctx.lineTo(x, y - 24);
    ctx.lineTo(x + 14, y + 36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = active ? '#38BDF8' : '#94A3B8';
    ctx.globalAlpha = active ? 0.32 : 0.16;
    ctx.beginPath();
    ctx.arc(x, y + 2, 18 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y + 2, 8 + Math.sin(t * 4) * 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'dungeon_entrance') {
    const grad = ctx.createRadialGradient(x, y + 18, 4, x, y + 18, 44);
    grad.addColorStop(0, '#E879F9');
    grad.addColorStop(0.5, 'rgba(124, 58, 237, 0.65)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 28, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F5D0FE';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 22 + Math.sin(t * 5) * 2, 38, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Left / Right Zone Transition Beacon
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.28 + Math.sin(t * 4) * 0.12;
    ctx.fillRect(x - 18, y - 30, 36, 96);
    ctx.globalAlpha = 1;
  }

  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 3;
  ctx.strokeText(label, x, y - 34);
  ctx.fillText(label, x, y - 34);
  ctx.restore();
}

function drawNpc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  cloak: string,
  accent: string,
  npcId: string,
  ow: ReturnType<typeof createDefaultOpenWorldSave>,
  isNight: boolean,
  t: number,
): void {
  const bob = Math.sin(t * 3 + x) * 1.6;
  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(x, y + 58, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak body
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 56);
  ctx.lineTo(x - 10, y + 18 + bob);
  ctx.lineTo(x + 10, y + 18 + bob);
  ctx.lineTo(x + 13, y + 56);
  ctx.closePath();
  ctx.fill();

  // Hood / head
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(x, y + 12 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(x - 4, y + 10 + bob, 3, 3);
  ctx.fillRect(x + 2, y + 10 + bob, 3, 3);

  // Quest indicator (! or ?)
  const npcQuests = OPEN_WORLD_QUESTS.filter((q) => q.giverNpcId === npcId);
  const hasTurnIn = npcQuests.some((q) => ow.quests[q.id]?.status === 'ready_to_turn_in');
  const hasAvailable = npcQuests.some(
    (q) => !ow.quests[q.id] && (!q.nightOnly || isNight),
  );
  if (hasTurnIn || hasAvailable) {
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = hasTurnIn ? '#34D399' : '#FDE047';
    ctx.fillText(hasTurnIn ? '?' : '!', x, y - 16 + Math.sin(t * 6) * 3);
  }

  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 3;
  ctx.strokeText(name, x, y - 2);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(name, x, y - 2);
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: RuntimeOwEnemy, t: number): void {
  ctx.save();
  const cx = e.x + e.w * 0.5;
  const cy = e.y + e.h * 0.5;
  const bob = Math.sin(t * (e.kind === 'flier' ? 8 : 5) + e.homeX * 0.05) * (e.kind === 'flier' ? 5 : 2);
  const topY = e.y + bob;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, e.y + e.h, e.w * 0.52, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boss aura ring
  if (e.isBoss || e.isMiniBoss) {
    ctx.strokeStyle = e.isBoss ? '#F43F5E' : '#F59E0B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + bob * 0.4, e.w * 0.65 + Math.sin(t * 5) * 3, e.h * 0.58, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bodyFill =
    e.hurtTimer > 0
      ? '#FFFFFF'
      : e.chillTimer > 0
        ? '#38BDF8'
        : e.isBoss
          ? '#3B0718'
          : e.nightOnly
            ? '#2E0A4F'
            : e.kind === 'armored'
              ? '#1E293B'
              : '#161336';
  const rimStroke = e.isBoss ? '#F43F5E' : e.nightOnly ? '#E879F9' : e.kind === 'armored' ? '#94A3B8' : '#818CF8';

  // Wing silhouette for fliers
  if (e.kind === 'flier') {
    const flap = Math.sin(t * 14 + e.homeX) * 10;
    ctx.fillStyle = '#312E81';
    ctx.beginPath();
    ctx.moveTo(cx, topY + 18);
    ctx.lineTo(e.x - 16, topY + 4 + flap);
    ctx.lineTo(e.x - 6, topY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, topY + 18);
    ctx.lineTo(e.x + e.w + 16, topY + 4 + flap);
    ctx.lineTo(e.x + e.w + 6, topY + 28);
    ctx.closePath();
    ctx.fill();
  }

  // Tapered jagged shadow cloak silhouette
  ctx.fillStyle = bodyFill;
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(e.x + 4, topY + 14);
  ctx.quadraticCurveTo(cx, topY - 4, e.x + e.w - 4, topY + 14);
  ctx.lineTo(e.x + e.w + 2, e.y + e.h - 2);
  ctx.lineTo(cx + e.w * 0.22, e.y + e.h - 7);
  ctx.lineTo(cx, e.y + e.h);
  ctx.lineTo(cx - e.w * 0.22, e.y + e.h - 7);
  ctx.lineTo(e.x - 2, e.y + e.h - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horns / Crown for Bosses, Elites, and Armored units
  if (e.isBoss || e.isMiniBoss || e.kind === 'elite' || e.kind === 'hunter') {
    ctx.fillStyle = e.isBoss ? '#F43F5E' : '#A78BFA';
    ctx.beginPath();
    ctx.moveTo(cx - e.w * 0.28, topY + 8);
    ctx.lineTo(cx - e.w * 0.44, topY - (e.isBoss ? 14 : 7));
    ctx.lineTo(cx - e.w * 0.1, topY + 4);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + e.w * 0.28, topY + 8);
    ctx.lineTo(cx + e.w * 0.44, topY - (e.isBoss ? 14 : 7));
    ctx.lineTo(cx + e.w * 0.1, topY + 4);
    ctx.fill();
  }

  // Shield plate for armored enemies
  if (e.kind === 'armored') {
    const sx = e.facing === 1 ? e.x + e.w - 4 : e.x - 6;
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.fillRect(sx, topY + 14, 10, e.h - 22);
    ctx.strokeRect(sx, topY + 14, 10, e.h - 22);
  }

  // Bow arc for archers
  if (e.kind === 'archer') {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + e.facing * 12, topY + 22, 11, e.facing === 1 ? -1.1 : Math.PI - 1.1, e.facing === 1 ? 1.1 : Math.PI + 1.1);
    ctx.stroke();
  }

  // Fierce glowing eyes
  const eyeX = e.facing === 1 ? e.x + e.w * 0.56 : e.x + e.w * 0.18;
  ctx.fillStyle = e.isBoss ? '#FDE047' : '#FB7185';
  ctx.fillRect(eyeX, topY + 16, 5, 3.5);
  ctx.fillRect(eyeX + 8, topY + 16, 5, 3.5);

  // HP Bar + Weakness Tag
  const barW = Math.max(42, e.w + 10);
  const bx = cx - barW * 0.5;
  const by = topY - (e.isBoss ? 22 : 14);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(bx, by, barW, 5);
  ctx.fillStyle = e.isBoss ? '#F43F5E' : e.isMiniBoss ? '#F59E0B' : '#EF4444';
  ctx.fillRect(bx, by, barW * (e.hp / e.maxHp), 5);

  const wk = WEAKNESS_ICON[e.weakness];
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = wk.color;
  ctx.fillText(wk.label, cx, by - 4);

  // Finisher execute marker when low HP
  if (e.hp / e.maxHp <= 0.35 || e.staggerTimer > 0.1) {
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy + bob * 0.5, 16 + Math.sin(t * 10) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('EXECUTE [V]', cx, by - 14);
  }

  ctx.restore();
}

function drawPlayerAndMount(ctx: CanvasRenderingContext2D, state: OpenWorldSimState, t: number): void {
  const p = state.player;
  const ow = state.save.openWorld ?? createDefaultOpenWorldSave();
  const skin = SKIN_BY_ID[state.save.selectedSkin] ?? SKIN_BY_ID.lantern_wanderer;
  const armor = ARMOR_BY_ID[ow.equippedArmor];
  const weapon = WEAPON_BY_ID[state.save.equippedWeapon];

  ctx.save();
  if (p.invulnTimer > 0 && Math.floor(t * 20) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  const rideOffsetY = p.mountedId ? -14 : 0;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(p.x + p.w * 0.5, p.y + p.h, p.mountedId ? 24 : 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mount Creature beneath player!
  if (p.mountedId) {
    const mDef = MOUNT_BY_ID[p.mountedId];
    const gallop = Math.abs(p.vx) > 25 ? Math.sin(t * 18) * 5 : 0;
    ctx.fillStyle = mDef.primaryColor;
    ctx.beginPath();
    ctx.roundRect(p.x - 14, p.y + 18, p.w + 28, 20, 8);
    ctx.fill();
    ctx.strokeStyle = mDef.accentColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Head
    const hx = p.facing === 1 ? p.x + p.w + 12 : p.x - 12;
    ctx.fillStyle = mDef.primaryColor;
    ctx.beginPath();
    ctx.arc(hx, p.y + 20, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mDef.accentColor;
    ctx.fillRect(hx + p.facing * 2, p.y + 17, 4, 3);

    // Legs / Wings
    if (p.mountedId === 'phantom_beast') {
      ctx.fillStyle = 'rgba(232, 121, 249, 0.55)';
      ctx.beginPath();
      ctx.moveTo(p.x + 14, p.y + 20);
      ctx.lineTo(p.x - 18, p.y + 4 + Math.sin(t * 10) * 10);
      ctx.lineTo(p.x + 14, p.y + 28);
      ctx.fill();
    } else {
      ctx.fillStyle = mDef.primaryColor;
      ctx.fillRect(p.x - 8 + gallop, p.y + 34, 6, 12);
      ctx.fillRect(p.x + p.w + 2 - gallop, p.y + 34, 6, 12);
    }
  }

  // Warm traveler lantern aura (matches Campaign visual identity)
  const pxCenter = p.x + p.w * 0.5;
  const pyCenter = p.y + 22 + rideOffsetY;
  const lanternHalo = ctx.createRadialGradient(pxCenter, pyCenter, 6, pxCenter, pyCenter, 68);
  lanternHalo.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
  lanternHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = lanternHalo;
  ctx.beginPath();
  ctx.arc(pxCenter, pyCenter, 68, 0, Math.PI * 2);
  ctx.fill();

  const stride = Math.abs(p.vx) > 20 && p.onGround ? Math.sin(t * 14) * 3.5 : 0;
  const breathe = Math.sin(t * 4) * 1;

  // Fluttering traveler scarf behind shoulders
  const scarfWave = Math.sin(t * 10) * 3.5;
  ctx.fillStyle = skin.scarfColor;
  ctx.beginPath();
  ctx.moveTo(pxCenter - p.facing * 4, p.y + 17 + rideOffsetY + breathe);
  ctx.lineTo(pxCenter - p.facing * 22, p.y + 21 + rideOffsetY + scarfWave);
  ctx.lineTo(pxCenter - p.facing * 18, p.y + 27 + rideOffsetY + scarfWave * 0.8);
  ctx.lineTo(pxCenter - p.facing * 3, p.y + 23 + rideOffsetY);
  ctx.closePath();
  ctx.fill();

  // Animated legs when on foot
  if (!p.mountedId) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(pxCenter - 7 + stride, p.y + p.h - 10, 5, 10);
    ctx.fillRect(pxCenter + 2 - stride, p.y + p.h - 10, 5, 10);
  }

  // Tapered illustrated cloak body & equipped armor rim
  ctx.fillStyle = skin.cloakColor;
  ctx.strokeStyle = armor.accentColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pxCenter - 9, p.y + 15 + rideOffsetY + breathe);
  ctx.lineTo(pxCenter + 9, p.y + 15 + rideOffsetY + breathe);
  ctx.lineTo(pxCenter + 13, p.y + p.h - 6 + rideOffsetY);
  ctx.lineTo(pxCenter - 13, p.y + p.h - 6 + rideOffsetY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hood & glowing eyes
  ctx.fillStyle = skin.cloakShade;
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(pxCenter, p.y + 11 + rideOffsetY + breathe, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = skin.eyeGlow;
  const ex = p.facing === 1 ? pxCenter + 2 : pxCenter - 8;
  ctx.fillRect(ex, p.y + 8 + rideOffsetY + breathe, 5, 3);

  // Equipped weapon blade held at the ready
  ctx.save();
  ctx.translate(pxCenter + p.facing * 9, p.y + 24 + rideOffsetY + breathe);
  ctx.rotate(p.facing === 1 ? -0.55 : Math.PI + 0.55);
  ctx.fillStyle = weapon.hiltColor;
  ctx.fillRect(-4, -2, 6, 4);
  ctx.fillStyle = weapon.bladeColor;
  ctx.fillRect(2, -2, 20, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(4, -1, 15, 1.5);
  ctx.restore();

  // Buff aura
  if (p.buffKind) {
    ctx.strokeStyle = p.buffKind === 'attack_boost' ? '#C084FC' : '#FBBF24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x + p.w * 0.5, p.y + 22 + rideOffsetY, 24 + Math.sin(t * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Weapon Slash Arc
  if (p.attackTimer > 0 && p.attackKind !== 'none') {
    const reach = p.attackKind === 'heavy' || p.attackKind === 'finisher' ? 76 : 56;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + 22 + rideOffsetY;
    const arcStart = p.facing === 1 ? -0.9 : Math.PI - 0.85;
    const arcEnd = p.facing === 1 ? 0.85 : Math.PI + 0.9;
    ctx.strokeStyle = weapon.bladeGlow;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = p.attackKind === 'heavy' || p.attackKind === 'finisher' ? 16 : 12;
    ctx.beginPath();
    ctx.arc(cx, cy, reach * 0.72, arcStart, arcEnd);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = p.attackKind === 'finisher' ? '#F43F5E' : weapon.bladeColor;
    ctx.lineWidth = p.attackKind === 'heavy' || p.attackKind === 'finisher' ? 9 : 6;
    ctx.beginPath();
    ctx.arc(cx, cy, reach * 0.72, arcStart, arcEnd);
    ctx.stroke();
  }

  ctx.restore();
}

function drawWeather(
  ctx: CanvasRenderingContext2D,
  weather: string,
  w: number,
  h: number,
  t: number,
  density: number,
): void {
  if (weather === 'clear') return;
  ctx.save();
  if (weather === 'rain' || weather === 'storm') {
    const count = Math.round((weather === 'storm' ? 90 : 55) * density);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = ((i * 83 + t * 240) % (w + 100)) - 50;
      const ry = ((i * 137 + t * 560) % (h + 60)) - 30;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 18);
    }
    ctx.stroke();
  } else if (weather === 'snow') {
    const count = Math.round(52 * density);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    for (let i = 0; i < count; i++) {
      const sx = (i * 97 + Math.sin(t + i) * 35 + w) % w;
      const sy = (i * 71 + t * 55) % h;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'embers') {
    const count = Math.round(42 * density);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.62)';
    for (let i = 0; i < count; i++) {
      const ex = (i * 113 + Math.sin(t * 2 + i) * 28 + w) % w;
      const ey = h - ((i * 89 + t * 48) % h);
      ctx.fillRect(ex, ey, 2.5, 2.5);
    }
  } else if (weather === 'fog') {
    const grad = ctx.createLinearGradient(0, h * 0.65, 0, h);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  }
  ctx.restore();
}
