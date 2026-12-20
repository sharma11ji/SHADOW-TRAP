import type {
  AmbientCreature,
  AmbientLeaf,
  CinematicKind,
  CloudItem,
  DayNightLightingState,
  DynamicWeatherState,
  EnemyAnimPhase,
  GameEventType,
  GraphicsQuality,
  GrassTuft,
  InputState,
  LevelDef,
  LivingTree,
  LivingWorldState,
  PlayerAnimPhase,
  ReactiveFoliage,
  RuntimeEnemy,
  RuntimeMovingBridge,
  RuntimePlatform,
  RuntimeTorch,
  SimulationState,
  SurfaceKind,
  WaterfallFeature,
  WaterRipple,
  WeatherKind,
  WorldId,
} from './types';

export interface LivingWorldCallbacks {
  spawnParticles: (
    sim: SimulationState,
    x: number,
    y: number,
    count: number,
    color: string,
    minSpeed: number,
    maxSpeed: number,
    gravity: number,
    minSize: number,
    maxSize: number,
  ) => void;
  spawnFloatingText: (
    sim: SimulationState,
    x: number,
    y: number,
    text: string,
    color: string,
  ) => void;
  spawnShockwave: (
    sim: SimulationState,
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    life: number,
  ) => void;
  pushEvent: (sim: SimulationState, type: GameEventType, intensity?: number) => void;
  addShadowEnergy: (sim: SimulationState, amount: number) => void;
}

interface WeatherProfile {
  wind: number;
  rain: number;
  snow: number;
  fog: number;
  ash: number;
}

const WEATHER_PROFILES: Record<WeatherKind, WeatherProfile> = {
  clear: { wind: 0.22, rain: 0, snow: 0, fog: 0.08, ash: 0 },
  wind: { wind: 0.92, rain: 0, snow: 0, fog: 0.14, ash: 0 },
  fog: { wind: 0.18, rain: 0, snow: 0, fog: 0.72, ash: 0 },
  light_rain: { wind: 0.36, rain: 0.42, snow: 0, fog: 0.22, ash: 0 },
  rain: { wind: 0.55, rain: 0.7, snow: 0, fog: 0.26, ash: 0 },
  heavy_rain: { wind: 0.8, rain: 1.0, snow: 0, fog: 0.34, ash: 0 },
  thunderstorm: { wind: 0.96, rain: 0.95, snow: 0, fog: 0.36, ash: 0 },
  snow: { wind: 0.38, rain: 0, snow: 0.85, fog: 0.28, ash: 0 },
  ash: { wind: 0.48, rain: 0, snow: 0, fog: 0.24, ash: 0.88 },
};

const WORLD_WEATHER_CYCLES: Record<WorldId, WeatherKind[]> = {
  forest: ['clear', 'wind', 'light_rain', 'fog', 'rain'],
  city: ['fog', 'light_rain', 'heavy_rain', 'wind', 'thunderstorm'],
  underground: ['fog', 'clear', 'ash', 'fog'],
  castle: ['snow', 'wind', 'heavy_rain', 'thunderstorm', 'fog'],
  shadow: ['ash', 'wind', 'thunderstorm', 'ash', 'fog'],
};

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function getWeatherProfile(kind: WeatherKind): WeatherProfile {
  return WEATHER_PROFILES[kind] ?? WEATHER_PROFILES.clear;
}

export function getQualityScale(quality: GraphicsQuality): number {
  if (quality === 'low') return 0.35;
  if (quality === 'medium') return 0.68;
  return 1.0;
}

export function computeDayNightLighting(
  timeOfDay: number,
  worldId: WorldId,
): DayNightLightingState {
  const t = ((timeOfDay % 1) + 1) % 1;
  let phase: DayNightLightingState['phase'] = 'day';
  let ambientDarkness = 0.08;
  let skyTint = 'rgba(15, 23, 42, 0.04)';
  let fireflyFactor = 0;

  if (t < 0.2) {
    // Dawn (0.0 .. 0.2)
    phase = 'dawn';
    const k = t / 0.2;
    ambientDarkness = 0.24 - k * 0.14;
    skyTint = `rgba(251, 146, 60, ${(0.12 * (1 - Math.abs(k - 0.5) * 1.4)).toFixed(3)})`;
    fireflyFactor = Math.max(0, 0.55 - k * 0.55);
  } else if (t < 0.55) {
    // Day (0.2 .. 0.55)
    phase = 'day';
    ambientDarkness = 0.06;
    skyTint = 'rgba(56, 189, 248, 0.03)';
    fireflyFactor = 0;
  } else if (t < 0.75) {
    // Dusk (0.55 .. 0.75)
    phase = 'dusk';
    const k = (t - 0.55) / 0.2;
    ambientDarkness = 0.08 + k * 0.24;
    skyTint = `rgba(192, 132, 252, ${(0.08 + k * 0.09).toFixed(3)})`;
    fireflyFactor = k * 0.75;
  } else {
    // Night (0.75 .. 1.0)
    phase = 'night';
    const k = (t - 0.75) / 0.25;
    const arch = Math.sin(k * Math.PI);
    ambientDarkness = 0.3 + arch * 0.12;
    skyTint = 'rgba(30, 27, 75, 0.18)';
    fireflyFactor = 0.75 + arch * 0.25;
  }

  // Regional ambient darkness baseline (underground & shadow stay moodier, yet always readable)
  if (worldId === 'underground') {
    ambientDarkness = Math.min(0.44, ambientDarkness + 0.12);
    fireflyFactor = Math.max(0.45, fireflyFactor);
  } else if (worldId === 'shadow') {
    ambientDarkness = Math.min(0.45, ambientDarkness + 0.1);
    fireflyFactor = Math.max(0.5, fireflyFactor);
  } else if (worldId === 'castle') {
    ambientDarkness = Math.min(0.42, ambientDarkness + 0.06);
  }

  const sunAngle = t * Math.PI * 2;
  const shadowLength = 1 + Math.abs(Math.cos(sunAngle)) * 0.7;

  return {
    timeOfDay: t,
    phase,
    ambientDarkness: Math.max(0.04, Math.min(0.46, ambientDarkness)),
    skyTint,
    sunAngle,
    shadowLength,
    fireflyFactor: Math.max(0, Math.min(1, fireflyFactor)),
  };
}

