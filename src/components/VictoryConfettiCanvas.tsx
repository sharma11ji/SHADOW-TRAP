import React, { useEffect, useRef } from 'react';
import type { ParticleDensity } from '../game/types';
import {
  applyPointerImpulse,
  createClickBurstParticles,
  createVictoryParticles,
  VICTORY_MAX_ACTIVE_PARTICLES,
} from '../game/victoryEffects';

export interface VictoryExternalBurst {
  /** Normalized horizontal origin (0..1) */
  x: number;
  /** Normalized vertical origin (0..1) */
  y: number;
  /** Unique monotonically increasing trigger id */
  id: number;
  isHighTier?: boolean;
  count?: number;
}

interface VictoryConfettiCanvasProps {
  stars: number;
  isGrandVictory?: boolean;
  isNewPersonalRecord?: boolean;
  hasWorldReward?: boolean;
  reducedEffects?: boolean;
  particleDensity?: ParticleDensity;
  burstKey?: string | number;
  externalBurst?: VictoryExternalBurst | null;
}

interface ActiveParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  rotationSpeed: number;
  delay: number;
  age: number;
  life: number;
  flutterPhase: number;
  flutterFreq: number;
  color: string;
  gravity: number;
  drag: number;
  kind: 'confetti' | 'spark' | 'star';
}

