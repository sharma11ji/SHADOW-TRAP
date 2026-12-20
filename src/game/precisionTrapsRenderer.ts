import type { SimulationState } from './types';

/**
 * Minimalist dark-fantasy renderer for v9.0 Precision Platformer systems.
 * Engineered for mobile performance: zero per-frame gradients or shadow blurs,
 * crisp silhouette outlines, subtle observant-player tells, and unmistakable telegraphs.
 */
export function drawPrecisionTrapsAndFloors(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  const prec = sim.precision;
  if (!prec) return;

  const minVisX = camX - 140;
  const maxVisX = camX + viewW + 140;

  ctx.save();

  // 1. Disappearing Floors (crisp rune-etched slabs with flickering warning telegraph)
  for (const df of prec.disappearingFloors) {
    if (df.x + df.w < minVisX || df.x > maxVisX) continue;
    ctx.save();
    if (df.state === 'gone') {
      // Faint dotted ghost outline so player can read the rhythm & plan jumps
      ctx.globalAlpha = 0.24;
      ctx.strokeStyle = '#8B5CF6';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(df.x + 1, df.y + 1, df.w - 2, df.h - 2);
      ctx.setLineDash([]);
    } else {
      const jitterX = df.state === 'warning' ? Math.sin(t * 58) * 2.2 : 0;
      ctx.globalAlpha = df.alpha;
      ctx.fillStyle = df.state === 'warning' ? '#251D3D' : '#181B2C';
      ctx.strokeStyle = df.state === 'warning' ? '#C4B5FD' : '#7C3AED';
      ctx.lineWidth = 2;
      ctx.fillRect(df.x + jitterX, df.y, df.w, df.h);
      ctx.strokeRect(df.x + jitterX, df.y, df.w, df.h);

      // Top rim highlight & center rune diamond
      ctx.fillStyle = df.state === 'warning' ? '#DDD6FE' : '#38BDF8';
      ctx.fillRect(df.x + jitterX + 4, df.y + 2, df.w - 8, 2.5);
      const cx = df.x + jitterX + df.w * 0.5;
      const cy = df.y + df.h * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Fake Safe Zones (blends with stone platforms + subtle observant hairline fracture tell!)
  for (const fz of prec.fakeSafeZones) {
    if (fz.x + fz.w < minVisX || fz.x > maxVisX) continue;
    ctx.save();
    if (fz.state === 'collapsed') {
      // Show revealed bounce spring or spike drop hazard beneath collapsed tile
      if (fz.revealKind === 'bounce_save') {
        const cx = fz.x + fz.w * 0.5;
        ctx.fillStyle = '#1E1B3A';
        ctx.strokeStyle = '#A78BFA';
        ctx.lineWidth = 2;
        ctx.fillRect(cx - 22, fz.y + 8, 44, 10);
        ctx.strokeRect(cx - 22, fz.y + 8, 44, 10);
        // Upward chevron tell
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx - 8, fz.y + 3);
        ctx.lineTo(cx, fz.y - 5);
        ctx.lineTo(cx + 8, fz.y + 3);
        ctx.stroke();
      } else if (fz.revealKind === 'spike_drop' && fz.timer > fz.respawnDelay - 0.85) {
        ctx.fillStyle = '#F43F5E';
        ctx.strokeStyle = '#09090F';
        ctx.lineWidth = 1.6;
        const count = 4;
        const step = (fz.w - 12) / count;
        for (let i = 0; i < count; i++) {
          const sx = fz.x + 6 + i * step;
          ctx.beginPath();
          ctx.moveTo(sx, fz.y + 20);
          ctx.lineTo(sx + step * 0.5, fz.y + 4);
          ctx.lineTo(sx + step, fz.y + 20);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = '#64748B';
        ctx.setLineDash([4, 6]);
        ctx.strokeRect(fz.x + 2, fz.y + 2, fz.w - 4, fz.h - 4);
        ctx.setLineDash([]);
      }
    } else {
      const shake = fz.state === 'cracking' ? Math.sin(t * 68) * 2.8 : 0;
      const sx = fz.x + shake;
      ctx.fillStyle = '#1B2030';
      ctx.strokeStyle = fz.state === 'cracking' ? '#F43F5E' : '#0B0E17';
      ctx.lineWidth = 2;
      ctx.fillRect(sx, fz.y, fz.w, fz.h);
      ctx.strokeRect(sx, fz.y, fz.w, fz.h);

      // Convincing top stone bevel
      ctx.fillStyle = fz.state === 'cracking' ? '#FB7185' : '#334155';
      ctx.fillRect(sx + 2, fz.y + 2, fz.w - 4, 4);

      // Subtle hairline crack tell (faint when disguised, glowing when cracking)
      ctx.strokeStyle = fz.state === 'cracking' ? '#FDE047' : 'rgba(167, 139, 250, 0.36)';
      ctx.lineWidth = fz.state === 'cracking' ? 2 : 1.15;
      ctx.beginPath();
      ctx.moveTo(sx + fz.w * 0.36, fz.y + 3);
      ctx.lineTo(sx + fz.w * 0.45, fz.y + 11);
      ctx.lineTo(sx + fz.w * 0.56, fz.y + 18);
      if (fz.state === 'cracking') {
        ctx.moveTo(sx + fz.w * 0.68, fz.y + 4);
        ctx.lineTo(sx + fz.w * 0.54, fz.y + 14);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Cascade Spike Waves (synchronized sequential floor spikes)
  for (const cs of prec.cascadeSpikes) {
    if (cs.x + cs.w < minVisX || cs.x > maxVisX) continue;
    ctx.save();
    // Flush floor socket plate
    ctx.fillStyle = '#121521';
    ctx.fillRect(cs.x, cs.y + cs.h - 4, cs.w, 5);

    if (cs.state === 'telegraph') {
      // Crisp glowing warning seam & emerging tips
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(cs.x + 2, cs.y + cs.h - 6, cs.w - 4, 3);
      ctx.fillStyle = '#FDE68A';
      for (let k = 0; k < 2; k++) {
        const bx = cs.x + 3 + k * (cs.w * 0.46);
        ctx.beginPath();
        ctx.moveTo(bx, cs.y + cs.h - 3);
        ctx.lineTo(bx + 6, cs.y + cs.h - 10);
        ctx.lineTo(bx + 12, cs.y + cs.h - 3);
        ctx.closePath();
        ctx.fill();
      }
    } else if (cs.state === 'active') {
      ctx.fillStyle = '#F43F5E';
      ctx.strokeStyle = '#09090F';
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 2; k++) {
        const bx = cs.x + 2 + k * (cs.w * 0.48);
        ctx.beginPath();
        ctx.moveTo(bx, cs.y + cs.h);
        ctx.lineTo(bx + cs.w * 0.24, cs.y);
        ctx.lineTo(bx + cs.w * 0.48, cs.y + cs.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 4. Hidden Proximity Traps (subtle seam tell -> glint telegraph -> razor strike)
  for (const ht of prec.hiddenTraps) {
    if (ht.x + ht.w < minVisX || ht.x > maxVisX) continue;
    ctx.save();
    const cx = ht.x + ht.w * 0.5;

    if (ht.kind === 'ceiling_dart') {
      // Concealed ceiling vent housing
      ctx.fillStyle = '#141724';
      ctx.strokeStyle = ht.state === 'telegraph' ? '#FDE047' : '#334155';
      ctx.lineWidth = 1.6;
      ctx.fillRect(ht.x + 8, ht.y, ht.w - 16, 12);
      ctx.strokeRect(ht.x + 8, ht.y, ht.w - 16, 12);

      if (ht.state === 'telegraph') {
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(cx, ht.y + 12, 5 + Math.sin(t * 40) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (ht.state === 'sprung') {
        // Sharp falling shadow dart
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#09090F';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ht.projX, ht.projY + 12);
        ctx.lineTo(ht.projX - 6, ht.projY - 8);
        ctx.lineTo(ht.projX + 6, ht.projY - 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Floor pop_spikes or shadow_snap
      const baseY = ht.y + ht.h;
      // Subtle observant-player seam tell even when dormant
      ctx.fillStyle = ht.state === 'telegraph' ? '#FDE047' : 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(ht.x + 4, baseY - 3, ht.w - 8, 3);

      if (ht.state === 'telegraph') {
        // Bright crisp exclamation glint above concealed seam
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, baseY - 7);
        ctx.lineTo(cx, baseY - 15);
        ctx.lineTo(cx + 7, baseY - 7);
        ctx.stroke();
      } else if (ht.state === 'sprung') {
        ctx.fillStyle = ht.kind === 'shadow_snap' ? '#A855F7' : '#FB7185';
        ctx.strokeStyle = '#09090F';
        ctx.lineWidth = 1.8;
        const spikes = 3;
        const sw = ht.w / spikes;
        for (let s = 0; s < spikes; s++) {
          const sx = ht.x + s * sw;
          ctx.beginPath();
          ctx.moveTo(sx, baseY);
          ctx.lineTo(sx + sw * 0.5, ht.y - 2);
          ctx.lineTo(sx + sw, baseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // 5. Dynamic Reactive Obstacles
  for (const ro of prec.reactiveObstacles) {
    if (ro.x + ro.w < minVisX - 80 || ro.x > maxVisX + 80) continue;
    ctx.save();

    if (ro.kind === 'tracking_crusher') {
      const jitterX = ro.state === 'telegraph' ? Math.sin(t * 72) * 3 : 0;
      const cx = ro.x + jitterX + ro.w * 0.5;
      // Vertical chain rail to ceiling
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, Math.max(0, ro.baseY - 64));
      ctx.lineTo(cx, ro.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Heavy obsidian stone crusher block
      ctx.fillStyle = '#151828';
      ctx.strokeStyle = ro.state === 'telegraph' || ro.state === 'active' ? '#F43F5E' : '#475569';
      ctx.lineWidth = 2.2;
      ctx.fillRect(ro.x + jitterX, ro.y, ro.w, ro.h);
      ctx.strokeRect(ro.x + jitterX, ro.y, ro.w, ro.h);

      // Glowing tracking eye slit
      ctx.fillStyle =
        ro.state === 'telegraph' ? '#FDE047' : ro.state === 'active' ? '#F43F5E' : '#8B5CF6';
      ctx.fillRect(ro.x + jitterX + 12, ro.y + ro.h * 0.42, ro.w - 24, 5);

      // Bottom teeth
      ctx.fillStyle = '#94A3B8';
      for (let i = 0; i < 3; i++) {
        const tx = ro.x + jitterX + 6 + i * 14;
        ctx.beginPath();
        ctx.moveTo(tx, ro.y + ro.h);
        ctx.lineTo(tx + 6, ro.y + ro.h + 7);
        ctx.lineTo(tx + 12, ro.y + ro.h);
        ctx.closePath();
        ctx.fill();
      }
    } else if (ro.kind === 'jump_shifter') {
      // Faint guide rail showing A <-> B jump-reactive travel path
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ro.baseX + ro.w * 0.5, ro.baseY + ro.h * 0.5);
      ctx.lineTo(ro.targetX + ro.w * 0.5, ro.targetY + ro.h * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Shifting rune platform body
      ctx.fillStyle = ro.toggled ? '#18243A' : '#1D1834';
      ctx.strokeStyle = ro.toggled ? '#38BDF8' : '#A78BFA';
      ctx.lineWidth = 2.2;
      ctx.fillRect(ro.x, ro.y, ro.w, ro.h);
      ctx.strokeRect(ro.x, ro.y, ro.w, ro.h);

      // Upward jump-reactive chevron emblem
      const cx = ro.x + ro.w * 0.5;
      const cy = ro.y + ro.h * 0.55;
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + 2);
      ctx.lineTo(cx, cy - 4);
      ctx.lineTo(cx + 6, cy + 2);
      ctx.stroke();
    } else if (ro.kind === 'proximity_saw') {
      // Horizontal rail track
      const span = ro.maxDropY;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ro.baseX - span + ro.w * 0.5, ro.baseY + ro.h * 0.5);
      ctx.lineTo(ro.baseX + span + ro.w * 0.5, ro.baseY + ro.h * 0.5);
      ctx.stroke();

      // Spinning kinetic sawblade
      const cx = ro.x + ro.w * 0.5;
      const cy = ro.y + ro.h * 0.5;
      const rad = ro.w * 0.5;
      ctx.translate(cx, cy);
      ctx.rotate(ro.angle);
      ctx.fillStyle = ro.state === 'active' ? '#F43F5E' : '#94A3B8';
      ctx.strokeStyle = '#09090F';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      const teeth = 8;
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? rad + 3 : rad * 0.65;
        const vx = Math.cos(a) * r;
        const vy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing hub core
      ctx.fillStyle = ro.state === 'active' ? '#FDE047' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (ro.kind === 'sweep_laser') {
      const cx = ro.x + ro.w * 0.5;
      // Emitter cap
      ctx.fillStyle = '#171B2C';
      ctx.strokeStyle = ro.state === 'active' ? '#38BDF8' : '#475569';
      ctx.lineWidth = 2;
      ctx.fillRect(ro.x + 2, ro.y - 6, ro.w - 4, 12);
      ctx.strokeRect(ro.x + 2, ro.y - 6, ro.w - 4, 12);

      if (ro.state === 'telegraph') {
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(cx, ro.y + 6);
        ctx.lineTo(cx, ro.y + ro.h);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (ro.state === 'active') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.fillRect(cx - 7, ro.y + 6, 14, ro.h - 6);
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(cx - 2.5, ro.y + 6, 5, ro.h - 6);
      }
    }
    ctx.restore();
  }

  // 6. Surprise Ending Visuals (exit approach twist)
  const se = prec.surpriseEnding;
  if (se && se.x + se.w >= minVisX && se.x <= maxVisX && se.state !== 'done') {
    ctx.save();
    if (se.kind === 'false_ledge_bounce') {
      ctx.fillStyle = se.state === 'active' ? '#7C3AED' : '#262040';
      ctx.strokeStyle = se.state === 'telegraph' ? '#FDE047' : '#A78BFA';
      ctx.lineWidth = 2;
      ctx.fillRect(se.x, se.y + 8, se.w, 12);
      ctx.strokeRect(se.x, se.y + 8, se.w, 12);
    } else if (se.kind === 'gate_guard_wave' && (se.state === 'telegraph' || se.state === 'active')) {
      const baseY = se.y + se.h;
      if (se.state === 'telegraph') {
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(se.x + 4, baseY - 4, se.w - 8, 4);
      } else {
        ctx.fillStyle = '#F43F5E';
        ctx.strokeStyle = '#09090F';
        ctx.lineWidth = 1.6;
        const count = 4;
        const sw = se.w / count;
        for (let i = 0; i < count; i++) {
          const sx = se.x + i * sw;
          ctx.beginPath();
          ctx.moveTo(sx, baseY);
          ctx.lineTo(sx + sw * 0.5, se.y);
          ctx.lineTo(sx + sw, baseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (se.kind === 'clutch_crusher' && (se.state === 'telegraph' || se.state === 'active')) {
      const jx = se.state === 'telegraph' ? Math.sin(t * 70) * 3 : 0;
      ctx.fillStyle = '#181A2C';
      ctx.strokeStyle = se.state === 'telegraph' ? '#FDE047' : '#F43F5E';
      ctx.lineWidth = 2.2;
      ctx.fillRect(se.x + jx, se.y, se.w, se.h);
      ctx.strokeRect(se.x + jx, se.y, se.w, se.h);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(se.x + jx + 12, se.y + 18, se.w - 24, 5);
    }
    ctx.restore();
  }

  // 7. Satisfying Victory Completion Flourish (expanding twin geometric rings + starlight rays)
  if (sim.player.animState === 'ascending') {
    const p = sim.player;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    const prog = Math.max(0, Math.min(1, 1 - p.animTimer / 0.88));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - prog * 0.75);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 3 * (1 - prog * 0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, 22 + prog * 115, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 12 + prog * 78, 0, Math.PI * 2);
    ctx.stroke();

    // 6 crisp rotating geometric starlight rays
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const ang = prog * 2.2 + (i * Math.PI) / 3;
      const r0 = 18 + prog * 24;
      const r1 = 36 + prog * 68;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}