function getTreeVariant(worldId: WorldId): LivingTree['variant'] {
  if (worldId === 'forest') return 'forest';
  if (worldId === 'city') return 'dead_oak';
  if (worldId === 'underground') return 'crystal_spire';
  if (worldId === 'castle') return 'pine';
  return 'void_tree';
}

function getGrassTint(worldId: WorldId): string {
  if (worldId === 'forest') return '#34D399';
  if (worldId === 'city') return '#94A3B8';
  if (worldId === 'underground') return '#38BDF8';
  if (worldId === 'castle') return '#A78BFA';
  return '#E879F9';
}

function getFoliageKind(worldId: WorldId): ReactiveFoliage['kind'] {
  if (worldId === 'forest') return 'fern';
  if (worldId === 'city') return 'banner';
  if (worldId === 'underground') return 'crystal_cluster';
  if (worldId === 'castle') return 'banner';
  return 'vine';
}

function getFoliageColor(worldId: WorldId): string {
  if (worldId === 'forest') return '#10B981';
  if (worldId === 'city') return '#64748B';
  if (worldId === 'underground') return '#38BDF8';
  if (worldId === 'castle') return '#9F1239';
  return '#C026D3';
}

function getInitialTimeOfDay(level: LevelDef): number {
  // Varied atmospheric lighting across stages; Forest Level 1 starts at crisp golden-twilight transition
  if (level.worldId === 'forest') {
    if (level.stageInWorld === 1) return 0.14; // Lush dawn warming into day
    if (level.stageInWorld >= 7) return 0.78; // Firefly-lit forest night
    return 0.18 + (level.stageInWorld - 1) * 0.08;
  }
  if (level.worldId === 'city') return (0.56 + level.stageInWorld * 0.05) % 1;
  if (level.worldId === 'underground') return 0.84;
  if (level.worldId === 'castle') return (0.72 + level.stageInWorld * 0.03) % 1;
  return 0.88;
}

