import type { SimulationState } from './types';

/**
 * Lightweight dark-fantasy renderer for v10 Special Challenge Levels,
 * Boss-Style Trap Encounters, and new mechanics (Temporary Checkpoints,
 * Moving Shadow Obstacles, Reversing Platforms, Invisible Obstacles, Fake Exits).
 * Zero per-frame gradients or shadowBlur for locked 60fps on Android & mobile.
 */
export function drawSpecialChallengesWorld(
  ctx: CanvasRenderingContext2D,
  sim: SimulationState,
  camX: number,
  viewW: number,
  t: number,
): void {
  const sc = sim.specialChallenge;
  if (!sc) return;

  const minVisX = camX - 160;
  const maxVisX = camX + viewW + 160;

  ctx.save();

  // 1. Dynamic Environment Shift ambient pulse (minimalist, zero clutter)
  if (sc.envShift.enabled) {
    if (sc.envShift.isWarning) {
      ctx.save();
      ctx.globalAlpha = 0.08 + Math.abs(Math.sin(t * 22)) * 0.1;
      ctx.fillStyle = sc.envShift.phase === 0 ? '#38BDF8' : '#8B5CF6';
      ctx.fillRect(camX, 0, viewW, sim.level.height);
      ctx.restore();
    } else if (sc.envShift.phase === 1) {
      ctx.save();
      ctx.globalAlpha = 0.06;
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(camX, 0, viewW, sim.level.height);
      ctx.restore();
    }
  }

  // 2. Sonar Echo Reveal Ring (for Invisible Labyrinth & Mirage Warden)
  if (sc.sonarRadius > 0 && sc.invisibleObstacles.length > 0) {
    const px = sim.player.x + sim.player.w * 0.5;
    const py = sim.player.y + sim.player.h * 0.5;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.42 * (1 - sc.sonarRadius / 520));
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, sc.sonarRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Reversing Platforms (with live rail track & directional flip chevrons)
  for (const rp of sc.reversingPlatforms) {
    if (rp.x + rp.w < minVisX - 120 || rp.x > maxVisX + 120) continue;
    ctx.save();
    // Subtle rail track
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(rp.minX + rp.w * 0.5, rp.minY + rp.h * 0.5);
    ctx.lineTo(rp.maxX + rp.w * 0.5, rp.maxY + rp.h * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    // Platform slab
    ctx.fillStyle = '#182236';
    ctx.strokeStyle = rp.reverseOnStep ? '#38BDF8' : '#A78BFA';
    ctx.lineWidth = 2.2;
    ctx.fillRect(rp.x, rp.y, rp.w, rp.h);
    ctx.strokeRect(rp.x, rp.y, rp.w, rp.h);

    // Direction arrow chevron inside platform
    const cx = rp.x + rp.w * 0.5;
    const cy = rp.y + rp.h * 0.5;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (rp.axis === 'x') {
      const d = rp.dir;
      ctx.moveTo(cx - 5 * d, cy - 4);
      ctx.lineTo(cx + 4 * d, cy);
      ctx.lineTo(cx - 5 * d, cy + 4);
    } else {
      const d = rp.dir;
      ctx.moveTo(cx - 5, cy - 3 * d);
      ctx.lineTo(cx, cy + 4 * d);
      ctx.lineTo(cx + 5, cy - 3 * d);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 4. Invisible & Temporary Obstacles
  for (const inv of sc.invisibleObstacles) {
    if (inv.x + inv.w < minVisX || inv.x > maxVisX) continue;
    if (inv.revealAlpha <= 0.04) continue;
    ctx.save();
    ctx.globalAlpha = inv.revealAlpha;
    if (inv.kind === 'platform') {
      ctx.fillStyle = '#192338';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.fillRect(inv.x, inv.y, inv.w, inv.h);
      ctx.strokeRect(inv.x, inv.y, inv.w, inv.h);
      ctx.fillStyle = '#7DD3FC';
      ctx.fillRect(inv.x + 6, inv.y + 3, inv.w - 12, 2.5);
    } else {
      // Phantom Spike Block
      ctx.fillStyle = '#2A1226';
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2;
      ctx.fillRect(inv.x, inv.y, inv.w, inv.h);
      ctx.strokeRect(inv.x, inv.y, inv.w, inv.h);
      ctx.fillStyle = '#FB7185';
      const cx = inv.x + inv.w * 0.5;
      const cy = inv.y + inv.h * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 7);
      ctx.lineTo(cx + 7, cy);
      ctx.lineTo(cx, cy + 7);
      ctx.lineTo(cx - 7, cy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Temporary Checkpoints (Hourglass Rune Beacon + Live Radial Countdown Ring)
  for (const tc of sc.temporaryCheckpoints) {
    if (tc.x < minVisX || tc.x > maxVisX) continue;
    ctx.save();
    const baseY = tc.y;
    // Pedestal stem
    ctx.fillStyle = tc.expired ? '#1E2433' : '#262140';
    ctx.strokeStyle = tc.active ? '#C4B5FD' : tc.expired ? '#475569' : '#7C3AED';
    ctx.lineWidth = 2;
    ctx.fillRect(tc.x - 5, baseY - 38, 10, 38);
    ctx.strokeRect(tc.x - 5, baseY - 38, 10, 38);

    // Floating crystal hourglass diamond
    const cy = baseY - 46 + (tc.expired ? 4 : Math.sin(t * 4) * 3);
    ctx.fillStyle = tc.active ? '#38BDF8' : tc.expired ? '#475569' : '#A78BFA';
    ctx.beginPath();
    ctx.moveTo(tc.x, cy - 10);
    ctx.lineTo(tc.x + 8, cy);
    ctx.lineTo(tc.x, cy + 10);
    ctx.lineTo(tc.x - 8, cy);
    ctx.closePath();
    ctx.fill();

    // Live radial countdown arc while temporary checkpoint is active
    if (tc.active && tc.durationSec > 0) {
      const frac = Math.max(0, Math.min(1, tc.remainingSec / tc.durationSec));
      ctx.strokeStyle = frac < 0.28 ? '#F43F5E' : '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tc.x, cy, 18, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Moving Shadow Obstacles (Umbral Pillars, Curtains, Orbiting Shadow Orbs)
  for (const mso of sc.movingShadowObstacles) {
    if (!mso.active || mso.x + mso.w < minVisX || mso.x > maxVisX) continue;
    ctx.save();
    if (mso.kind === 'shadow_orb_ring') {
      const cx = mso.x + mso.w * 0.5;
      const cy = mso.y + mso.h * 0.5;
      ctx.fillStyle = '#09090F';
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, mso.w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#0B0A16';
      ctx.strokeStyle = mso.kind === 'shadow_curtain' ? '#C084FC' : '#7C3AED';
      ctx.lineWidth = 2.2;
      ctx.fillRect(mso.x, mso.y, mso.w, mso.h);
      ctx.strokeRect(mso.x, mso.y, mso.w, mso.h);
      // Inner razor crimson core streak
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(mso.x + mso.w * 0.5 - 2, mso.y + 8, 4, mso.h - 16);
    }
    ctx.restore();
  }

  // 7. Fake Exits (Mirage Gate with subtle violet glitch tell -> dissolves into ambush!)
  for (const fe of sc.fakeExits) {
    if (fe.x + fe.w < minVisX || fe.x > maxVisX) continue;
    ctx.save();
    if (!fe.triggered || fe.dissolveTimer > 0) {
      const alpha = fe.triggered ? Math.max(0, fe.dissolveTimer / 0.7) : 0.92;
      const jitter = !fe.triggered && Math.sin(t * 17) > 0.92 ? 2 : 0;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#141126';
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 2.5;
      ctx.fillRect(fe.x + jitter, fe.y, fe.w, fe.h);
      ctx.strokeRect(fe.x + jitter, fe.y, fe.w, fe.h);

      // Inner portal glow + subtle inverted diamond tell for observant players
      ctx.fillStyle = 'rgba(168, 85, 247, 0.25)';
      ctx.fillRect(fe.x + 10 + jitter, fe.y + 12, fe.w - 20, fe.h - 14);
      const cx = fe.x + fe.w * 0.5 + jitter;
      const cy = fe.y + fe.h * 0.46;
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 12);
      ctx.lineTo(cx + 10, cy);
      ctx.lineTo(cx, cy + 12);
      ctx.lineTo(cx - 10, cy);
      ctx.closePath();
      ctx.stroke();
    }

    // Telegraph or active Fake Exit Ambush spikes
    if (fe.triggered && fe.ambushTimer > 0) {
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(fe.x + 6, fe.y + fe.h - 5, fe.w - 12, 5);
    } else if (fe.ambushActive) {
      ctx.fillStyle = '#F43F5E';
      ctx.strokeStyle = '#09090F';
      ctx.lineWidth = 1.6;
      const count = 4;
      const sw = fe.w / count;
      for (let i = 0; i < count; i++) {
        const sx = fe.x + i * sw;
        ctx.beginPath();
        ctx.moveTo(sx, fe.y + fe.h);
        ctx.lineTo(sx + sw * 0.5, fe.y + fe.h - 24);
        ctx.lineTo(sx + sw, fe.y + fe.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 8. Boss-Style Trap Encounter Core, Seals & Pattern Hazards
  const boss = sc.trapBoss;
  if (boss) {
    // 8a. Floating Geometric Boss Core in upper center of arena
    if (!boss.defeated) {
      ctx.save();
      const bx = boss.coreX;
      const by = boss.coreY + Math.sin(t * 2.4) * 6;
      const accent =
        boss.id === 'boss_clockwork_reaper'
          ? '#38BDF8'
          : boss.id === 'boss_mirage_warden'
            ? '#C084FC'
            : boss.id === 'boss_obsidian_weaver'
              ? '#F43F5E'
              : '#FDE047';

      // Outer rotating geometric halo
      ctx.translate(bx, by);
      ctx.rotate(boss.pulseAngle * 0.5);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-28, -28, 56, 56);

      ctx.rotate(-boss.pulseAngle);
      ctx.fillStyle = '#0E101D';
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(24, 0);
      ctx.lineTo(0, 24);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing Boss Eye Core
      ctx.fillStyle = boss.phase === 3 ? '#F43F5E' : accent;
      ctx.beginPath();
      ctx.arc(0, 0, 7 + Math.sin(t * 8) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Phase Seal pips right beneath core (diegetic boss health — zero HUD clutter!)
      ctx.save();
      for (let i = 0; i < boss.sealsRequired; i++) {
        const sx = boss.coreX - 24 + i * 24;
        const sy = boss.coreY + 46;
        const broken = i < boss.sealsActivated;
        ctx.fillStyle = broken ? '#1E2436' : '#38BDF8';
        ctx.strokeStyle = broken ? '#475569' : '#BAE6FD';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8b. Interactive Arena Seals (touch to shatter a boss phase!)
    for (const seal of boss.seals) {
      if (!seal.visible || seal.activated) continue;
      ctx.save();
      const bob = Math.sin(t * 5) * 4;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(seal.x, seal.y + bob, 19 + Math.sin(t * 8) * 2.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#7C3AED';
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seal.x, seal.y + bob - 11);
      ctx.lineTo(seal.x + 11, seal.y + bob);
      ctx.lineTo(seal.x, seal.y + bob + 11);
      ctx.lineTo(seal.x - 11, seal.y + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 8c. Trap Boss Hazards (clear telegraphs -> lethal active -> fade)
    for (const hz of boss.hazards) {
      ctx.save();
      if (hz.state === 'telegraph') {
        const pulse = 0.45 + Math.abs(Math.sin(t * 28)) * 0.45;
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 6]);
        if (hz.kind === 'crusher') {
          // Vertical drop lane sightline + hovering block outline
          ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
          ctx.beginPath();
          ctx.moveTo(hz.x + hz.w * 0.5, hz.y + hz.h);
          ctx.lineTo(hz.x + hz.w * 0.5, 624);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
          ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
          ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
        }
        ctx.setLineDash([]);
      } else {
        ctx.globalAlpha = hz.state === 'fade' ? Math.max(0, hz.timer / 0.16) : 1;
        if (hz.kind === 'beam_v' || hz.kind === 'beam_h') {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
          ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
          ctx.fillStyle = '#FFE4E6';
          if (hz.kind === 'beam_v') {
            ctx.fillRect(hz.x + hz.w * 0.5 - 4, hz.y, 8, hz.h);
          } else {
            ctx.fillRect(hz.x, hz.y + hz.h * 0.5 - 4, hz.w, 8);
          }
        } else if (hz.kind === 'crusher') {
          ctx.fillStyle = '#151828';
          ctx.strokeStyle = '#F43F5E';
          ctx.lineWidth = 2.4;
          ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
          ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
          ctx.fillStyle = '#F43F5E';
          ctx.fillRect(hz.x + 12, hz.y + hz.h * 0.42, hz.w - 24, 5);
        } else if (hz.kind === 'shadow_wall') {
          ctx.fillStyle = '#09090F';
          ctx.strokeStyle = '#A855F7';
          ctx.lineWidth = 2.4;
          ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
          ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
          ctx.fillStyle = '#F43F5E';
          ctx.fillRect(hz.x + hz.w * 0.5 - 3, hz.y + 8, 6, hz.h - 16);
        } else if (hz.kind === 'floor_wave') {
          ctx.fillStyle = '#F43F5E';
          ctx.strokeStyle = '#09090F';
          ctx.lineWidth = 1.6;
          const count = Math.max(4, Math.floor(hz.w / 24));
          const sw = hz.w / count;
          for (let i = 0; i < count; i++) {
            const sx = hz.x + i * sw;
            ctx.beginPath();
            ctx.moveTo(sx, hz.y + hz.h);
            ctx.lineTo(sx + sw * 0.5, hz.y);
            ctx.lineTo(sx + sw, hz.y + hz.h);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  // 9. Diegetic Survival Countdown Ring above Exit Gate (when Countdown Crucible is active)
  if (sc.survivalTargetSec !== null && !sc.survivalCleared) {
    const g = sim.level.exitGate;
    const gx = g.x + g.w * 0.5;
    const gy = g.y - 34;
    const rem = Math.max(0, sc.survivalTargetSec - sc.survivalElapsedSec);
    const frac = Math.max(0, Math.min(1, sc.survivalElapsedSec / sc.survivalTargetSec));
    ctx.save();
    ctx.fillStyle = 'rgba(12, 14, 24, 0.85)';
    ctx.beginPath();
    ctx.arc(gx, gy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, gy, 24, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
    ctx.stroke();
    ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`${rem.toFixed(0)}s`, gx, gy);
    ctx.restore();
  }

  ctx.restore();
}
