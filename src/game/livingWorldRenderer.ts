import type { LivingTree, SimulationState } from './types';

function drawSingleTree(
  ctx: CanvasRenderingContext2D,
  tree: LivingTree,
  windForce: number,
  t: number,
  worldId: SimulationState['level']['worldId'],
): void {
  const sway =
    Math.sin(t * (1.35 + windForce * 1.45) + tree.swayPhase) * (6 + windForce * 14) +
    windForce * 8;
  const baseX = tree.x;
  const baseY = tree.y;
  const topX = baseX + sway;
  const topY = baseY - tree.height;
  const trunkW = tree.layer === 0 ? 14 : 10;

  ctx.save();
  ctx.globalAlpha = tree.layer === 0 ? 0.44 : 0.62;

  if (tree.variant === 'crystal_spire') {
    // Underground glowing crystal formation
    ctx.fillStyle = tree.layer === 0 ? '#164E63' : '#0E7490';
    ctx.beginPath();
    ctx.moveTo(baseX - trunkW * 1.2, baseY);
    ctx.lineTo(baseX - trunkW * 0.6, topY + tree.height * 0.25);
    ctx.lineTo(baseX + sway * 0.15, topY);
    ctx.lineTo(baseX + trunkW * 0.9, topY + tree.height * 0.35);
    ctx.lineTo(baseX + trunkW * 1.2, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(125, 211, 252, 0.26)';
    ctx.beginPath();
    ctx.moveTo(baseX + sway * 0.15, topY);
    ctx.lineTo(baseX + trunkW * 0.45, topY + tree.height * 0.4);
    ctx.lineTo(baseX, baseY - 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // Curved wind-bent trunk
  ctx.strokeStyle =
    worldId === 'shadow'
      ? '#1A0B26'
      : worldId === 'castle'
        ? '#171C28'
        : worldId === 'city'
          ? '#1E242E'
          : '#111B18';
  ctx.lineWidth = trunkW;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + sway * 0.35, baseY - tree.height * 0.55, topX, topY + 26);
  ctx.stroke();

  if (tree.variant === 'forest') {
    const r = tree.crownRadius;
    const canopyDark = tree.layer === 0 ? '#0B241E' : '#10342A';
    const canopyMid = tree.layer === 0 ? '#144034' : '#185343';
    const leafTip = '#2DD4BF';
    ctx.fillStyle = canopyDark;
    ctx.beginPath();
    ctx.arc(topX - r * 0.42, topY + 26, r * 0.66, 0, Math.PI * 2);
    ctx.arc(topX + r * 0.44, topY + 28, r * 0.62, 0, Math.PI * 2);
    ctx.arc(topX + sway * 0.14, topY + 8, r * 0.78, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = canopyMid;
    ctx.beginPath();
    ctx.arc(topX + sway * 0.2, topY + 4, r * 0.58, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = leafTip;
    ctx.globalAlpha = tree.layer === 0 ? 0.08 : 0.14;
    ctx.beginPath();
    ctx.arc(topX + sway * 0.25 - r * 0.1, topY - 4, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  } else if (tree.variant === 'pine') {
    // Haunted Castle / Mountain layered pine boughs
    const tiers = 3;
    ctx.fillStyle = tree.layer === 0 ? '#151E2E' : '#1E293B';
    for (let i = 0; i < tiers; i++) {
      const tierY = topY + 18 + i * 32;
      const w = tree.crownRadius * (0.55 + i * 0.28);
      const localSway = sway * (1 - i * 0.2);
      ctx.beginPath();
      ctx.moveTo(baseX + localSway, tierY - 26);
      ctx.lineTo(baseX + localSway - w, tierY + 18);
      ctx.lineTo(baseX + localSway + w, tierY + 18);
      ctx.closePath();
      ctx.fill();
    }
  } else if (tree.variant === 'dead_oak') {
    // Abandoned City gnarled silhouettes
    ctx.lineWidth = Math.max(3, trunkW * 0.45);
    ctx.beginPath();
    ctx.moveTo(topX, topY + 34);
    ctx.lineTo(topX - 28 + sway * 0.2, topY + 6);
    ctx.moveTo(topX, topY + 44);
    ctx.lineTo(topX + 30 + sway * 0.25, topY + 14);
    ctx.stroke();
  } else {
    // Shadow World ethereal void branches + glowing fruit
    ctx.strokeStyle = '#3B0764';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(topX, topY + 26);
    ctx.quadraticCurveTo(topX - 26, topY + 6, topX - 38 + sway * 0.25, topY - 6);
    ctx.moveTo(topX, topY + 26);
    ctx.quadraticCurveTo(topX + 26, topY + 8, topX + 36 + sway * 0.25, topY - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(232, 121, 249, 0.35)';
    ctx.beginPath();
    ctx.arc(topX, topY + 4, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawLivingWorldBackdrop(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  const lw = sim.livingWorld;
  if (!lw) return;
  const isLow = sim.graphicsQuality === 'low';
  const minX = camX - 180;
  const maxX = camX + viewW + 180;

  // 1. Drifting Parallax Clouds (seamless single-contour puffs, skip on low quality)
  if (!isLow) {
    ctx.save();
    for (const c of lw.clouds) {
      const parallaxX = c.x - camX * (c.layer === 0 ? 0.22 : 0.1) + camX;
      if (parallaxX + c.w < minX || parallaxX - c.w > maxX) continue;
      ctx.globalAlpha = c.alpha * 0.65 * (1 - lw.lighting.ambientDarkness * 0.4);
      ctx.fillStyle =
        lw.worldId === 'shadow'
          ? '#4C1D95'
          : lw.worldId === 'castle'
            ? '#94A3B8'
            : '#CBD5E1';
      const hw = c.w * 0.5;
      const hh = c.h * 0.5;
      ctx.beginPath();
      ctx.moveTo(parallaxX - hw, c.y + hh * 0.35);
      ctx.quadraticCurveTo(parallaxX - hw * 0.9, c.y - hh * 0.35, parallaxX - hw * 0.42, c.y - hh * 0.38);
      ctx.quadraticCurveTo(parallaxX - hw * 0.12, c.y - hh * 1.1, parallaxX + hw * 0.18, c.y - hh * 0.65);
      ctx.quadraticCurveTo(parallaxX + hw * 0.68, c.y - hh * 0.72, parallaxX + hw, c.y + hh * 0.25);
      ctx.quadraticCurveTo(parallaxX + hw * 0.4, c.y + hh * 0.52, parallaxX - hw, c.y + hh * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Animated Waterfalls cascading from upper cliff heights into the water line
  if (!isLow && lw.waterfalls.length > 0) {
    ctx.save();
    for (const wf of lw.waterfalls) {
      if (wf.x + wf.width * 2 < minX || wf.x - wf.width * 2 > maxX) continue;
      const startY = 0;
      const h = wf.bottomY - startY;

      // Soft recessed water veil
      ctx.fillStyle = 'rgba(103, 232, 249, 0.14)';
      ctx.fillRect(wf.x - wf.width * 0.45, startY, wf.width * 0.9, h);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
      ctx.fillRect(wf.x - wf.width * 0.24, startY + 60, wf.width * 0.48, h - 60);

      // Animated cascading foam ribbons
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.34)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let s = 0; s < 3; s++) {
        const sx = wf.x - wf.width * 0.26 + s * (wf.width * 0.26);
        const offset = (t * 175 + wf.phase * 40 + s * 82) % Math.max(80, h);
        ctx.moveTo(sx, startY + offset);
        ctx.lineTo(sx, Math.min(wf.bottomY, startY + offset + 48));
      }
      ctx.stroke();

      // Base mist puff at waterline
      const mistPulse = Math.sin(t * 5 + wf.phase) * 5;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      ctx.beginPath();
      ctx.ellipse(wf.x, wf.bottomY - 4, wf.width * 0.95 + mistPulse, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Wind-Swaying Background Trees & Regional Spires
  const treeStep = isLow ? 2 : 1;
  for (let i = 0; i < lw.trees.length; i += treeStep) {
    const tree = lw.trees[i];
    if (tree.x + 120 < minX || tree.x - 120 > maxX) continue;
    drawSingleTree(ctx, tree, lw.weather.windForce, t, lw.worldId);
  }

  // 4. Flying Birds / Cave Bats / Shadow Wisps
  ctx.save();
  for (const cr of lw.creatures) {
    if (!cr.active || cr.kind === 'firefly') continue;
    if (cr.x < minX || cr.x > maxX) continue;
    const flap = Math.sin(cr.phase) * cr.size * 0.72;
    ctx.save();
    ctx.translate(cr.x, cr.y);
    if (cr.kind === 'wisp') {
      ctx.fillStyle = 'rgba(232, 121, 249, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, cr.size * 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5D0FE';
      ctx.beginPath();
      ctx.arc(0, 0, cr.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = cr.color;
      ctx.lineWidth = cr.kind === 'bat' ? 2.1 : 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-cr.size, flap);
      ctx.quadraticCurveTo(-cr.size * 0.4, -Math.abs(flap) - 2, 0, 0);
      ctx.quadraticCurveTo(cr.size * 0.4, -Math.abs(flap) - 2, cr.size, flap);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawLivingWorldMidground(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  const lw = sim.livingWorld;
  if (!lw) return;
  const minX = camX - 100;
  const maxX = camX + viewW + 100;
  const isLow = sim.graphicsQuality === 'low';

  // 1. Swaying Grass Tufts along Platform Tops
  ctx.save();
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  const grassStep = isLow ? 2 : 1;
  for (let i = 0; i < lw.grassTufts.length; i += grassStep) {
    const gt = lw.grassTufts[i];
    if (gt.x < minX || gt.x > maxX) continue;
    ctx.strokeStyle = gt.tint;
    ctx.beginPath();
    for (let b = 0; b < gt.blades; b++) {
      const bx = gt.x + (b - 1) * 3.5;
      const tipX = bx + gt.bend * gt.height * 0.62 + (b - 1) * 2.2;
      const tipY = gt.y - gt.height * (b === 1 ? 1.05 : 0.82);
      ctx.moveTo(bx, gt.y + 1);
      ctx.quadraticCurveTo(bx + gt.bend * 2.5, gt.y - gt.height * 0.5, tipX, tipY);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 2. Interactive Reactive Foliage / Banners / Glowing Crystal Clusters
  ctx.save();
  for (const fol of lw.foliage) {
    if (fol.x + fol.w < minX || fol.x > maxX) continue;
    const baseX = fol.x + fol.w * 0.5;
    const baseY = fol.y + fol.h;
    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(fol.bend * 0.42);
    if (fol.kind === 'fern' || fol.kind === 'vine') {
      ctx.strokeStyle = fol.color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(i * 10, -16, i * 16, -26 - (i === 0 ? 6 : 0));
        ctx.stroke();
      }
      ctx.fillStyle = fol.kind === 'vine' ? '#F0ABFC' : '#6EE7B7';
      ctx.beginPath();
      ctx.arc(0, -30, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (fol.kind === 'crystal_cluster') {
      ctx.fillStyle = '#0284C7';
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-7, -22);
      ctx.lineTo(-1, -6);
      ctx.lineTo(2, -30);
      ctx.lineTo(9, -8);
      ctx.lineTo(11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Torn Banner fluttering in wind
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.fillStyle = fol.color;
      ctx.beginPath();
      ctx.moveTo(0, -33);
      ctx.lineTo(15 + fol.bend * 6, -26);
      ctx.lineTo(12 + fol.bend * 8, -11);
      ctx.lineTo(0, -15);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // 3. Interactive Torches (Unlit Brazier vs Crackling Flame)
  ctx.save();
  for (const torch of lw.torches) {
    if (torch.x < minX || torch.x > maxX) continue;
    const x = torch.x;
    const y = torch.y;

    // Iron stand & bowl
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 30);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#070B10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 32);
    ctx.lineTo(x + 9, y - 32);
    ctx.lineTo(x + 6, y - 24);
    ctx.lineTo(x - 6, y - 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (torch.lit) {
      const flick = Math.sin(torch.flickerPhase) * 2.4;
      const windLean = lw.weather.windForce * 5.5;
      // Soft halo behind flame
      ctx.fillStyle = 'rgba(251, 146, 60, 0.22)';
      ctx.beginPath();
      ctx.arc(x + windLean * 0.3, y - 39, 18 + flick * 0.8, 0, Math.PI * 2);
      ctx.fill();

      // Outer orange flame
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 32);
      ctx.quadraticCurveTo(x - 7, y - 42, x + windLean, y - 49 - flick);
      ctx.quadraticCurveTo(x + 8, y - 42, x + 6, y - 32);
      ctx.closePath();
      ctx.fill();

      // Inner bright core
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 32);
      ctx.quadraticCurveTo(x, y - 40, x + windLean * 0.6, y - 43 - flick * 0.6);
      ctx.quadraticCurveTo(x + 3, y - 38, x + 3, y - 32);
      ctx.closePath();
      ctx.fill();
    } else {
      // Unlit embers + subtle interactive gleam
      const pulse = 0.45 + 0.35 * Math.sin(t * 4 + torch.x * 0.05);
      ctx.fillStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y - 33, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Interactive Moving Drawbridges
  ctx.save();
  for (const br of lw.movingBridges) {
    if (br.x + br.w < minX || br.x - 40 > maxX) continue;
    // Anchor winch post on left edge
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#070B10';
    ctx.lineWidth = 2;
    ctx.fillRect(br.x - 8, br.y - 28, 12, 34);
    ctx.strokeRect(br.x - 8, br.y - 28, 12, 34);

    // Status rune on winch
    ctx.fillStyle = br.extended ? '#38BDF8' : '#F59E0B';
    ctx.beginPath();
    ctx.arc(br.x - 2, br.y - 18, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Extended plank deck
    const drawW = Math.max(12, br.w * br.extendProgress);
    if (br.extendProgress > 0.02) {
      ctx.fillStyle = '#5C3D2E';
      ctx.strokeStyle = '#0A0F14';
      ctx.lineWidth = 2;
      ctx.fillRect(br.x, br.y, drawW, br.h);
      ctx.strokeRect(br.x, br.y, drawW, br.h);

      // Timber planks & iron trim
      ctx.fillStyle = '#7C533D';
      ctx.fillRect(br.x + 2, br.y + 2, Math.max(0, drawW - 4), 4);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(br.x - 2, br.y - 22);
      ctx.lineTo(br.x + drawW * 0.72, br.y + 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 5. Expanding Water Ripples
  ctx.save();
  for (const rip of lw.waterRipples) {
    if (!rip.active) continue;
    if (rip.x + rip.radius < minX || rip.x - rip.radius > maxX) continue;
    const alpha = Math.max(0, rip.life / Math.max(0.01, rip.maxLife)) * 0.62;
    ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(rip.x, rip.y + 2, rip.radius, Math.max(2.5, rip.radius * 0.24), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLivingWorldLightingAndWeather(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  width: number,
  height: number,
  camX: number,
  camY: number,
  scale: number,
  t: number,
): void {
  const lw = sim.livingWorld;
  if (!lw) return;
  const isLow = sim.graphicsQuality === 'low';
  const w = lw.weather;
  const light = lw.lighting;

  ctx.save();

  // 1. Dynamic Day/Night Atmospheric Tint (clamped so playfield remains crisp!)
  ctx.fillStyle = light.skyTint;
  ctx.fillRect(0, 0, width, height);

  if (light.ambientDarkness > 0.08) {
    const darkness = light.ambientDarkness * (isLow ? 0.55 : 0.72);
    ctx.fillStyle = `rgba(6, 8, 18, ${darkness.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Dynamic Light Pools (Torches, Glowing Crystals, Player Lantern & Magic Glow — fast source-over rings)
  if (!isLow) {
    ctx.save();

    const drawGlow = (wx: number, wy: number, radius: number, colorRgb: string, alpha: number) => {
      const sx = (wx - camX) * scale;
      const sy = (wy - camY) * scale;
      const sr = radius * scale;
      if (sx + sr < 0 || sx - sr > width || sy + sr < 0 || sy - sr > height) return;
      ctx.fillStyle = `rgba(${colorRgb}, ${(alpha * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${colorRgb}, ${(alpha * 0.58).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 0.52, 0, Math.PI * 2);
      ctx.fill();
    };

    // Player lantern & ability glow
    const p = sim.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.45;
    if (p.transformed) {
      drawGlow(pcx, pcy, 150, '217, 70, 239', 0.22);
    } else {
      drawGlow(pcx + p.facing * 12, pcy, 108, '251, 191, 36', 0.13);
    }

    // Lit interactive torches
    for (const torch of lw.torches) {
      if (!torch.lit) continue;
      const pulse = Math.sin(torch.flickerPhase) * 8;
      drawGlow(torch.x, torch.y - 36, torch.radius * 0.85 + pulse, '251, 146, 60', 0.22);
    }

    // Underground / Crystal light clusters
    for (const fol of lw.foliage) {
      if (fol.kind !== 'crystal_cluster') continue;
      drawGlow(fol.x + fol.w * 0.5, fol.y + 12, 82, '56, 189, 248', 0.15);
    }

    ctx.restore();
  }

  // 3. Twinkling Night Fireflies (visible at dusk/night or underground)
  if (light.fireflyFactor > 0.08) {
    ctx.save();
    for (const cr of lw.creatures) {
      if (!cr.active || cr.kind !== 'firefly') continue;
      const sx = (cr.x - camX) * scale;
      const sy = (cr.y - camY) * scale;
      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;
      const twinkle = (0.35 + 0.65 * Math.sin(cr.phase)) * light.fireflyFactor;
      ctx.globalAlpha = twinkle * 0.45;
      ctx.fillStyle = cr.color;
      ctx.beginPath();
      ctx.arc(sx, sy, cr.size * 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(sx, sy, cr.size * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Drifting Leaves / Snowflakes / Embers (pooled)
  ctx.save();
  for (const lf of lw.leaves) {
    if (!lf.active) continue;
    const sx = (lf.x - camX) * scale;
    const sy = (lf.y - camY) * scale;
    if (sx < -16 || sx > width + 16 || sy < -16 || sy > height + 16) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(lf.rot);
    if (lf.kind === 'snow') {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, lf.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    } else if (lf.kind === 'ember') {
      ctx.fillStyle = lf.color;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, lf.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = lf.color;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(0, 0, lf.size, lf.size * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // 5. Dynamic Weather Overlay (Rain, Wind, Snow, Fog, Ash, Lightning)
  if (!isLow || sim.lightningFlash > 0.02) {
    // Wind-slanted Rain (Light / Normal / Heavy / Storm — organic hash-scattered drops)
    if (w.rainIntensity > 0.06 && !isLow) {
      const maxDrops = sim.graphicsQuality === 'high' ? 68 : 34;
      const count = Math.round(maxDrops * w.rainIntensity);
      const slant = 6 + w.windForce * 14;
      const dropLen = 15 + w.rainIntensity * 12;
      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.18 + w.rainIntensity * 0.22).toFixed(2)})`;
      ctx.lineWidth = w.rainIntensity > 0.75 ? 1.5 : 1.15;
      ctx.beginPath();
      const spanW = width + 140;
      const spanH = height + 90;
      for (let i = 0; i < count; i++) {
        const hx = Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
        const hy = Math.abs(Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1;
        const speedJit = 0.85 + (i % 4) * 0.1;
        const rx =
          (((hx * spanW - t * (190 + w.windForce * 170) * speedJit) % spanW) + spanW) % spanW - 70;
        const ry =
          (((hy * spanH + t * (470 + w.rainIntensity * 220) * speedJit) % spanH) + spanH) % spanH - 45;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - slant, ry + dropLen);
      }
      ctx.stroke();
    }

    // Gentle Snowfall (organic hash-scattered drifting flakes)
    if (w.snowIntensity > 0.08 && !isLow) {
      const count = Math.round((sim.graphicsQuality === 'high' ? 48 : 24) * w.snowIntensity);
      ctx.fillStyle = `rgba(241, 245, 249, ${(0.35 + w.snowIntensity * 0.35).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const hx = Math.abs(Math.sin(i * 93.7 + 41.3) * 43758.5453) % 1;
        const hy = Math.abs(Math.sin(i * 211.9 + 73.1) * 43758.5453) % 1;
        const sx =
          (((hx * width + Math.sin(t * 1.4 + i) * 28 + t * (28 + w.windForce * 42)) % width) + width) %
          width;
        const sy = (((hy * height + t * (55 + (i % 4) * 14)) % height) + height) % height;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wind Gust Ribbons when wind is strong
    if (w.windForce > 0.65 && !isLow) {
      ctx.strokeStyle = `rgba(226, 232, 240, ${((w.windForce - 0.55) * 0.22).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const wx =
          (((i * 310 + t * (340 + w.windForce * 180)) % (width + 260)) + (width + 260)) %
            (width + 260) -
          130;
        const wy = ((i * 137 + 90) % (height - 140)) + 70;
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 42, wy - 7, wx + 88, wy + 2);
      }
      ctx.stroke();
    }

    // Subtle Atmospheric Ground Fog (keeps upper & gameplay plane crisp!)
    if (w.fogDensity > 0.2 && !isLow) {
      const fogAlpha = Math.min(0.18, (w.fogDensity - 0.15) * 0.22);
      const fGrad = ctx.createLinearGradient(0, height * 0.52, 0, height);
      fGrad.addColorStop(0, 'rgba(203, 213, 225, 0)');
      fGrad.addColorStop(1, `rgba(203, 213, 225, ${fogAlpha.toFixed(3)})`);
      ctx.fillStyle = fGrad;
      ctx.fillRect(0, height * 0.52, width, height * 0.48);
    }

    // Thunderstorm Lightning Flash + distant silhouette bolt
    if (sim.lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(224, 242, 254, ${(sim.lightningFlash * 0.3).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
      if (sim.lightningFlash > 0.48 && !isLow) {
        const bx = width * 0.72;
        ctx.strokeStyle = `rgba(240, 249, 255, ${(sim.lightningFlash * 0.8).toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx - 22, height * 0.18);
        ctx.lineTo(bx + 12, height * 0.34);
        ctx.lineTo(bx - 16, height * 0.52);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

export function drawCinematicOverlay(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  width: number,
  height: number,
): void {
  const cin = sim.livingWorld?.cinematic;
  if (!cin || !cin.active) return;

  const elapsed = cin.duration - cin.timer;
  const fadeIn = Math.min(1, elapsed / 0.32);
  const fadeOut = Math.min(1, cin.timer / 0.38);
  const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
  const barH = Math.round(Math.min(68, height * 0.105) * alpha);

  ctx.save();
  // Sleek top & bottom cinema letterbox bars
  ctx.fillStyle = 'rgba(5, 7, 13, 0.88)';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);

  // Subtle accent hairline on inner letterbox edge
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = cin.accentColor;
  ctx.fillRect(0, barH - 1, width, 1);
  ctx.fillRect(0, height - barH, width, 1);

  // Minimalist dark-fantasy title card at bottom letterbox center
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${width < 640 ? 14 : 18}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(cin.title, width * 0.5, height - barH * 0.62);

  if (cin.subtitle) {
    ctx.font = `500 ${width < 640 ? 10 : 12}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
    ctx.fillText(cin.subtitle, width * 0.5, height - barH * 0.28);
  }

  // Ultra-subtle skip whisper on right of bottom bar
  if (cin.skippable) {
    ctx.textAlign = 'right';
    ctx.font = `600 10px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.fillText('SKIP', width - 22, height - barH * 0.5);
  }

  ctx.restore();
}