export function createLivingWorldState(
  level: LevelDef,
  graphicsQuality: GraphicsQuality,
): LivingWorldState {
  const worldId = level.worldId;
  const qScale = getQualityScale(graphicsQuality);
  const seedBase = level.number * 37 + level.width * 0.01;
  const waterY = level.height - 62;

  // 1. Background & Midground Swaying Trees / Regional Spires
  const trees: LivingTree[] = [];
  const treeVariant = getTreeVariant(worldId);
  const treeStep = worldId === 'forest' ? 190 : 250;
  for (let x = 80; x < level.width - 80; x += treeStep) {
    const r = seededNoise(seedBase + x * 0.13);
    const layer: 0 | 1 = r > 0.48 ? 1 : 0;
    trees.push({
      x: x + (r - 0.5) * 65,
      y: waterY + (layer === 0 ? -12 : 4),
      height: (layer === 0 ? 185 : 140) + r * 85,
      crownRadius: (layer === 0 ? 54 : 42) + seededNoise(seedBase + x * 0.29) * 28,
      swayPhase: r * Math.PI * 2,
      layer,
      variant: treeVariant,
    });
  }

  // 2. Grass Tufts & Reactive Foliage anchored on solid platforms
  const grassTufts: GrassTuft[] = [];
  const foliage: ReactiveFoliage[] = [];
  const grassTint = getGrassTint(worldId);
  const foliageKind = getFoliageKind(worldId);
  const foliageColor = getFoliageColor(worldId);
  const grassSpacing = worldId === 'forest' ? 38 : 56;
  let foliageIdx = 0;

  for (const plat of level.platforms) {
    if (plat.kind !== 'solid' || plat.w < 72 || plat.y > level.height - 48) continue;

    // Swaying grass / moss / crystal blades along platform top
    const count = Math.min(18, Math.floor((plat.w - 24) / grassSpacing));
    for (let i = 0; i < count; i++) {
      const gx = plat.x + 16 + i * grassSpacing + seededNoise(plat.x + i * 19) * 14;
      if (gx > plat.x + plat.w - 14) continue;
      grassTufts.push({
        x: gx,
        y: plat.y,
        height: 8 + seededNoise(plat.x * 0.3 + i * 7) * 9,
        blades: 3 + (i % 3),
        phase: (gx * 0.04) % (Math.PI * 2),
        bend: 0,
        tint: grassTint,
      });
    }

    // Reactive Foliage / Banners / Crystal Clusters (every ~210px on wide platforms)
    if (plat.w >= 140 && foliage.length < 28) {
      const fx = plat.x + Math.min(plat.w - 42, 48 + seededNoise(seedBase + plat.x) * (plat.w - 96));
      foliage.push({
        id: `fol_${level.number}_${foliageIdx++}`,
        x: fx,
        y: plat.y - 34,
        w: 32,
        h: 34,
        kind: foliageKind,
        bend: 0,
        bendVel: 0,
        cooldown: 0,
        color: foliageColor,
      });
    }
  }

  // 3. Interactive Torches (always grounded cleanly on solid platforms)
  const torches: RuntimeTorch[] = [];
  const findGroundYAt = (x: number, nearY: number): number | null => {
    let bestY: number | null = null;
    let bestDist = 96;
    for (const p of level.platforms) {
      if (p.kind !== 'solid') continue;
      if (x >= p.x + 14 && x <= p.x + p.w - 14) {
        const d = Math.abs(p.y - nearY);
        if (d < bestDist) {
          bestDist = d;
          bestY = p.y;
        }
      }
    }
    return bestY;
  };

  const addTorch = (x: number, y: number, lit: boolean, revealsHiddenWallId?: string) => {
    const groundedY = findGroundYAt(x, y);
    if (groundedY === null) return;
    if (torches.some((t) => Math.abs(t.x - x) < 120 && Math.abs(t.y - groundedY) < 80)) return;
    torches.push({
      id: `torch_${level.number}_${torches.length}`,
      x,
      y: groundedY,
      lit,
      radius: lit ? 175 : 54,
      flickerPhase: torches.length * 1.4,
      revealsHiddenWallId,
      energyGranted: lit,
    });
  };

  // Starter landmark torch (unlit near player so player can immediately interact / ignite!)
  const spawnPlat = level.platforms.find(
    (p) =>
      p.kind === 'solid' &&
      level.spawnX >= p.x - 16 &&
      level.spawnX <= p.x + p.w + 16 &&
      Math.abs(p.y - (level.spawnY + 46)) < 48,
  );
  if (spawnPlat) {
    const tx = Math.min(spawnPlat.x + spawnPlat.w - 36, level.spawnX + 165);
    addTorch(tx, spawnPlat.y, false);
  }

  // Checkpoint torches (start lit as warm beacons)
  for (const cp of level.checkpoints) {
    addTorch(cp.x - 42, cp.y, true);
  }

  // Hidden-wall clue torches (igniting reveals nearby hidden wall!)
  for (const hw of level.hiddenWalls) {
    addTorch(Math.max(48, hw.x - 42), hw.y + hw.h, false, hw.id);
  }

  // Mid-level torches on wider solid platforms
  for (let i = 0; i < level.platforms.length && torches.length < 7; i += 3) {
    const plat = level.platforms[i];
    if (plat.kind !== 'solid' || plat.w < 160 || plat.y > level.height - 64) continue;
    addTorch(plat.x + plat.w * 0.5, plat.y, torches.length % 2 === 1);
  }

  // 4. Interactive Moving Bridges (over gaps between adjacent solid floor platforms, plus elevated fallback)
  const movingBridges: RuntimeMovingBridge[] = [];
  const floorPlats = level.platforms
    .filter((p) => p.kind === 'solid' && p.y >= 400 && p.y <= 650 && p.w >= 72)
    .sort((a, b) => a.x - b.x);
  for (let i = 0; i < floorPlats.length - 1 && movingBridges.length < 2; i++) {
    const a = floorPlats[i];
    const b = floorPlats[i + 1];
    const gap = b.x - (a.x + a.w);
    if (gap >= 60 && gap <= 340 && Math.abs(a.y - b.y) <= 36) {
      const linkedSwitch = level.switches?.[movingBridges.length];
      const linkedLever = level.levers?.[movingBridges.length];
      movingBridges.push({
        id: `mbridge_${level.number}_${movingBridges.length}`,
        x: a.x + a.w - 4,
        y: Math.min(a.y, b.y) + 2,
        w: gap + 8,
        h: 18,
        extended: false,
        extendProgress: 0,
        triggerSwitchId: linkedSwitch?.id,
        triggerLeverId: linkedLever?.id,
        autoRetractTimer: 0,
      });
    }
  }
  if (movingBridges.length === 0 && !level.boss && floorPlats.length > 0) {
    const anchor = floorPlats.find((p) => p.x >= level.spawnX + 120) ?? floorPlats[0];
    const bx = Math.min(level.width - 180, anchor.x + anchor.w - 6);
    movingBridges.push({
      id: `mbridge_${level.number}_0`,
      x: bx,
      y: Math.max(360, anchor.y - 78),
      w: 132,
      h: 18,
      extended: false,
      extendProgress: 0,
      autoRetractTimer: 0,
    });
  }

  // 5. Waterfalls in scenic background gaps
  const waterfalls: WaterfallFeature[] = [];
  if (worldId !== 'shadow') {
    const wfCount = worldId === 'forest' || worldId === 'underground' ? 3 : 2;
    const tint =
      worldId === 'underground'
        ? '#38BDF8'
        : worldId === 'castle'
          ? '#93C5FD'
          : worldId === 'city'
            ? '#64748B'
            : '#67E8F9';
    for (let i = 0; i < wfCount; i++) {
      const wx = Math.round(((i + 0.6) / wfCount) * (level.width - 360) + 180);
      waterfalls.push({
        x: wx,
        topY: 130 + (i % 2) * 55,
        bottomY: waterY + 6,
        width: 34 + (i % 2) * 16,
        phase: i * 2.1,
        tint,
      });
    }
  }

  // 6. Parallax Clouds
  const clouds: CloudItem[] = [];
  const cloudCount = Math.max(2, Math.round(7 * qScale));
  for (let i = 0; i < cloudCount; i++) {
    clouds.push({
      x: (i * 340 + seededNoise(seedBase + i * 11) * 140) % Math.max(1200, level.width),
      y: 44 + (i % 3) * 46 + seededNoise(seedBase + i * 5) * 20,
      w: 150 + (i % 3) * 65,
      h: 34 + (i % 2) * 14,
      speed: 10 + (i % 3) * 7,
      alpha: worldId === 'underground' ? 0.1 : 0.16 + (i % 2) * 0.08,
      layer: (i % 2) as 0 | 1,
    });
  }

  // 7. Pooled Ambient Creatures (Birds/Bats/Wisps + Night Fireflies)
  const creatures: AmbientCreature[] = [];
  const skySpecies: AmbientCreature['kind'] =
    worldId === 'underground'
      ? 'bat'
      : worldId === 'shadow'
        ? 'wisp'
        : worldId === 'castle'
          ? 'bat'
          : 'bird';
  const birdCount = Math.max(2, Math.round(6 * qScale));
  for (let i = 0; i < birdCount; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    creatures.push({
      active: true,
      kind: skySpecies,
      x: (i * 360 + 140) % Math.max(900, level.width),
      y: 86 + (i % 4) * 54,
      vx: dir * (44 + (i % 3) * 18),
      vy: 0,
      phase: i * 1.3,
      size: 6 + (i % 3) * 2,
      color:
        skySpecies === 'wisp'
          ? '#E879F9'
          : skySpecies === 'bat'
            ? '#94A3B8'
            : '#CBD5E1',
    });
  }

  const fireflyCount = Math.max(4, Math.round(16 * qScale));
  for (let i = 0; i < fireflyCount; i++) {
    creatures.push({
      active: true,
      kind: 'firefly',
      x: (i * 193 + 90) % Math.max(900, level.width),
      y: 260 + ((i * 89) % 340),
      vx: (seededNoise(seedBase + i) - 0.5) * 22,
      vy: (seededNoise(seedBase + i + 31) - 0.5) * 16,
      phase: i * 0.9,
      size: 2.2 + (i % 2) * 1.1,
      color:
        worldId === 'underground'
          ? '#38BDF8'
          : worldId === 'shadow'
            ? '#E879F9'
            : '#FDE047',
    });
  }

  // 8. Pooled Falling Leaves / Snowflakes / Embers / Petals
  const leafCount = Math.max(6, Math.round(24 * qScale));
  const initialWeather: WeatherKind = level.weather ?? 'clear';
  const leafKind: AmbientLeaf['kind'] =
    initialWeather === 'snow'
      ? 'snow'
      : worldId === 'shadow' || initialWeather === 'ash'
        ? 'ember'
        : worldId === 'forest'
          ? 'leaf'
          : 'petal';
  const leafColors: Record<WorldId, string[]> = {
    forest: ['#34D399', '#86EFAC', '#FBBF24'],
    city: ['#94A3B8', '#CBD5E1', '#F59E0B'],
    underground: ['#38BDF8', '#7DD3FC', '#C084FC'],
    castle: ['#E2E8F0', '#C4B5FD', '#FB7185'],
    shadow: ['#F97316', '#E879F9', '#FDE047'],
  };
  const palette = leafColors[worldId];
  const leaves: AmbientLeaf[] = Array.from({ length: leafCount }, (_, i) => ({
    active: true,
    x: (i * 137) % Math.max(960, level.width),
    y: (i * 73) % level.height,
    vx: 14 + (i % 4) * 8,
    vy: 26 + (i % 5) * 10,
    rot: i * 0.8,
    rotSpeed: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.6),
    size: 3 + (i % 3) * 1.5,
    color: leafKind === 'snow' ? '#E2E8F0' : palette[i % palette.length],
    kind: leafKind,
  }));

  // 9. Pooled Water Ripples (zero runtime allocations!)
  const waterRipples: WaterRipple[] = Array.from({ length: 16 }, () => ({
    active: false,
    x: 0,
    y: waterY,
    radius: 4,
    maxRadius: 42,
    life: 0,
    maxLife: 0.7,
  }));

  const wp = getWeatherProfile(initialWeather);
  const weather: DynamicWeatherState = {
    current: initialWeather,
    target: initialWeather,
    transition: 1,
    cycleTimer: 26 + (level.number % 5) * 4,
    windForce: wp.wind,
    windTarget: wp.wind,
    rainIntensity: wp.rain,
    snowIntensity: wp.snow,
    fogDensity: wp.fog,
    ashIntensity: wp.ash,
    lightningFlash: 0,
  };

  const lighting = computeDayNightLighting(getInitialTimeOfDay(level), worldId);

  return {
    worldId,
    trees,
    grassTufts,
    foliage,
    torches,
    movingBridges,
    waterfalls,
    clouds,
    creatures,
    leaves,
    waterRipples,
    weather,
    lighting,
    cinematic: null,
    cinematicsShown: [],
    waterY,
    waterProximity: 0,
    ambientChirpTimer: 4.5,
    dustSeed: seedBase,
  };
}

