import React, { useEffect, useRef } from 'react';
import { PHYSICS } from '../game/constants';
import { soundEngine } from '../game/audio';
import {
  buildHudSnapshot,
  buildRunSnapshot,
  buildRunStatsDelta,
  createSimulation,
  stepSimulation,
} from '../game/engine';
import { buildDailyChallengeLevel } from '../game/daily';
import { buildEndlessSurvivalInitialLevel } from '../game/endlessSurvival';
import {
  applyShadowChallengeModifiers,
  buildSurvivalArenaLevel,
  getLevel,
} from '../game/levels';
import type { MultiplayerRoomState, PlayerAnimTag } from '../game/onlineTypes';
import { GameRenderer } from '../game/renderer';
import { onlineClient } from '../services/onlineClient';
import type {
  GamePhase,
  HudSnapshot,
  InputState,
  LevelDef,
  RunSnapshot,
  RunStatsDelta,
  SimulationConfig,
  SimulationState,
  WorldId,
} from '../game/types';

export interface TouchInputBridge {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpQueued: boolean;
  jumpReleaseQueued: boolean;
  dashQueued: boolean;
  specialQueued: boolean;
  cycleSpecialQueued: boolean;
  attackHeld: boolean;
  attackQueued: boolean;
  attackReleaseQueued: boolean;
  heavyQueued: boolean;
  transformQueued: boolean;
}

