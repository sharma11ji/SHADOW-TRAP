import type { SimulationState } from './types';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawV7ShadowZones(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  if (!sim.shadowZones || sim.shadowZones.length === 0) return;

  for (const sz of sim.shadowZones) {
    if (sz.x + sz.w < camX - 60 || sz.x > camX + viewW + 60) continue;
    const playerInside =
      Boolean(sim.player.isHiddenInShadow) &&
      sim.player.x + sim.player.w * 0.5 >= sz.x &&
      sim.player.x + sim.player.w * 0.5 <= sz.x + sz.w &&
      sim.player.y + sim.player.h * 0.5 >= sz.y &&
      sim.player.y + sim.player.h * 0.5 <= sz.y + sz.h;

    ctx.save();
    // Dark shadow veil alcove
    const grad = ctx.createLinearGradient(sz.x, sz.y, sz.x, sz.y + sz.h);
    grad.addColorStop(0, playerInside ? 'rgba(46, 16, 101, 0.72)' : 'rgba(15, 11, 34, 0.62)');
    grad.addColorStop(1, playerInside ? 'rgba(17, 12, 42, 0.85)' : 'rgba(9, 8, 22, 0.76)');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(sz.x, sz.y + sz.h);
    ctx.lineTo(sz.x, sz.y + 18);
    ctx.quadraticCurveTo(sz.x + sz.w * 0.5, sz.y - 6, sz.x + sz.w, sz.y + 18);
    ctx.lineTo(sz.x + sz.w, sz.y + sz.h);
    ctx.closePath();
    ctx.fill();

    // Subtle arched violet outline
    ctx.strokeStyle = playerInside ? 'rgba(167, 139, 250, 0.75)' : 'rgba(124, 58, 237, 0.32)';
    ctx.lineWidth = playerInside ? 2.2 : 1.5;
    ctx.stroke();

    // Drifting shadow wisps (low-cost, zero shadowBlur)
    ctx.fillStyle = playerInside ? 'rgba(196, 181, 253, 0.45)' : 'rgba(139, 92, 246, 0.25)';
    for (let i = 0; i < 3; i++) {
      const phase = t * 1.4 + i * 2.1 + sz.x * 0.01;
      const wx = sz.x + 14 + ((i + 0.5) / 3) * (sz.w - 28) + Math.sin(phase) * 5;
      const wy = sz.y + sz.h - 10 - (((t * 22 + i * 28) % (sz.h - 18)));
      ctx.beginPath();
      ctx.arc(wx, wy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle stealth eye emblem at apex when player is hidden inside
    if (playerInside) {
      const cx = sz.x + sz.w * 0.5;
      const ey = sz.y - 10;
      ctx.strokeStyle = '#C4B5FD';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 10, ey);
      ctx.quadraticCurveTo(cx, ey - 7, cx + 10, ey);
      ctx.quadraticCurveTo(cx, ey + 7, cx - 10, ey);
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(cx, ey, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawV7WorldObjects(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  // 1. Pressure Plates
  for (const plate of sim.pressurePlates) {
    if (plate.x + plate.w < camX - 60 || plate.x > camX + viewW + 60) continue;
    const dep = plate.depressProgress * 5;
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#070B10';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, plate.x - 2, plate.y + 4, plate.w + 4, 8, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = plate.pressed ? '#10B981' : '#64748B';
    drawRoundedRect(ctx, plate.x + 2, plate.y - 2 + dep, plate.w - 4, 7 - dep * 0.4, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. Pushable Stone Blocks
  for (const blk of sim.pushBlocks) {
    if (blk.x + blk.w < camX - 60 || blk.x > camX + viewW + 60) continue;
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090D12';
    ctx.lineWidth = 2.4;
    drawRoundedRect(ctx, blk.x, blk.y, blk.w, blk.h, 4);
    ctx.fill();
    ctx.stroke();

    // Inner stone bevel & rune chevrons
    ctx.fillStyle = '#475569';
    ctx.fillRect(blk.x + 4, blk.y + 4, blk.w - 8, 6);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    const cx = blk.x + blk.w * 0.5;
    const cy = blk.y + blk.h * 0.56;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 4);
    ctx.lineTo(cx - 12, cy);
    ctx.lineTo(cx - 8, cy + 4);
    ctx.moveTo(cx + 8, cy - 4);
    ctx.lineTo(cx + 12, cy);
    ctx.lineTo(cx + 8, cy + 4);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Interactive Levers
  for (const lv of sim.levers) {
    if (lv.x + 36 < camX - 60 || lv.x > camX + viewW + 60) continue;
    const cx = lv.x + 14;
    const by = lv.y + 30;
    const angle = lv.pulled ? 0.52 : -0.52;
    ctx.save();
    // Base pedestal
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#090D12';
    ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, lv.x, by - 9, 28, 9, 3);
    ctx.fill();
    ctx.stroke();

    // Pivoting handle
    ctx.translate(cx, by - 8);
    ctx.rotate(angle);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -22);
    ctx.stroke();

    ctx.fillStyle = lv.pulled ? '#34D399' : '#F59E0B';
    ctx.strokeStyle = '#090D12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -24, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 4. Symbol Combination Pillars (I, II, III)
  const SYMBOLS = ['I', 'II', 'III', 'IV'];
  for (const sp of sim.symbolPillars) {
    if (sp.x + 40 < camX - 60 || sp.x > camX + viewW + 60) continue;
    ctx.save();
    const isErr = sp.flashErrorTimer > 0;
    ctx.fillStyle = isErr ? '#7F1D1D' : sp.activated ? '#2E1065' : '#1E293B';
    ctx.strokeStyle = isErr ? '#FB7185' : sp.activated ? '#A78BFA' : '#090D12';
    ctx.lineWidth = 2.2;
    drawRoundedRect(ctx, sp.x, sp.y, 32, 46, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isErr ? '#FECDD3' : sp.activated ? '#38BDF8' : '#E2E8F0';
    ctx.font = '700 13px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(SYMBOLS[sp.symbolIndex % SYMBOLS.length], sp.x + 16, sp.y + 23);
    ctx.restore();
  }

  // 5. Light Reflection Beams & Nodes
  if (sim.lightBeams.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const seg of sim.lightBeams) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const ln of sim.lightNodes) {
    if (ln.x + 30 < camX - 80 || ln.x - 30 > camX + viewW + 80) continue;
    ctx.save();
    if (ln.kind === 'emitter') {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#090D12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ln.x, ln.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(ln.x, ln.y, 6.5 + Math.sin(t * 6) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (ln.kind === 'mirror') {
      // Base mount
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#090D12';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ln.x, ln.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Reflective crystal blade angled by angleDeg
      ctx.translate(ln.x, ln.y);
      ctx.rotate((ln.angleDeg * Math.PI) / 180);
      ctx.fillStyle = ln.energized ? '#7DD3FC' : '#94A3B8';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, -15, -3.5, 30, 7, 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Receptor orb
      ctx.fillStyle = ln.energized ? 'rgba(253, 224, 71, 0.3)' : 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(ln.x, ln.y, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ln.energized ? '#FDE047' : '#1E293B';
      ctx.strokeStyle = ln.energized ? '#FEF9C3' : '#38BDF8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ln.x, ln.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Interactive Sliding Doors (key / switch / timed / puzzle)
  for (const door of sim.doors) {
    if (door.x + door.w < camX - 60 || door.x > camX + viewW + 60) continue;
    const closedH = Math.max(8, door.h * (1 - door.openProgress));
    ctx.save();
    // Door frame cap at top
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#070B10';
    ctx.lineWidth = 2;
    ctx.fillRect(door.x - 4, door.y - 6, door.w + 8, 8);
    ctx.strokeRect(door.x - 4, door.y - 6, door.w + 8, 8);

    // Sliding iron gate panel
    if (door.openProgress < 0.96) {
      ctx.fillStyle = door.kind === 'timed' ? '#312E81' : '#1E1B4B';
      ctx.strokeStyle = door.open ? '#34D399' : door.kind === 'timed' ? '#F59E0B' : '#7C3AED';
      ctx.lineWidth = 2.2;
      drawRoundedRect(ctx, door.x, door.y, door.w, closedH, 3);
      ctx.fill();
      ctx.stroke();

      // Glowing horizontal rune slits
      ctx.fillStyle = door.kind === 'timed' ? 'rgba(245, 158, 11, 0.55)' : 'rgba(167, 139, 250, 0.5)';
      for (let ry = door.y + 12; ry < door.y + closedH - 10; ry += 16) {
        ctx.fillRect(door.x + 5, ry, door.w - 10, 4);
      }
    }

    // Countdown arc above open timed doors
    if (door.kind === 'timed' && door.open && door.durationSec && door.remainingSec > 0) {
      const ratio = Math.max(0, Math.min(1, door.remainingSec / door.durationSec));
      const cx = door.x + door.w * 0.5;
      const cy = door.y - 16;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ratio > 0.3 ? '#38BDF8' : '#FB7185';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawV7NoiseAndOverlays(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  // 1. Expanding Sound / Noise Pulses
  if (sim.noisePulses && sim.noisePulses.length > 0) {
    ctx.save();
    for (const np of sim.noisePulses) {
      if (!np.active) continue;
      const progress = 1 - np.life / Math.max(0.01, np.maxLife);
      const r = 14 + (np.radius * 0.65) * progress;
      const alpha = (1 - progress) * 0.35;
      ctx.strokeStyle = `rgba(148, 163, 184, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(np.x, np.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Enemy Vision Cones, Stealth Detection Indicators (?, !), and Optional Mini-Boss Bars
  for (const e of sim.enemies) {
    if (e.dead) continue;
    if (e.x + 60 < camX - 80 || e.x - 60 > camX + viewW + 80) continue;

    const ex = e.x + 18;
    const ey = e.y + 14;
    const alertness = e.alertness ?? 0;

    // Subtle directional vision wedge for stealth-aware ground guards when patrolling/searching
    if (
      (e.state === 'patrol' || e.state === 'search') &&
      (e.kind === 'prowler' || e.kind === 'hunter' || e.kind === 'guardian' || e.kind === 'elite_warrior')
    ) {
      const range = Math.min(200, (e.visionRange ?? 240) * 0.68);
      ctx.save();
      ctx.fillStyle =
        alertness > 20 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(139, 92, 246, 0.08)';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + e.facing * range, ey - 32);
      ctx.lineTo(ex + e.facing * range, ey + 28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Diegetic Detection Indicator (? / !)
    if (alertness > 12 || e.state === 'search') {
      const isAlerted = e.state === 'chase' || e.state === 'attack' || alertness >= 95;
      ctx.save();
      ctx.font = '800 15px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isAlerted ? '#FB7185' : '#FBBF24';
      ctx.fillText(isAlerted ? '!' : '?', ex, e.y - (e.isMiniBoss ? 26 : 12));
      ctx.restore();
    }

    // Optional Mini-Boss Crown & Compact In-World HP Bar
    if (e.isMiniBoss) {
      const hpRatio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      const barW = 54;
      const barX = ex - barW * 0.5;
      const barY = e.y - 16;
      ctx.save();
      ctx.fillStyle = 'rgba(9, 9, 15, 0.82)';
      drawRoundedRect(ctx, barX - 1, barY - 1, barW + 2, 7, 3);
      ctx.fill();
      ctx.fillStyle = '#A855F7';
      drawRoundedRect(ctx, barX, barY, barW * hpRatio, 5, 2);
      ctx.fill();

      if (e.miniBossName) {
        ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#E9D5FF';
        ctx.fillText(e.miniBossName, ex, barY - 5);
      }
      ctx.restore();
    }
  }

  // 3. Boss Tactical Guard Shield & Stunned Stars
  const b = sim.boss;
  if (b && b.state !== 'defeated') {
    const bcx = b.x + b.w * 0.5;
    const bcy = b.y + b.h * 0.5;
    if (b.state === 'guard') {
      ctx.save();
      const shieldX = bcx + b.facing * (b.w * 0.55);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(shieldX, bcy, b.h * 0.48, b.facing === 1 ? -1.1 : Math.PI - 1.1, b.facing === 1 ? 1.1 : Math.PI + 1.1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();
    } else if (b.state === 'stunned') {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const ang = t * 5.2 + (i * Math.PI * 2) / 3;
        const sx = bcx + Math.cos(ang) * 26;
        const sy = b.y - 12 + Math.sin(ang) * 6;
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 4. Player Stealth Cloak Rim when hidden inside a Shadow Zone
  if (sim.player.isHiddenInShadow) {
    const p = sim.player;
    ctx.save();
    ctx.strokeStyle = `rgba(167, 139, 250, ${(0.42 + Math.sin(t * 5) * 0.15).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    drawRoundedRect(ctx, p.x - 4, p.y - 4, p.w + 8, p.h + 8, 8);
    ctx.stroke();
    ctx.restore();
  }
}