export function setDynamicWeather(sim: SimulationState, next: WeatherKind, instant = false): void {
  const lw = sim.livingWorld;
  if (!lw) return;
  lw.weather.target = next;
  sim.weather = next;
  const profile = getWeatherProfile(next);
  lw.weather.windTarget = profile.wind;
  if (instant) {
    lw.weather.current = next;
    lw.weather.transition = 1;
    lw.weather.windForce = profile.wind;
    lw.weather.rainIntensity = profile.rain;
    lw.weather.snowIntensity = profile.snow;
    lw.weather.fogDensity = profile.fog;
    lw.weather.ashIntensity = profile.ash;
  } else {
    lw.weather.transition = 0;
  }
}

export function spawnWaterRipple(
  lw: LivingWorldState,
  x: number,
  y?: number,
  maxRadius = 46,
): void {
  let slot = lw.waterRipples.find((r) => !r.active);
  if (!slot) {
    slot = lw.waterRipples[0];
  }
  slot.active = true;
  slot.x = x;
  slot.y = y ?? lw.waterY;
  slot.radius = 5;
  slot.maxRadius = maxRadius;
  slot.maxLife = 0.72;
  slot.life = slot.maxLife;
}

export function triggerCinematic(
  sim: SimulationState,
  kind: CinematicKind,
  title: string,
  subtitle: string,
  focusX: number,
  focusY: number,
  accentColor = '#A855F7',
  duration = 2.4,
  uniqueKey?: string,
): boolean {
  const lw = sim.livingWorld;
  if (!lw) return false;
  if (uniqueKey && lw.cinematicsShown.includes(uniqueKey)) {
    return false;
  }
  if (uniqueKey) {
    lw.cinematicsShown.push(uniqueKey);
  }
  lw.cinematic = {
    active: true,
    kind,
    title,
    subtitle,
    timer: duration,
    duration,
    skippable: true,
    focusX,
    focusY,
    accentColor,
    skipped: false,
  };
  return true;
}

