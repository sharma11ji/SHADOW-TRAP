import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../game/audio';
import { WORLD_BY_ID } from '../game/constants';
import { REGION_BY_ID } from '../game/openWorldData';
import {
  buildOpenWorldHudSnapshot,
  createEmptyOpenWorldInput,
  createOpenWorldSimulation,
  enterDungeon,
  exitDungeonToOverworld,
  fastTravelToShrine,
  refreshSimulationFromSave,
  spawnRandomWorldEvent,
  stepOpenWorldSimulation,
  type OpenWorldInput,
  type OpenWorldSimState,
} from '../game/openWorldEngine';
import { renderOpenWorldFrame } from '../game/openWorldRenderer';
import type {
  DungeonDef,
  EndingId,
  NpcDef,
  OpenWorldHudSnapshot,
  WorldEventKind,
} from '../game/openWorldTypes';
import type { RoomPlayerState } from '../game/onlineTypes';
import type { SaveData } from '../game/types';

export interface OpenWorldCanvasHandle {
  fastTravel: (shrineId: string) => { success: boolean; reason?: string };
  enterDungeonById: (dungeonId: string) => boolean;
  exitDungeon: () => void;
  triggerAction: (action: keyof OpenWorldInput) => void;
  setHoldInput: (key: 'left' | 'right' | 'down' | 'jumpHeld', active: boolean) => void;
  triggerWorldEvent: (kind?: WorldEventKind) => void;
  advanceTimeHours: (hours: number) => void;
}

interface OpenWorldCanvasProps {
  save: SaveData;
  paused: boolean;
  initialZoneId?: string;
  initialDungeonId?: string | null;
  remotePlayers?: RoomPlayerState[];
  onLocalStateBroadcast?: (x: number, y: number, vx: number, vy: number, facing: 1 | -1, anim: string) => void;
  onSaveChanged: (nextSave: SaveData) => void;
  onHudUpdate: (hud: OpenWorldHudSnapshot) => void;
  onOpenNpc: (npc: NpcDef) => void;
  onEndingTriggered: (endingId: EndingId) => void;
  onDungeonCleared?: (dungeon: DungeonDef) => void;
  canvasHandleRef: React.MutableRefObject<OpenWorldCanvasHandle | null>;
}