interface GameCanvasProps {
  levelNumber: number;
  survivalWorld: WorldId;
  customLevelDef?: LevelDef | null;
  multiplayerRoom?: MultiplayerRoomState | null;
  localUid?: string | null;
  runNonce: number;
  phase: GamePhase;
  dialogueOpen: boolean;
  simConfig: SimulationConfig;
  touchBridgeRef: React.MutableRefObject<TouchInputBridge>;
  onHudUpdate: (hud: HudSnapshot) => void;
  onRunEnd: (snapshot: RunSnapshot, abilitiesUsed: number, statsDelta: RunStatsDelta) => void;
  onPauseToggle: () => void;
  onQuickRestart: () => void;
  onMuteToggle: () => void;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  levelNumber,
  survivalWorld,
  customLevelDef = null,
  multiplayerRoom = null,
  localUid = null,
  runNonce,
  phase,
  dialogueOpen,
  simConfig,
  touchBridgeRef,
  onHudUpdate,
  onRunEnd,
  onPauseToggle,
  onQuickRestart,
  onMuteToggle,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<SimulationState | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);

  const phaseRef = useRef<GamePhase>(phase);
  const dialogueRef = useRef<boolean>(dialogueOpen);
  const configRef = useRef<SimulationConfig>(simConfig);
  const customLevelRef = useRef<LevelDef | null>(customLevelDef);
  const mpRoomRef = useRef<MultiplayerRoomState | null>(multiplayerRoom);
  const localUidRef = useRef<string | null>(localUid);
  const onHudRef = useRef(onHudUpdate);
  const onRunEndRef = useRef(onRunEnd);
  const onPauseRef = useRef(onPauseToggle);
  const onRestartRef = useRef(onQuickRestart);
  const onMuteRef = useRef(onMuteToggle);
  const endedThisRunRef = useRef(false);

  phaseRef.current = phase;
  dialogueRef.current = dialogueOpen;
  configRef.current = simConfig;
  customLevelRef.current = customLevelDef;
  mpRoomRef.current = multiplayerRoom;
  localUidRef.current = localUid;
  onHudRef.current = onHudUpdate;
  onRunEndRef.current = onRunEnd;
  onPauseRef.current = onPauseToggle;
  onRestartRef.current = onQuickRestart;
  onMuteRef.current = onMuteToggle;

  // Apply server-authoritative combat hits (PvP / Raid Boss) directly to local player
  useEffect(() => {
    const offHit = onlineClient.on('combatHit', (ev) => {
      const sim = simRef.current;
      if (!sim || !localUidRef.current || ev.targetUid !== localUidRef.current) return;
      sim.player.vx = ev.knockbackVx;
      sim.player.vy = ev.knockbackVy;
      sim.player.hitFlashTimer = 0.28;
      sim.trauma = Math.min(1, sim.trauma + 0.45);
      sim.floatingTexts.push({
        active: true,
        x: sim.player.x + 14,
        y: sim.player.y - 16,
        vy: -55,
        life: 0.7,
        maxLife: 0.7,
        text: `-${ev.damage}${ev.isCrit ? ' CRIT!' : ''}`,
        color: '#FB7185',
      });
      soundEngine.playEvents([{ type: 'hurt', intensity: 1 }]);
    });

    const offBossHit = onlineClient.on('bossHit', (ev) => {
      const sim = simRef.current;
      const boss = mpRoomRef.current?.boss;
      if (!sim || !boss) return;
      const slot = sim.floatingTexts.find((f) => !f.active) ?? sim.floatingTexts[0];
      if (slot) {
        slot.active = true;
        slot.x = boss.x + (Math.random() - 0.5) * 32;
        slot.y = boss.y - 24;
        slot.vy = -65;
        slot.life = 0.75;
        slot.maxLife = 0.75;
        slot.text = `${ev.damage}${ev.isCrit ? '!' : ''}`;
        slot.color = ev.isCrit ? '#FDE68A' : '#38BDF8';
      }
      soundEngine.playEvents([{ type: ev.isCrit ? 'enemy_crit' : 'boss_hit', intensity: 1 }]);
    });

    return () => {
      offHit();
      offBossHit();
    };
  }, []);

  // Live-update visual & accessibility settings, weapon, and skin without restarting run
  useEffect(() => {
    if (simRef.current) {
      simRef.current.reducedShake = simConfig.reducedShake;
      simRef.current.reducedEffects = Boolean(simConfig.reducedEffects);
      simRef.current.particleDensity = simConfig.particleDensity ?? 'high';
      simRef.current.graphicsQuality = simConfig.graphicsQuality;
      simRef.current.skinId = simConfig.skinId;
      simRef.current.player.weaponId = simConfig.weaponId;
      simRef.current.player.weaponLevel = simConfig.weaponLevel;
    }
  }, [
    simConfig.reducedShake,
    simConfig.reducedEffects,
    simConfig.particleDensity,
    simConfig.graphicsQuality,
    simConfig.skinId,
    simConfig.weaponId,
    simConfig.weaponLevel,
  ]);

  // Rebuild simulation whenever level, customLevelDef, mode, challenge, or runNonce changes
  useEffect(() => {
    const cfg = configRef.current;
    let level = customLevelRef.current
      ? customLevelRef.current
      : cfg.gameMode === 'endless_survival'
        ? buildEndlessSurvivalInitialLevel((Date.now() ^ Math.imul(runNonce, 2654435761)) >>> 0, survivalWorld)
        : cfg.gameMode === 'survival'
          ? buildSurvivalArenaLevel(survivalWorld)
          : cfg.dailyChallenge?.isFeaturedDaily
            ? buildDailyChallengeLevel(cfg.dailyChallenge)
            : getLevel(levelNumber);

    if (!customLevelRef.current && cfg.gameMode === 'shadow_challenge' && cfg.shadowChallenge) {
      level = applyShadowChallengeModifiers(level, cfg.shadowChallenge);
    }

    const sim = createSimulation(level, cfg);
    // Position player at authoritative multiplayer spawn when starting PvP/Raid/Co-op
    const mp = mpRoomRef.current;
    const myUid = localUidRef.current;
    if (mp && myUid) {
      const me = mp.players.find((p) => p.uid === myUid);
      if (me) {
        sim.player.x = me.x;
        sim.player.y = me.y;
        sim.respawnX = me.x;
        sim.respawnY = me.y;
      }
    }
    simRef.current = sim;
    endedThisRunRef.current = false;
    soundEngine.setWorld(
      level.worldId,
      Boolean(level.boss) || cfg.gameMode === 'survival' || Boolean(mp && (mp.mode === 'pvp_1v1' || mp.mode === 'pvp_2v2' || mp.mode === 'boss_raid')),
    );
    soundEngine.setCombatIntensity(0, false);
    onHudRef.current(buildHudSnapshot(sim));
    mountRef.current?.dispatchEvent(new Event('shadowtrap-kick'));
  }, [
    levelNumber,
    survivalWorld,
    customLevelDef,
    runNonce,
    simConfig.gameMode,
    simConfig.dailyChallenge?.id,
    simConfig.shadowChallenge?.id,
    simConfig.ngPlusLevel,
  ]);

  // Kick renderer loop whenever phase, dialogue, or skin changes
  useEffect(() => {
    mountRef.current?.dispatchEvent(new Event('shadowtrap-kick'));
  }, [phase, dialogueOpen, simConfig.skinId, simConfig.graphicsQuality]);

  useEffect(() => {
    const mount = mountRef.current;
    const canvas = canvasRef.current;
    if (!mount || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new GameRenderer();
    }

    let viewW = Math.max(320, mount.clientWidth || window.innerWidth);
    let viewH = Math.max(240, mount.clientHeight || window.innerHeight);

    const resizeCanvas = () => {
      const rect = mount.getBoundingClientRect();
      viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
      viewH = Math.max(240, Math.round(rect.height || window.innerHeight));
      const maxDpr = configRef.current.graphicsQuality === 'low' ? 1 : 1.5;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      const targetW = Math.round(viewW * dpr);
      const targetH = Math.round(viewH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (simRef.current) {
        rendererRef.current?.render(ctx, simRef.current, viewW, viewH, configRef.current.skinId);
      }
    };
    resizeCanvas();

    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(mount);

    const heldKeys = new Set<string>();
    let jumpJustPressed = false;
    let jumpJustReleased = false;
    let dashJustPressed = false;
    let specialJustPressed = false;
    let cycleSpecialJustPressed = false;
    let attackJustPressed = false;
    let attackJustReleased = false;
    let heavyJustPressed = false;
    let transformJustPressed = false;
    let interactJustPressed = false;
    let skipCinematicJustPressed = false;

    const isJumpCode = (code: string) =>
      code === 'Space' || code === 'KeyW' || code === 'ArrowUp';
    const isDashCode = (code: string) =>
      code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK';
    const isSpecialCode = (code: string) => code === 'KeyE' || code === 'KeyJ';
    const isAttackCode = (code: string) => code === 'KeyF' || code === 'KeyX';
    const isHeavyCode = (code: string) => code === 'KeyG' || code === 'KeyC';
    const isShadowStrikeCode = (code: string) => code === 'KeyZ' || code === 'KeyV';

    const clearInputs = () => {
      heldKeys.clear();
      jumpJustPressed = false;
      jumpJustReleased = false;
      dashJustPressed = false;
      specialJustPressed = false;
      cycleSpecialJustPressed = false;
      attackJustPressed = false;
      attackJustReleased = false;
      heavyJustPressed = false;
      transformJustPressed = false;
      interactJustPressed = false;
      skipCinematicJustPressed = false;
      const tb = touchBridgeRef.current;
      tb.left = false;
      tb.right = false;
      tb.down = false;
      tb.jumpHeld = false;
      tb.jumpQueued = false;
      tb.jumpReleaseQueued = false;
      tb.dashQueued = false;
      tb.specialQueued = false;
      tb.cycleSpecialQueued = false;
      tb.attackHeld = false;
      tb.attackQueued = false;
      tb.attackReleaseQueued = false;
      tb.heavyQueued = false;
      tb.transformQueued = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Never hijack keys while typing in chat or form inputs
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      soundEngine.unlock();
      if (dialogueRef.current) return;

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (
          e.code === 'Escape' &&
          phaseRef.current === 'playing' &&
          simRef.current?.livingWorld?.cinematic?.active
        ) {
          e.preventDefault();
          skipCinematicJustPressed = true;
          return;
        }
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
          e.preventDefault();
          clearInputs();
          onPauseRef.current();
        }
        return;
      }

      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        phaseRef.current === 'playing' &&
        simRef.current?.livingWorld?.cinematic?.active
      ) {
        skipCinematicJustPressed = true;
      }

      if (e.code === 'KeyR' && phaseRef.current === 'playing') {
        e.preventDefault();
        clearInputs();
        onRestartRef.current();
        return;
      }

      if (e.code === 'KeyM' && (phaseRef.current === 'playing' || phaseRef.current === 'paused')) {
        e.preventDefault();
        onMuteRef.current();
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (isJumpCode(e.code) && !heldKeys.has(e.code)) {
        jumpJustPressed = true;
      }
      if (isDashCode(e.code) && !heldKeys.has(e.code)) {
        dashJustPressed = true;
      }
      if (isSpecialCode(e.code) && !heldKeys.has(e.code)) {
        // Smart contextual KeyE: interact with nearby v7 lever/mirror/pillar without wasting special cooldown
        const sim = simRef.current;
        let nearInteractable = false;
        if (e.code === 'KeyE' && sim) {
          const px = sim.player.x + sim.player.w * 0.5;
          const py = sim.player.y + sim.player.h * 0.5;
          nearInteractable =
            sim.levers.some((lv) => Math.hypot(lv.x + 14 - px, lv.y + 14 - py) <= 72) ||
            sim.lightNodes.some((ln) => ln.kind === 'mirror' && Math.hypot(ln.x - px, ln.y - py) <= 72) ||
            sim.symbolPillars.some((sp) => !sp.activated && Math.hypot(sp.x + 16 - px, sp.y + 22 - py) <= 72) ||
            Boolean(sim.livingWorld?.torches.some((tc) => !tc.lit && Math.hypot(tc.x - px, tc.y - 24 - py) <= 78)) ||
            Boolean(sim.livingWorld?.movingBridges.some((br) => !br.extended && Math.hypot(br.x - px, br.y - 16 - py) <= 82));
        }
        if (nearInteractable) {
          interactJustPressed = true;
        } else {
          specialJustPressed = true;
        }
      }
      if (e.code === 'KeyI' && !heldKeys.has(e.code)) {
        interactJustPressed = true;
      }
      if (e.code === 'KeyQ' && !heldKeys.has(e.code)) {
        cycleSpecialJustPressed = true;
      }
      if (isAttackCode(e.code) && !heldKeys.has(e.code)) {
        attackJustPressed = true;
      }
      if (isHeavyCode(e.code) && !heldKeys.has(e.code)) {
        heavyJustPressed = true;
      }
      if (e.code === 'KeyT' && !heldKeys.has(e.code)) {
        transformJustPressed = true;
      }
      if (isShadowStrikeCode(e.code) && !heldKeys.has(e.code)) {
        dashJustPressed = true;
        attackJustPressed = true;
      }
      heldKeys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isJumpCode(e.code) && heldKeys.has(e.code)) {
        jumpJustReleased = true;
      }
      if (isAttackCode(e.code) && heldKeys.has(e.code)) {
        attackJustReleased = true;
      }
      heldKeys.delete(e.code);
    };

    const onVisibility = () => {
      if (document.hidden) {
        clearInputs();
        accumulator = 0;
      } else {
        lastTime = performance.now();
        accumulator = 0;
      }
    };

    const onCanvasPointerDown = () => {
      soundEngine.unlock();
      if (phaseRef.current === 'playing' && simRef.current?.livingWorld?.cinematic?.active) {
        skipCinematicJustPressed = true;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('pointerdown', onCanvasPointerDown);

    let rafId = 0;
    let alive = true;
    let lastTime = performance.now();
    let accumulator = 0;
    const FIXED_DT = 1 / 60;
    const MAX_SUBSTEPS = 4;
    let lastHudKey = '';
    let isRunningLoop = false;
    let prevQuality = configRef.current.graphicsQuality;

    const frame = (now: number) => {
      if (!alive) return;
      isRunningLoop = false;
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (configRef.current.graphicsQuality !== prevQuality) {
        prevQuality = configRef.current.graphicsQuality;
        resizeCanvas();
      }

      const sim = simRef.current;
      if (sim) {
        if (phaseRef.current === 'playing' && !dialogueRef.current) {
          const tb = touchBridgeRef.current;
          const baseInput: InputState = {
            left: heldKeys.has('ArrowLeft') || heldKeys.has('KeyA') || tb.left,
            right: heldKeys.has('ArrowRight') || heldKeys.has('KeyD') || tb.right,
            down: heldKeys.has('ArrowDown') || heldKeys.has('KeyS') || tb.down,
            jumpHeld:
              heldKeys.has('Space') ||
              heldKeys.has('KeyW') ||
              heldKeys.has('ArrowUp') ||
              tb.jumpHeld,
            jumpJustPressed: jumpJustPressed || tb.jumpQueued,
            jumpJustReleased: jumpJustReleased || tb.jumpReleaseQueued,
            dashJustPressed: dashJustPressed || tb.dashQueued,
            specialJustPressed: specialJustPressed || tb.specialQueued,
            cycleSpecialJustPressed: cycleSpecialJustPressed || tb.cycleSpecialQueued,
            attackHeld: heldKeys.has('KeyF') || heldKeys.has('KeyX') || tb.attackHeld,
            attackJustPressed: attackJustPressed || tb.attackQueued,
            attackJustReleased: attackJustReleased || tb.attackReleaseQueued,
            heavyJustPressed: heavyJustPressed || tb.heavyQueued,
            transformJustPressed: transformJustPressed || tb.transformQueued,
            interactJustPressed,
            skipCinematicJustPressed,
          };

          const hadEdgeInputs =
            baseInput.jumpJustPressed ||
            baseInput.jumpJustReleased ||
            baseInput.dashJustPressed ||
            baseInput.specialJustPressed ||
            baseInput.cycleSpecialJustPressed ||
            baseInput.attackJustPressed ||
            baseInput.attackJustReleased ||
            baseInput.heavyJustPressed ||
            baseInput.transformJustPressed ||
            baseInput.interactJustPressed ||
            baseInput.skipCinematicJustPressed;

          jumpJustPressed = false;
          jumpJustReleased = false;
          dashJustPressed = false;
          specialJustPressed = false;
          cycleSpecialJustPressed = false;
          attackJustPressed = false;
          attackJustReleased = false;
          heavyJustPressed = false;
          transformJustPressed = false;
          interactJustPressed = false;
          skipCinematicJustPressed = false;
          tb.jumpQueued = false;
          tb.jumpReleaseQueued = false;
          tb.dashQueued = false;
          tb.specialQueued = false;
          tb.cycleSpecialQueued = false;
          tb.attackQueued = false;
          tb.attackReleaseQueued = false;
          tb.heavyQueued = false;
          tb.transformQueued = false;

          const scale = Math.max(0.72, Math.min(1.22, viewH / 720));
          const prevAttackKind = sim.player.attack.kind;
          const prevAttackTimer = sim.player.attack.timer;

          accumulator = Math.min(FIXED_DT * MAX_SUBSTEPS, accumulator + dt);
          let substeps = 0;
          let usedEdges = false;
          let aggregatedEvents: typeof sim.events = [];

          while (accumulator >= FIXED_DT - 1e-6 && substeps < MAX_SUBSTEPS) {
            const stepInput: InputState = usedEdges
              ? {
                  ...baseInput,
                  jumpJustPressed: false,
                  jumpJustReleased: false,
                  dashJustPressed: false,
                  specialJustPressed: false,
                  cycleSpecialJustPressed: false,
                  attackJustPressed: false,
                  attackJustReleased: false,
                  heavyJustPressed: false,
                  transformJustPressed: false,
                  interactJustPressed: false,
                  skipCinematicJustPressed: false,
                }
              : baseInput;
            stepSimulation(sim, stepInput, FIXED_DT, viewW / scale, viewH / scale);
            if (sim.events.length > 0) {
              for (const ev of sim.events) aggregatedEvents.push(ev);
            }
            usedEdges = true;
            accumulator = Math.max(0, accumulator - FIXED_DT);
            substeps++;
          }

          // Ensure immediate responsiveness if single-tap edge arrived during a sub-16.6ms high-refresh frame
          if (substeps === 0 && hadEdgeInputs) {
            stepSimulation(sim, baseInput, FIXED_DT, viewW / scale, viewH / scale);
            if (sim.events.length > 0) {
              aggregatedEvents = [...sim.events];
            }
            accumulator = 0;
          }
          sim.events = aggregatedEvents;

          // Real-Time Multiplayer Synchronization (20Hz movement + authoritative attack/revive/exit)
          const mp = mpRoomRef.current;
          const myUid = localUidRef.current;
          if (mp && myUid && mp.status === 'playing') {
            const me = mp.players.find((p) => p.uid === myUid);
            // Send authoritative attack intent whenever a new attack starts
            if (
              sim.player.attack.kind !== 'none' &&
              (sim.player.attack.kind !== prevAttackKind || sim.player.attack.timer > prevAttackTimer)
            ) {
              onlineClient.sendAttackIntent(sim.player.attack.kind, sim.player.facing);
            }
            // Teammate revive trigger in Boss Raid when pressing E near downed ally
            if (mp.mode === 'boss_raid' && (heldKeys.has('KeyE') || tb.specialQueued)) {
              const nearDowned = mp.players.some(
                (p) => p.uid !== myUid && p.downed && Math.hypot(p.x - sim.player.x, p.y - sim.player.y) <= 95,
              );
              if (nearDowned && Math.floor(now / 220) !== Math.floor((now - rawDt * 1000) / 220)) {
                onlineClient.sendReviveTick();
              }
            }
            // 20 Hz state sync
            if (Math.floor(now / 50) !== Math.floor((now - rawDt * 1000) / 50)) {
              let anim: PlayerAnimTag = 'idle';
              if (me?.downed) anim = 'downed';
              else if (sim.player.attack.kind !== 'none') anim = 'attack';
              else if (sim.player.dashTimer > 0) anim = 'dash';
              else if (sim.player.onWallDir !== 0 && !sim.player.onGround) anim = 'wall';
              else if (!sim.player.onGround) anim = sim.player.vy < 0 ? 'jump' : 'fall';
              else if (Math.abs(sim.player.vx) > 25) anim = 'run';
              onlineClient.sendPlayerState({
                x: sim.player.x,
                y: sim.player.y,
                vx: sim.player.vx,
                vy: sim.player.vy,
                facing: sim.player.facing,
                anim,
              });
            }
            // Co-op exit gate trigger
            if (
              (mp.mode === 'coop_campaign' || mp.mode === 'custom_coop') &&
              sim.phase === 'victory'
            ) {
              onlineClient.sendExitReached();
            }
          }

          soundEngine.setCombatIntensity(sim.combatIntensity, sim.player.transformed);
          if (sim.livingWorld) {
            soundEngine.updateEnvironmentAudio({
              windForce: sim.livingWorld.weather.windForce,
              rainIntensity: sim.livingWorld.weather.rainIntensity,
              waterProximity: sim.livingWorld.waterProximity,
              active: sim.phase === 'playing',
            });
          }

          if (sim.events.length > 0) {
            soundEngine.playEvents(sim.events);
          }

          const countdownBucket = sim.shadow.active
            ? 'active'
            : Math.ceil(Math.max(0, sim.level.shadowDelay - sim.shadow.elapsedMoving) * 2);
          const bossBucket = sim.boss
            ? `${sim.boss.hp}|${sim.boss.phase}|${sim.boss.state}|${sim.boss.introBannerTimer > 0 ? 1 : 0}|${sim.boss.phaseBannerTimer > 0 ? 1 : 0}|${sim.boss.critWindowTimer > 0 ? 1 : 0}`
            : 'none';
          const abBucket = `${Math.ceil(sim.player.dashCooldown)}|${Math.ceil(sim.player.specialCooldown)}|${sim.player.equippedSpecial}|${sim.player.shieldCharges}|${sim.player.invisTimer > 0 ? 1 : 0}|${sim.player.timeSlowTimer > 0 ? 1 : 0}|${sim.player.airJumpsLeft}`;
          const combatBucket = `${sim.player.weaponId}|${sim.player.comboCount}|${Math.floor(sim.player.shadowEnergy / 5)}|${sim.player.transformed ? Math.ceil(sim.player.transformTimer) : 0}|${Math.round(Math.min(1, sim.player.attack.chargeTime / 0.55) * 5)}`;
          const modeBucket = `${sim.survivalWave}|${sim.enemies.filter((e) => !e.dead).length}|${sim.timeLimitSec !== null ? Math.ceil(sim.timeLimitSec - sim.elapsedTime) : 0}|${sim.endlessSurvival ? `${sim.endlessSurvival.score}:${sim.endlessSurvival.distanceM}:${Math.floor(sim.elapsedTime)}` : ''}`;
          const hudKey = `${sim.player.hearts}|${sim.keysCollected.size}|${sim.coinsCollected.size}|${sim.gemsCollected.size}|${countdownBucket}|${sim.gateUnlocked}|${sim.checkpointsActivated.size}|${bossBucket}|${abBucket}|${combatBucket}|${modeBucket}`;

          if (hudKey !== lastHudKey) {
            lastHudKey = hudKey;
            onHudRef.current(buildHudSnapshot(sim));
          }

          if (
            !mpRoomRef.current &&
            (sim.phase === 'victory' || sim.phase === 'gameover') &&
            !endedThisRunRef.current
          ) {
            endedThisRunRef.current = true;
            clearInputs();
            soundEngine.setCombatIntensity(0, false);
            onHudRef.current(buildHudSnapshot(sim));
            onRunEndRef.current(
              buildRunSnapshot(sim, null),
              sim.abilitiesUsedThisRun,
              buildRunStatsDelta(sim),
            );
          }

          const mpRender =
            mpRoomRef.current && localUidRef.current
              ? { room: mpRoomRef.current, localUid: localUidRef.current }
              : null;
          rendererRef.current?.render(ctx, sim, viewW, viewH, configRef.current.skinId, mpRender);
          isRunningLoop = true;
          rafId = window.requestAnimationFrame(frame);
        } else {
          jumpJustPressed = false;
          jumpJustReleased = false;
          dashJustPressed = false;
          specialJustPressed = false;
          cycleSpecialJustPressed = false;
          attackJustPressed = false;
          attackJustReleased = false;
          heavyJustPressed = false;
          transformJustPressed = false;
          interactJustPressed = false;
          skipCinematicJustPressed = false;
          soundEngine.updateEnvironmentAudio({
            windForce: 0,
            rainIntensity: 0,
            waterProximity: 0,
            active: false,
          });
          const mpRender =
            mpRoomRef.current && localUidRef.current
              ? { room: mpRoomRef.current, localUid: localUidRef.current }
              : null;
          rendererRef.current?.render(ctx, sim, viewW, viewH, configRef.current.skinId, mpRender);
        }
      }
    };

    const startLoop = () => {
      if (!alive || isRunningLoop) return;
      lastTime = performance.now();
      accumulator = 0;
      isRunningLoop = true;
      rafId = window.requestAnimationFrame(frame);
    };

    const onKick = () => startLoop();
    mount.addEventListener('shadowtrap-kick', onKick);
    startLoop();

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      mount.removeEventListener('shadowtrap-kick', onKick);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      soundEngine.updateEnvironmentAudio({
        windForce: 0,
        rainIntensity: 0,
        waterProximity: 0,
        active: false,
      });
    };
  }, [touchBridgeRef]);

  return (
    <div
      ref={mountRef}
      data-testid="game-canvas-container"
      className="fixed inset-0 w-full h-full bg-[#081016] overflow-hidden gameplay-surface"
    >
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="SHADOW TRAP 2D platformer playfield"
        className="block w-full h-full gameplay-surface"
      />
    </div>
  );
};

export { PHYSICS };