export function skipCinematic(sim: SimulationState): boolean {
  const cin = sim.livingWorld?.cinematic;
  if (!cin || !cin.active || !cin.skippable) return false;
  cin.active = false;
  cin.skipped = true;
  cin.timer = 0;
  return true;
}

export function detectSurfaceKind(
  sim: SimulationState,
  plat: RuntimePlatform | null,
  onMovingBridge: boolean,
): SurfaceKind {
  if (onMovingBridge) return 'wood';
  if (!plat) {
    if (sim.livingWorld && sim.player.y + sim.player.h >= sim.livingWorld.waterY - 12) {
      return 'water';
    }
    return 'stone';
  }
  if (plat.kind === 'fragile_bridge') return 'wood';
  if (plat.kind === 'moving' || plat.kind === 'elevator' || plat.kind === 'gate_barrier') {
    return 'metal';
  }
  if (sim.level.worldId === 'forest') return 'grass';
  if (sim.level.worldId === 'underground') return 'crystal';
  if (sim.level.worldId === 'city') return 'stone';
  if (sim.level.worldId === 'castle') return 'stone';
  return 'crystal';
}

export function resolvePlayerAnimPhase(sim: SimulationState): PlayerAnimPhase {
  const p = sim.player;
  if (p.animState === 'dying' || sim.phase === 'gameover') return 'death';
  if (p.animState === 'ascending' || sim.phase === 'victory') return 'victory';
  if (p.hitFlashTimer > 0.04) return 'hurt';
  if (p.attack.timer > 0 && p.attack.kind !== 'none') return 'attack';
  if ((p.dodgeAnimTimer ?? 0) > 0) return 'dodge';
  if (p.dashTimer > 0) return 'dash';
  if (p.isSliding) return 'slide';
  if (!p.onGround && p.onWallDir !== 0) return 'climb';
  if (!p.onGround) {
    if (p.vy < -15) {
      return p.airJumpsLeft < p.maxAirJumps ? 'double_jump' : 'jump';
    }
    return 'fall';
  }
  if ((p.landTimer ?? 0) > 0) return 'land';
  const absVx = Math.abs(p.vx);
  if (absVx >= 195) return 'run';
  if (absVx >= 22) return 'walk';
  return 'idle';
}

export function resolveEnemyAnimPhase(e: RuntimeEnemy): EnemyAnimPhase {
  if (e.dead) return 'death';
  if (e.hitFlashTimer > 0.03) return 'hurt';
  if (e.state === 'defend') return 'defend';
  if (e.state === 'attack' || e.state === 'telegraph') return 'attack';
  if (e.state === 'search') return 'search';
  if (!e.onGround && e.kind !== 'swooper' && e.kind !== 'demon' && e.kind !== 'sentinel' && e.kind !== 'crusher') {
    return 'jump';
  }
  if (e.state === 'chase' || e.state === 'dodge' || e.state === 'retreat') return 'run';
  if (e.state === 'patrol' && Math.abs(e.vx) > 8) return 'patrol';
  return 'idle';
}

export function igniteTorch(
  sim: SimulationState,
  torch: RuntimeTorch,
  cb: LivingWorldCallbacks,
): boolean {
  if (torch.lit) return false;
  torch.lit = true;
  torch.radius = 195;
  cb.spawnParticles(sim, torch.x, torch.y - 34, 18, '#FBBF24', 35, 165, -140, 2.5, 5.5);
  cb.spawnShockwave(sim, torch.x, torch.y - 32, 86, '#FB923C', 0.42);
  cb.pushEvent(sim, 'torch_ignite', 1);

  if (!torch.energyGranted) {
    torch.energyGranted = true;
    cb.addShadowEnergy(sim, 10);
    cb.spawnFloatingText(sim, torch.x, torch.y - 54, 'TORCH LIT · +10 ENERGY', '#FDE047');
  }

  // Real gameplay interaction: igniting a torch near a hidden wall reveals it!
  for (const hw of sim.hiddenWalls) {
    if (hw.revealed) continue;
    const dist = Math.hypot(hw.x + hw.w * 0.5 - torch.x, hw.y + hw.h * 0.5 - torch.y);
    if (hw.id === torch.revealsHiddenWallId || dist <= 210) {
      hw.revealed = true;
      cb.spawnParticles(sim, hw.x + hw.w * 0.5, hw.y + hw.h * 0.5, 16, '#FDE047', 40, 140, 40, 2.5, 5);
      cb.spawnFloatingText(sim, hw.x + hw.w * 0.5, hw.y - 14, 'SECRET ILLUMINATED!', '#FDE047');
      cb.pushEvent(sim, 'secret', 1);
      triggerCinematic(
        sim,
        'secret_discovery',
        'HIDDEN PASSAGE REVEALED',
        'Ancient torchlight unveils a forgotten chamber',
        hw.x + hw.w * 0.5,
        hw.y + hw.h * 0.5,
        '#FBBF24',
        2.1,
        `secret_${hw.id}`,
      );
      cb.pushEvent(sim, 'cinematic_cue', 0.7);
    }
  }
  return true;
}