export const OpenWorldCanvas: React.FC<OpenWorldCanvasProps> = ({
  save,
  paused,
  initialZoneId,
  initialDungeonId = null,
  remotePlayers = [],
  onLocalStateBroadcast,
  onSaveChanged,
  onHudUpdate,
  onOpenNpc,
  onEndingTriggered,
  onDungeonCleared,
  canvasHandleRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<OpenWorldSimState | null>(null);
  const pausedRef = useRef(paused);
  const remotePlayersRef = useRef(remotePlayers);
  const callbacksRef = useRef({
    onSaveChanged,
    onHudUpdate,
    onOpenNpc,
    onEndingTriggered,
    onDungeonCleared,
    onLocalStateBroadcast,
  });
  const holdRef = useRef({ left: false, right: false, up: false, down: false, jumpHeld: false });
  const pulseQueueRef = useRef<Array<keyof OpenWorldInput>>([]);

  pausedRef.current = paused;
  remotePlayersRef.current = remotePlayers;
  callbacksRef.current = {
    onSaveChanged,
    onHudUpdate,
    onOpenNpc,
    onEndingTriggered,
    onDungeonCleared,
    onLocalStateBroadcast,
  };

  // Kick rAF loop whenever paused state toggles
  useEffect(() => {
    mountRef.current?.dispatchEvent(new Event('shadowtrap-ow-kick'));
  }, [paused]);

  // Keep sim synced when React updates save (from crafting, NPC dialogue, equipment)
  useEffect(() => {
    if (simRef.current) {
      refreshSimulationFromSave(simRef.current, save);
      mountRef.current?.dispatchEvent(new Event('shadowtrap-ow-kick'));
    }
  }, [save]);

  useEffect(() => {
    const mount = mountRef.current;
    const canvas = canvasRef.current;
    if (!mount || !canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const sim = createOpenWorldSimulation(
      save,
      {
        onSaveChanged: (s) => callbacksRef.current.onSaveChanged(s),
        onOpenNpc: (n) => callbacksRef.current.onOpenNpc(n),
        onEndingTriggered: (e) => callbacksRef.current.onEndingTriggered(e),
        onDungeonCleared: (d) => callbacksRef.current.onDungeonCleared?.(d),
      },
      { zoneId: initialZoneId, dungeonId: initialDungeonId },
    );
    simRef.current = sim;

    // Start matching regional music
    const reg = REGION_BY_ID[sim.zone.regionId];
    soundEngine.setWorld(reg.worldThemeId, false);
    soundEngine.startMusic(reg.worldThemeId, false);

    let viewW = Math.max(320, mount.clientWidth || window.innerWidth);
    let viewH = Math.max(240, mount.clientHeight || window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, sim.save.graphicsQuality === 'low' ? 1 : 1.5);

    const resizeCanvas = () => {
      viewW = Math.max(320, mount.clientWidth || window.innerWidth);
      viewH = Math.max(240, mount.clientHeight || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, sim.save.graphicsQuality === 'low' ? 1 : 1.5);
      const targetW = Math.round(viewW * dpr);
      const targetH = Math.round(viewH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderOpenWorldFrame(ctx, sim, viewW, viewH, remotePlayersRef.current);
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(mount);

    canvasHandleRef.current = {
      fastTravel: (shrineId) => fastTravelToShrine(sim, shrineId),
      enterDungeonById: (dungeonId) => enterDungeon(sim, dungeonId),
      exitDungeon: () => exitDungeonToOverworld(sim),
      triggerAction: (action) => {
        pulseQueueRef.current.push(action);
      },
      setHoldInput: (key, active) => {
        holdRef.current[key] = active;
      },
      triggerWorldEvent: (kind) => {
        spawnRandomWorldEvent(sim, kind);
      },
      advanceTimeHours: (hours) => {
        if (sim.save.openWorld) {
          sim.save.openWorld.worldTimeSec = (sim.save.openWorld.worldTimeSec + hours * 10 + 240) % 240;
          callbacksRef.current.onSaveChanged({ ...sim.save, openWorld: { ...sim.save.openWorld } });
        }
      },
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') holdRef.current.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') holdRef.current.right = true;
      if (code === 'ArrowDown' || code === 'KeyS') holdRef.current.down = true;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        if (!e.repeat) pulseQueueRef.current.push('jumpPressed');
        holdRef.current.jumpHeld = true;
      }
      if (!e.repeat) {
        if (code === 'KeyJ' || code === 'KeyZ') pulseQueueRef.current.push('attackPressed');
        if (code === 'KeyL' || code === 'KeyX') pulseQueueRef.current.push('heavyPressed');
        if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') pulseQueueRef.current.push('dashPressed');
        if (code === 'KeyR') pulseQueueRef.current.push('magicPressed');
        if (code === 'KeyV') pulseQueueRef.current.push('finisherPressed');
        if (code === 'KeyE') pulseQueueRef.current.push('interactPressed');
        if (code === 'KeyM') pulseQueueRef.current.push('mountPressed');
        if (code === 'KeyQ' || code === 'Tab') {
          e.preventDefault();
          pulseQueueRef.current.push('weaponCyclePressed');
        }
        if (code === 'KeyT') pulseQueueRef.current.push('spellCyclePressed');
        if (code === 'Digit1') pulseQueueRef.current.push('potionHpPressed');
        if (code === 'Digit2') pulseQueueRef.current.push('potionManaPressed');
        if (code === 'Digit3') pulseQueueRef.current.push('potionBuffPressed');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') holdRef.current.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') holdRef.current.right = false;
      if (code === 'ArrowDown' || code === 'KeyS') holdRef.current.down = false;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') holdRef.current.jumpHeld = false;
    };

    const clearHoldInputs = () => {
      holdRef.current = { left: false, right: false, up: false, down: false, jumpHeld: false };
      pulseQueueRef.current = [];
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearHoldInputs();
        accumulator = 0;
      } else {
        lastTime = performance.now();
        accumulator = 0;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearHoldInputs);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let alive = true;
    let isRunningLoop = false;
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    const FIXED_DT = 1 / 60;
    const MAX_SUBSTEPS = 4;
    let hudAccum = 0;
    let syncAccum = 0;
    let frameCount = 0;
    let perfWindowStart = lastTime;
    let maxFrameMs = 0;
    let lastWorldTheme = reg.worldThemeId;

    const loop = (now: number) => {
      isRunningLoop = false;
      if (!alive) return;
      const frameMs = Math.max(0.5, now - lastTime);
      const dt = Math.min(0.05, frameMs / 1000);
      lastTime = now;

      if (pausedRef.current) {
        accumulator = 0;
        // Draw one clean paused frame and stop rAF completely until unpaused
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderOpenWorldFrame(ctx, sim, viewW, viewH, remotePlayersRef.current);
        return;
      }

      // Rolling FPS telemetry (exposed only to window for verification measurements, never rendered in UI)
      frameCount++;
      if (frameMs > maxFrameMs) maxFrameMs = frameMs;
      if (now - perfWindowStart >= 1000) {
        const fps = Math.round((frameCount * 1000) / (now - perfWindowStart));
        (window as unknown as Record<string, unknown>).__SHADOW_TRAP_PERF__ = {
          fps,
          avgFrameMs: Number(((now - perfWindowStart) / Math.max(1, frameCount)).toFixed(2)),
          maxFrameMs: Number(maxFrameMs.toFixed(2)),
          zoneId: sim.zone.id,
          dungeonId: sim.dungeon?.id ?? null,
          entities: sim.enemies.length + sim.npcs.length + sim.chests.length,
        };
        frameCount = 0;
        maxFrameMs = 0;
        perfWindowStart = now;
      }

      const baseInput = createEmptyOpenWorldInput();
      baseInput.left = holdRef.current.left;
      baseInput.right = holdRef.current.right;
      baseInput.down = holdRef.current.down;
      baseInput.jumpHeld = holdRef.current.jumpHeld;

      const hasPulses = pulseQueueRef.current.length > 0;
      while (pulseQueueRef.current.length > 0) {
        const action = pulseQueueRef.current.shift()!;
        baseInput[action] = true;
      }

      accumulator = Math.min(FIXED_DT * MAX_SUBSTEPS, accumulator + dt);
      let substeps = 0;
      let usedPulses = false;
      let collectedEvents: typeof sim.events = [];

      while (accumulator >= FIXED_DT - 1e-6 && substeps < MAX_SUBSTEPS) {
        const stepInput = usedPulses
          ? {
              ...createEmptyOpenWorldInput(),
              left: baseInput.left,
              right: baseInput.right,
              down: baseInput.down,
              jumpHeld: baseInput.jumpHeld,
            }
          : baseInput;
        stepOpenWorldSimulation(sim, stepInput, FIXED_DT);
        if (sim.events.length > 0) {
          for (const ev of sim.events) collectedEvents.push(ev);
        }
        usedPulses = true;
        accumulator = Math.max(0, accumulator - FIXED_DT);
        substeps++;
      }

      if (substeps === 0 && hasPulses) {
        stepOpenWorldSimulation(sim, baseInput, FIXED_DT);
        if (sim.events.length > 0) collectedEvents = [...sim.events];
        accumulator = 0;
      }

      if (collectedEvents.length > 0) {
        soundEngine.playEvents(collectedEvents);
      }

      // Update region music if zone transitioned to a different region
      const curTheme = sim.dungeon
        ? sim.dungeon.worldThemeId
        : REGION_BY_ID[sim.zone.regionId].worldThemeId;
      const bossNearby = sim.enemies.some((e) => !e.dead && e.isBoss && Math.abs(e.x - sim.player.x) < 760);
      if (curTheme !== lastWorldTheme || bossNearby) {
        lastWorldTheme = curTheme;
        soundEngine.setWorld(WORLD_BY_ID[curTheme].id, bossNearby);
      }

      // Broadcast local movement if in Co-op Open World/Dungeon session
      if (callbacksRef.current.onLocalStateBroadcast) {
        syncAccum += dt;
        if (syncAccum >= 0.065) {
          syncAccum = 0;
          const anim =
            sim.player.attackTimer > 0
              ? 'attack'
              : sim.player.dashTimer > 0
                ? 'dash'
                : !sim.player.onGround
                  ? sim.player.vy < 0
                    ? 'jump'
                    : 'fall'
                  : Math.abs(sim.player.vx) > 20
                    ? 'run'
                    : 'idle';
          callbacksRef.current.onLocalStateBroadcast(
            sim.player.x,
            sim.player.y,
            sim.player.vx,
            sim.player.vy,
            sim.player.facing,
            anim,
          );
        }
      }

      // Render crisp canvas using cached ResizeObserver bounds (zero per-frame layout reflow)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderOpenWorldFrame(ctx, sim, viewW, viewH, remotePlayersRef.current);

      // Throttle React HUD snapshots to ~10 Hz while active for silky 60 FPS mobile performance
      hudAccum += dt;
      if (hudAccum >= 0.1) {
        hudAccum = 0;
        callbacksRef.current.onHudUpdate(buildOpenWorldHudSnapshot(sim, remotePlayersRef.current.length));
      }

      isRunningLoop = true;
      rafId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (!alive || isRunningLoop) return;
      lastTime = performance.now();
      accumulator = 0;
      isRunningLoop = true;
      rafId = requestAnimationFrame(loop);
    };

    mount.addEventListener('shadowtrap-ow-kick', startLoop);

    // Emit initial HUD snapshot immediately
    callbacksRef.current.onHudUpdate(buildOpenWorldHudSnapshot(sim, remotePlayersRef.current.length));
    startLoop();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      mount.removeEventListener('shadowtrap-ow-kick', startLoop);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearHoldInputs);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvasHandleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDungeonId]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full bg-[#081016] overflow-hidden gameplay-surface"
    >
      <canvas
        ref={canvasRef}
        data-testid="open-world-canvas"
        className="block w-full h-full gameplay-surface"
      />
    </div>
  );
};