interface PulseRing {
  x: number;
  y: number;
  age: number;
  life: number;
  startRadius: number;
  maxRadius: number;
  colorPrefix: string;
  maxAlpha: number;
  lineWidth: number;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, radius: number) {
  const inner = radius * 0.34;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export const VictoryConfettiCanvas: React.FC<VictoryConfettiCanvasProps> = ({
  stars,
  isGrandVictory = false,
  isNewPersonalRecord = false,
  hasWorldReward = false,
  reducedEffects = false,
  particleDensity = 'high',
  burstKey = 'victory',
  externalBurst = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spawnBurstRef = useRef<
    ((xNorm: number, yNorm: number, opts?: { isHighTier?: boolean; count?: number }) => void) | null
  >(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedEffects || prefersReduced) {
      spawnBurstRef.current = null;
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isHighTier = stars >= 3 || isGrandVictory || hasWorldReward;
    const accentRingColor = isHighTier ? 'rgba(251, 191, 36,' : 'rgba(56, 189, 248,';

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: ActiveParticle[] = createVictoryParticles({
      stars,
      isGrandVictory,
      isNewPersonalRecord,
      hasWorldReward,
      reducedEffects: false,
      particleDensity,
    }).map((s) => ({
      x: s.originX * width,
      y: s.originY * height,
      vx: s.vx,
      vy: s.vy,
      size: s.size,
      aspect: s.aspect,
      rotation: s.rotation,
      rotationSpeed: s.rotationSpeed,
      delay: s.delay,
      age: 0,
      life: s.life,
      flutterPhase: s.flutterPhase,
      flutterFreq: s.flutterFreq,
      color: s.color,
      gravity: s.gravity,
      drag: s.drag,
      kind: s.kind,
    }));

    const rings: PulseRing[] = [
      {
        x: width * 0.5,
        y: height * 0.48,
        age: 0,
        life: 0.72,
        startRadius: 56,
        maxRadius: Math.min(width, height) * 0.42,
        colorPrefix: accentRingColor,
        maxAlpha: 0.28,
        lineWidth: 4.5,
      },
    ];

    let elapsed = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let running = false;
    let lastPointer: { x: number; y: number; time: number } | null = null;
    let burstSeed = 1337;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // Draw expanding shock-rings (initial entrance + interactive tap pops)
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.age += dt;
        if (ring.age >= ring.life) {
          rings.splice(i, 1);
          continue;
        }
        const t = ring.age / ring.life;
        const eased = 1 - Math.pow(1 - t, 3);
        const radius = ring.startRadius + eased * ring.maxRadius;
        const alpha = (1 - t) * ring.maxAlpha;
        ctx.save();
        ctx.strokeStyle = `${ring.colorPrefix}${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, (1 - t) * ring.lineWidth);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw & advance active particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (p.delay > 0 && elapsed < p.delay) continue;
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }

        const dragFactor = Math.exp(-p.drag * dt);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        const flutter =
          p.kind === 'confetti'
            ? Math.sin(p.age * p.flutterFreq + p.flutterPhase) * 34 * dt
            : 0;
        p.x += p.vx * dt + flutter;
        p.y += p.vy * dt;
        p.rotation += p.rotationSpeed * dt;

        const lifeRatio = p.age / p.life;
        const alpha =
          lifeRatio < 0.12
            ? lifeRatio / 0.12
            : Math.max(0, 1 - Math.pow((lifeRatio - 0.12) / 0.88, 1.45));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.kind === 'confetti') {
          const tumble = Math.cos(p.age * p.flutterFreq * 1.3 + p.flutterPhase);
          ctx.scale(1, Math.max(0.22, Math.abs(tumble)));
          const w = p.size * 1.35;
          const h = p.size * p.aspect;
          ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        } else if (p.kind === 'star') {
          const pulse = 0.78 + 0.25 * Math.sin(p.age * 10 + p.flutterPhase);
          ctx.scale(pulse, pulse);
          drawFourPointStar(ctx, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (1 - lifeRatio * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (particles.length > 0 || rings.length > 0) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        running = false;
        ctx.clearRect(0, 0, width, height);
      }
    };

    const ensureRunning = () => {
      if (running) return;
      running = true;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(frame);
    };

    const spawnBurst = (
      xNorm: number,
      yNorm: number,
      opts?: { isHighTier?: boolean; count?: number },
    ) => {
      burstSeed = (burstSeed + 7919) >>> 0;
      const tierHigh = opts?.isHighTier ?? isHighTier;
      const specs = createClickBurstParticles({
        originX: xNorm,
        originY: yNorm,
        isHighTier: tierHigh,
        reducedEffects: false,
        particleDensity,
        count: opts?.count ?? 22,
        seed: burstSeed,
      });
      for (const s of specs) {
        particles.push({
          x: s.originX * width,
          y: s.originY * height,
          vx: s.vx,
          vy: s.vy,
          size: s.size,
          aspect: s.aspect,
          rotation: s.rotation,
          rotationSpeed: s.rotationSpeed,
          delay: 0,
          age: 0,
          life: s.life,
          flutterPhase: s.flutterPhase,
          flutterFreq: s.flutterFreq,
          color: s.color,
          gravity: s.gravity,
          drag: s.drag,
          kind: s.kind,
        });
      }
      if (particles.length > VICTORY_MAX_ACTIVE_PARTICLES) {
        particles.splice(0, particles.length - VICTORY_MAX_ACTIVE_PARTICLES);
      }
      rings.push({
        x: xNorm * width,
        y: yNorm * height,
        age: 0,
        life: 0.48,
        startRadius: 10,
        maxRadius: 92,
        colorPrefix: tierHigh ? 'rgba(251, 191, 36,' : 'rgba(56, 189, 248,',
        maxAlpha: 0.36,
        lineWidth: 2.8,
      });
      ensureRunning();
    };

    spawnBurstRef.current = spawnBurst;

    // Interactive swirl when player moves mouse or drags finger across the victory screen
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      let vx = 0;
      let vy = 0;
      if (lastPointer) {
        const dt = Math.max(0.008, (now - lastPointer.time) / 1000);
        vx = (e.clientX - lastPointer.x) / dt;
        vy = (e.clientY - lastPointer.y) / dt;
      }
      lastPointer = { x: e.clientX, y: e.clientY, time: now };

      if (particles.length === 0) return;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.delay > 0 && elapsed < p.delay) continue;
        applyPointerImpulse(p, e.clientX, e.clientY, vx, vy, 115, 0.016);
      }
    };

    // Interactive confetti pop when clicking/tapping the backdrop outside modal buttons/card
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, select, [data-victory-card="true"]')) {
        return;
      }
      spawnBurst(e.clientX / Math.max(1, width), e.clientY / Math.max(1, height));
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    ensureRunning();

    return () => {
      spawnBurstRef.current = null;
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [
    stars,
    isGrandVictory,
    isNewPersonalRecord,
    hasWorldReward,
    reducedEffects,
    particleDensity,
    burstKey,
  ]);

  // Trigger localized celebratory burst from parent interactions (e.g., tapping earned stars)
  useEffect(() => {
    if (!externalBurst || reducedEffects) return;
    spawnBurstRef.current?.(externalBurst.x, externalBurst.y, {
      isHighTier: externalBurst.isHighTier,
      count: externalBurst.count,
    });
  }, [externalBurst, reducedEffects]);

  if (reducedEffects) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="victory-particles-canvas"
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
};