export function toggleMovingBridge(
  sim: SimulationState,
  bridge: RuntimeMovingBridge,
  extend: boolean,
  cb: LivingWorldCallbacks,
): void {
  if (bridge.extended === extend) return;
  bridge.extended = extend;
  cb.pushEvent(sim, 'bridge_move', 0.9);
  cb.spawnParticles(sim, bridge.x + bridge.w * 0.5, bridge.y, 10, '#94A3B8', 25, 110, 120, 2, 4);
  if (extend) {
    cb.spawnFloatingText(sim, bridge.x + bridge.w * 0.5, bridge.y - 20, 'BRIDGE EXTENDED', '#38BDF8');
  }
}

export function getWalkableMovingBridge(
  sim: SimulationState,
  x: number,
  y: number,
  w: number,
  h: number,
  prevBottom: number,
): RuntimeMovingBridge | null {
  const lw = sim.livingWorld;
  if (!lw) return null;
  for (const br of lw.movingBridges) {
    if (br.extendProgress < 0.45) continue;
    const activeW = br.w * br.extendProgress;
    if (
      x < br.x + activeW &&
      x + w > br.x &&
      y < br.y + br.h &&
      y + h > br.y &&
      prevBottom <= br.y + 20
    ) {
      return br;
    }
  }
  return null;
}

export function stepLivingWorld(
  sim: SimulationState,
  input: InputState,
  dt: number,
  cb: LivingWorldCallbacks,
): void {
  const lw = sim.livingWorld;
  if (!lw) return;

  // 1. Skippable Cinematic update
  if (lw.cinematic && lw.cinematic.active) {
    if (input.skipCinematicJustPressed) {
      skipCinematic(sim);
    } else {
      lw.cinematic.timer = Math.max(0, lw.cinematic.timer - dt);
      if (lw.cinematic.timer <= 0) {
        lw.cinematic.active = false;
      }
    }
  }

  // 2. Dynamic Weather transitions & Wind physics
  const w = lw.weather;
  if (w.target !== sim.weather) {
    setDynamicWeather(sim, sim.weather, false);
  }
  w.cycleTimer -= dt;
  if (w.cycleTimer <= 0 && sim.gameMode === 'campaign' && !sim.boss) {
    const cycle = WORLD_WEATHER_CYCLES[lw.worldId] ?? WORLD_WEATHER_CYCLES.forest;
    const curIdx = cycle.indexOf(w.target);
    const nextKind = cycle[(curIdx + 1) % cycle.length];
    setDynamicWeather(sim, nextKind, false);
    w.cycleTimer = 28;
  }

  const targetProfile = getWeatherProfile(w.target);
  const lerpRate = Math.min(1, dt * 0.7);
  w.transition = Math.min(1, w.transition + dt * 0.45);
  if (w.transition >= 1) {
    w.current = w.target;
  }
  const gust = Math.sin(sim.elapsedTime * 1.15) * 0.14 + Math.cos(sim.elapsedTime * 0.47) * 0.08;
  w.windTarget = Math.max(0.05, Math.min(1.25, targetProfile.wind + gust));
  w.windForce += (w.windTarget - w.windForce) * Math.min(1, dt * 2.2);
  w.rainIntensity += (targetProfile.rain - w.rainIntensity) * lerpRate;
  w.snowIntensity += (targetProfile.snow - w.snowIntensity) * lerpRate;
  w.fogDensity += (targetProfile.fog - w.fogDensity) * lerpRate;
  w.ashIntensity += (targetProfile.ash - w.ashIntensity) * lerpRate;
  w.lightningFlash = sim.lightningFlash;

  // 3. Dynamic Day/Night Lighting Cycle (smooth gradual progression ~180s full cycle)
  const nextTime = (lw.lighting.timeOfDay + dt * 0.0055) % 1;
  lw.lighting = computeDayNightLighting(nextTime, lw.worldId);

  // 4. Clouds drift with wind
  const levelSpan = Math.max(1200, sim.level.width + 260);
  for (const c of lw.clouds) {
    c.x += (c.speed * (0.7 + w.windForce * 0.85)) * dt;
    if (c.x > levelSpan) c.x = -c.w - 40;
  }

  // 5. Ambient Creatures (birds, bats, wisps, night fireflies)
  const p = sim.player;
  const px = p.x + p.w * 0.5;
  const py = p.y + p.h * 0.5;

  for (const cr of lw.creatures) {
    if (!cr.active) continue;
    cr.phase += dt * (cr.kind === 'firefly' ? 3.2 : 7.5);
    if (cr.kind === 'firefly') {
      cr.x += (cr.vx + Math.sin(cr.phase) * 14 + w.windForce * 6) * dt;
      cr.y += (cr.vy + Math.cos(cr.phase * 1.3) * 11) * dt;
      if (cr.x < 30) cr.x = sim.level.width - 40;
      if (cr.x > sim.level.width - 30) cr.x = 40;
      if (cr.y < 140) cr.vy = Math.abs(cr.vy) + 4;
      if (cr.y > lw.waterY - 40) cr.vy = -Math.abs(cr.vy) - 4;
    } else {
      cr.x += (cr.vx + w.windForce * 16) * dt;
      cr.y += Math.sin(cr.phase * 0.55) * 18 * dt;
      if (cr.x > sim.level.width + 80) cr.x = -60;
      if (cr.x < -80) cr.x = sim.level.width + 60;
    }
  }

  // Occasional bird chirp ambience in daytime forest/city
  lw.ambientChirpTimer -= dt;
  if (lw.ambientChirpTimer <= 0) {
    lw.ambientChirpTimer = 7.5 + seededNoise(sim.elapsedTime * 13) * 6.5;
    if (
      (lw.worldId === 'forest' || lw.worldId === 'city') &&
      lw.lighting.phase !== 'night' &&
      w.rainIntensity < 0.6
    ) {
      cb.pushEvent(sim, 'bird_chirp', 0.45);
    }
  }

  // 6. Pooled Falling Leaves / Snowflakes / Embers
  const activeLeafKind: AmbientLeaf['kind'] =
    w.snowIntensity > 0.35
      ? 'snow'
      : w.ashIntensity > 0.35 || lw.worldId === 'shadow'
        ? 'ember'
        : lw.worldId === 'forest'
          ? 'leaf'
          : 'petal';
  for (const lf of lw.leaves) {
    if (!lf.active) continue;
    lf.kind = activeLeafKind;
    const flutter = Math.sin(sim.elapsedTime * 2.4 + lf.rot) * 24;
    lf.x += (lf.vx + w.windForce * 62 + flutter) * dt;
    lf.y += (lf.vy * (lf.kind === 'snow' ? 0.72 : 1)) * dt;
    lf.rot += lf.rotSpeed * dt;
    if (lf.y > lw.waterY + 18) {
      lf.y = -18;
      lf.x = (lf.x + 280) % Math.max(960, sim.level.width);
    }
    if (lf.x > sim.level.width + 40) lf.x = -20;
    if (lf.x < -40) lf.x = sim.level.width + 20;
  }

  // 7. Swaying Grass + Player Movement Bend
  for (const gt of lw.grassTufts) {
    let targetBend = Math.sin(sim.elapsedTime * (2.2 + w.windForce * 2.1) + gt.phase) * (0.28 + w.windForce * 0.55);
    const dx = gt.x - px;
    const dy = gt.y - (p.y + p.h);
    if (Math.abs(dx) < 28 && Math.abs(dy) < 22) {
      targetBend += (dx >= 0 ? 0.85 : -0.85) + (p.vx / 320) * 0.45;
    }
    gt.bend += (targetBend - gt.bend) * Math.min(1, dt * 11);
  }

  // 8. Interactive Attack/Movement-Reactive Foliage
  const attacking = p.attack.timer > 0 && p.attack.kind !== 'none';
  for (const fol of lw.foliage) {
    fol.cooldown = Math.max(0, fol.cooldown - dt);
    const windRest = Math.sin(sim.elapsedTime * (2.0 + w.windForce * 2.4) + fol.x * 0.02) * (0.18 + w.windForce * 0.4);
    const springForce = (windRest - fol.bend) * 28 - fol.bendVel * 5.2;
    fol.bendVel += springForce * dt;
    fol.bend = Math.max(-1.35, Math.min(1.35, fol.bend + fol.bendVel * dt));

    const fcx = fol.x + fol.w * 0.5;
    const fcy = fol.y + fol.h * 0.5;
    // Slash reaction
    if (
      attacking &&
      fol.cooldown <= 0 &&
      p.attack.hitboxX < fol.x + fol.w &&
      p.attack.hitboxX + p.attack.hitboxW > fol.x &&
      p.attack.hitboxY < fol.y + fol.h &&
      p.attack.hitboxY + p.attack.hitboxH > fol.y
    ) {
      fol.bendVel += p.facing * 12;
      fol.cooldown = 0.45;
      cb.spawnParticles(sim, fcx, fcy, 8, fol.color, 40, 145, 160, 2, 4.5);
      cb.pushEvent(sim, 'foliage_rustle', 0.8);
    } else if (
      fol.cooldown <= 0 &&
      Math.abs(p.vx) > 85 &&
      Math.abs(px - fcx) < 24 &&
      Math.abs(py - fcy) < 28
    ) {
      fol.bendVel += Math.sign(p.vx) * 6.5;
      fol.cooldown = 0.55;
      cb.spawnParticles(sim, fcx, fcy, 4, fol.color, 20, 85, 120, 1.8, 3.5);
      cb.pushEvent(sim, 'foliage_rustle', 0.45);
    }
  }

  // 9. Interactive Torches (flicker + ignite via attack, dash-flame, or [E] interact)
  for (const torch of lw.torches) {
    torch.flickerPhase += dt * (7.5 + w.windForce * 3.5);
    if (!torch.lit) {
      const tcx = torch.x;
      const tcy = torch.y - 26;
      const dist = Math.hypot(px - tcx, py - tcy);
      const hitByAttack =
        attacking &&
        p.attack.hitboxX < tcx + 22 &&
        p.attack.hitboxX + p.attack.hitboxW > tcx - 22 &&
        p.attack.hitboxY < torch.y &&
        p.attack.hitboxY + p.attack.hitboxH > torch.y - 54;
      const triggeredByInteract = Boolean(input.interactJustPressed) && dist <= 78;
      if (hitByAttack || triggeredByInteract) {
        igniteTorch(sim, torch, cb);
      }
    }
  }

  // 10. Interactive Moving Bridges (driven by switches, levers, or direct proximity switch trigger)
  for (const br of lw.movingBridges) {
    let shouldExtend = br.extended;
    if (br.triggerSwitchId) {
      const sw = sim.switches.find((s) => s.id === br.triggerSwitchId);
      if (sw && sw.activated) shouldExtend = true;
    }
    if (br.triggerLeverId) {
      const lv = sim.levers.find((l) => l.id === br.triggerLeverId);
      if (lv && lv.pulled) shouldExtend = true;
    }
    // Also allow player to extend an unlinked drawbridge by pressing [E] or attacking near its anchor post
    if (!shouldExtend) {
      const anchorDist = Math.hypot(px - br.x, py - (br.y - 16));
      const hitAnchor =
        attacking &&
        p.attack.hitboxX < br.x + 28 &&
        p.attack.hitboxX + p.attack.hitboxW > br.x - 28 &&
        p.attack.hitboxY < br.y + 18 &&
        p.attack.hitboxY + p.attack.hitboxH > br.y - 44;
      if ((Boolean(input.interactJustPressed) && anchorDist <= 82) || hitAnchor) {
        shouldExtend = true;
      }
    }
    if (shouldExtend !== br.extended) {
      toggleMovingBridge(sim, br, shouldExtend, cb);
    }
    const targetProg = br.extended ? 1 : 0;
    if (br.extendProgress !== targetProg) {
      const step = dt * 1.65;
      if (br.extendProgress < targetProg) {
        br.extendProgress = Math.min(targetProg, br.extendProgress + step);
      } else {
        br.extendProgress = Math.max(targetProg, br.extendProgress - step);
      }
    }
  }

  // 11. Waterfalls, Water Proximity & Pooled Water Ripples
  let closestWaterDist = Math.abs(lw.waterY - (p.y + p.h));
  for (const wf of lw.waterfalls) {
    wf.phase += dt * 4.2;
    const d = Math.hypot(px - wf.x, py - Math.min(wf.bottomY, Math.max(wf.topY, py)));
    if (d < closestWaterDist) closestWaterDist = d;
    // Ambient mist ripples at waterfall base
    if (Math.floor((sim.elapsedTime - dt) * 2.2) !== Math.floor(sim.elapsedTime * 2.2)) {
      spawnWaterRipple(lw, wf.x + (seededNoise(sim.elapsedTime * 7 + wf.x) - 0.5) * wf.width, lw.waterY, 34);
    }
  }
  lw.waterProximity = Math.max(0, Math.min(1, 1 - closestWaterDist / 360));

  // Player / Enemy Water Splash interaction
  if (p.y + p.h >= lw.waterY - 14 && Math.abs(p.vy) > 110) {
    spawnWaterRipple(lw, px, lw.waterY, 54);
    cb.spawnParticles(sim, px, lw.waterY, 10, '#7DD3FC', 45, 165, 320, 2, 4.5);
    cb.pushEvent(sim, 'water_splash', Math.min(1, Math.abs(p.vy) / 420));
  }
  for (const rip of lw.waterRipples) {
    if (!rip.active) continue;
    rip.life -= dt;
    if (rip.life <= 0) {
      rip.active = false;
      continue;
    }
    const prog = 1 - rip.life / Math.max(0.01, rip.maxLife);
    rip.radius = 5 + prog * (rip.maxRadius - 5);
  }

  // 12. 15-State Player Animation State Machine + Surface-based Footsteps
  p.landTimer = Math.max(0, (p.landTimer ?? 0) - dt);
  if ((p.landingImpact ?? 0) > 0.15 && p.onGround && p.landTimer <= 0) {
    p.landTimer = 0.16;
    p.landingImpact = 0;
  }
  p.dodgeAnimTimer = Math.max(0, (p.dodgeAnimTimer ?? 0) - dt);
  if (p.dodgeWindowTimer > 0.08 && p.dashTimer <= 0) {
    p.dodgeAnimTimer = Math.max(p.dodgeAnimTimer, 0.14);
  }

  const nextPhase = resolvePlayerAnimPhase(sim);
  if (p.animPhase !== nextPhase) {
    p.prevAnimPhase = p.animPhase ?? 'idle';
    p.animPhase = nextPhase;
    p.animBlend = 0;
  } else {
    p.animBlend = Math.min(1, (p.animBlend ?? 1) + dt * 9.5);
  }
  p.animCycle = ((p.animCycle ?? 0) + dt * (nextPhase === 'run' ? 11.5 : nextPhase === 'walk' ? 7.2 : 3.4)) % (Math.PI * 200);

  // Detect standing platform for surface-based footsteps
  let standingPlat: RuntimePlatform | null = null;
  let onBridge = false;
  if (p.onGround) {
    for (const br of lw.movingBridges) {
      if (
        br.extendProgress >= 0.45 &&
        p.x + p.w > br.x &&
        p.x < br.x + br.w * br.extendProgress &&
        Math.abs(p.y + p.h - br.y) <= 8
      ) {
        onBridge = true;
        break;
      }
    }
    if (!onBridge) {
      for (const plat of sim.platforms) {
        if (
          p.x + p.w > plat.x &&
          p.x < plat.x + plat.w &&
          Math.abs(p.y + p.h - plat.y) <= 8
        ) {
          standingPlat = plat;
          break;
        }
      }
    }
  }
  p.surfaceKind = detectSurfaceKind(sim, standingPlat, onBridge);

  // Replace generic footstep event with rich surface-based footstep event
  for (let i = 0; i < sim.events.length; i++) {
    if (sim.events[i].type === 'footstep') {
      const surfaceEvent: GameEventType =
        p.surfaceKind === 'grass'
          ? 'footstep_grass'
          : p.surfaceKind === 'wood'
            ? 'footstep_wood'
            : p.surfaceKind === 'crystal'
              ? 'footstep_crystal'
              : p.surfaceKind === 'metal'
                ? 'footstep_metal'
                : 'footstep_stone';
      sim.events[i].type = surfaceEvent;
    }
  }

  // 13. 9-State Enemy Animation State Machine + Enemy Footstep Audio
  for (const e of sim.enemies) {
    const nextEnemyAnim = resolveEnemyAnimPhase(e);
    if (e.animKind !== nextEnemyAnim) {
      e.animKind = nextEnemyAnim;
      e.animBlend = 0;
    } else {
      e.animBlend = Math.min(1, (e.animBlend ?? 1) + dt * 8.5);
    }

    if (!e.dead && e.onGround && (nextEnemyAnim === 'patrol' || nextEnemyAnim === 'run')) {
      e.enemyStepTimer = (e.enemyStepTimer ?? 0) - dt;
      if (e.enemyStepTimer <= 0) {
        e.enemyStepTimer = nextEnemyAnim === 'run' ? 0.26 : 0.46;
        const distToPlayer = Math.hypot(e.x - p.x, e.y - p.y);
        if (distToPlayer < 420) {
          cb.pushEvent(sim, 'enemy_step', Math.max(0.15, 1 - distToPlayer / 420));
        }
      }
    }
  }
}
