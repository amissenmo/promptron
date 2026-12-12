/**
 * Pure autonomous generative pixel field engine for touch-only mobile & tablet backgrounds.
 *
 * Combines:
 * 1. Smoothly drifting virtual attractors with randomized target retargeting (infinite non-repeating paths)
 * 2. Expanding soft circular wave ripples spawned organically across the grid
 * 3. Glowing pixel clusters & constellation-like wandering trails that morph, fade, and respawn forever
 *
 * Decoupled from DOM/Canvas APIs so all animation physics and palette calculations can be unit-tested.
 */

export const PIXEL_ENGINE_TARGET_FPS = 30;
export const PIXEL_ENGINE_FRAME_INTERVAL_MS = 1000 / PIXEL_ENGINE_TARGET_FPS;
export const PIXEL_ENGINE_MAX_DPR = 2;
export const PIXEL_ENGINE_MAX_ATTRACTORS = 3;
export const PIXEL_ENGINE_MAX_RIPPLES = 4;
export const PIXEL_ENGINE_MAX_CLUSTERS = 7;

export interface PaletteColor {
  rgb: [number, number, number];
  fillAlphaMax: number;
  borderAlphaMax: number;
  auraAlphaMax: number;
}

export const LIGHT_PIXEL_PALETTE: PaletteColor[] = [
  { rgb: [26, 115, 232], fillAlphaMax: 0.22, borderAlphaMax: 0.46, auraAlphaMax: 0.14 }, // Google Blue
  { rgb: [16, 163, 127], fillAlphaMax: 0.19, borderAlphaMax: 0.42, auraAlphaMax: 0.12 }, // OpenAI Emerald
  { rgb: [139, 92, 246], fillAlphaMax: 0.2, borderAlphaMax: 0.42, auraAlphaMax: 0.12 }, // Gemini Violet
  { rgb: [217, 119, 87], fillAlphaMax: 0.19, borderAlphaMax: 0.4, auraAlphaMax: 0.11 }, // Claude Terracotta
];

export const DARK_PIXEL_PALETTE: PaletteColor[] = [
  { rgb: [59, 130, 246], fillAlphaMax: 0.28, borderAlphaMax: 0.56, auraAlphaMax: 0.18 }, // Luminous Blue
  { rgb: [45, 212, 191], fillAlphaMax: 0.24, borderAlphaMax: 0.5, auraAlphaMax: 0.15 }, // Luminous Teal
  { rgb: [167, 139, 250], fillAlphaMax: 0.26, borderAlphaMax: 0.52, auraAlphaMax: 0.16 }, // Luminous Violet
  { rgb: [251, 146, 60], fillAlphaMax: 0.22, borderAlphaMax: 0.46, auraAlphaMax: 0.14 }, // Warm Amber/Terracotta
];

export function getPixelPalette(isDark: boolean): PaletteColor[] {
  return isDark ? DARK_PIXEL_PALETTE : LIGHT_PIXEL_PALETTE;
}

export function formatRgba(rgb: [number, number, number], alpha: number): string {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamped.toFixed(3)})`;
}

export interface VirtualAttractor {
  x: number; // normalized [0, cols]
  y: number; // normalized [0, rows]
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  radius: number; // in grid cell units
  colorIndex: number;
  phase: number;
  retargetTimer: number;
}

export interface WaveRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number; // cells per second
  age: number;
  duration: number;
  colorIndex: number;
}

export interface ConstellationCluster {
  col: number;
  row: number;
  colorIndex: number;
  age: number;
  lifetime: number;
  stepTimer: number;
  stepInterval: number;
  trail: Array<{ col: number; row: number; energy: number }>;
}

export interface PixelFieldState {
  cols: number;
  rows: number;
  elapsed: number;
  rippleSpawnTimer: number;
  attractors: VirtualAttractor[];
  ripples: WaveRipple[];
  clusters: ConstellationCluster[];
}

export interface LitPixelCell {
  col: number;
  row: number;
  intensity: number; // [0, 1]
  colorIndex: number;
}

export interface ConstellationLink {
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  intensity: number;
  colorIndex: number;
}

export type RngFn = () => number;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function spawnCluster(
  cols: number,
  rows: number,
  rng: RngFn,
  paletteLen: number
): ConstellationCluster {
  const col = Math.floor(rng() * cols);
  const row = Math.floor(rng() * rows);
  return {
    col,
    row,
    colorIndex: Math.floor(rng() * paletteLen),
    age: 0,
    lifetime: 4.5 + rng() * 4.5,
    stepTimer: 0,
    stepInterval: 0.42 + rng() * 0.45,
    trail: [{ col, row, energy: 0.85 }],
  };
}

function spawnRipple(
  cols: number,
  rows: number,
  rng: RngFn,
  paletteLen: number
): WaveRipple {
  const duration = 3.2 + rng() * 2.4;
  const maxRadius = 2.6 + rng() * 2.8;
  return {
    x: rng() * cols,
    y: rng() * rows,
    radius: 0.15,
    maxRadius,
    speed: maxRadius / duration,
    age: 0,
    duration,
    colorIndex: Math.floor(rng() * paletteLen),
  };
}

/**
 * Initializes the autonomous generative pixel field state.
 */
export function createPixelFieldState(
  cols: number,
  rows: number,
  rng: RngFn = Math.random
): PixelFieldState {
  const safeCols = Math.max(4, Math.floor(cols));
  const safeRows = Math.max(4, Math.floor(rows));
  const paletteLen = LIGHT_PIXEL_PALETTE.length;

  const attractors: VirtualAttractor[] = Array.from(
    { length: PIXEL_ENGINE_MAX_ATTRACTORS },
    (_, idx) => ({
      x: rng() * safeCols,
      y: rng() * safeRows,
      targetX: rng() * safeCols,
      targetY: rng() * safeRows,
      vx: (rng() - 0.5) * 0.8,
      vy: (rng() - 0.5) * 0.8,
      radius: 1.9 + rng() * 1.2,
      colorIndex: idx % paletteLen,
      phase: rng() * Math.PI * 2,
      retargetTimer: 2.5 + rng() * 4,
    })
  );

  const ripples: WaveRipple[] = [
    spawnRipple(safeCols, safeRows, rng, paletteLen),
  ];

  const clusters: ConstellationCluster[] = Array.from(
    { length: PIXEL_ENGINE_MAX_CLUSTERS },
    () => {
      const c = spawnCluster(safeCols, safeRows, rng, paletteLen);
      c.age = rng() * c.lifetime * 0.65;
      return c;
    }
  );

  return {
    cols: safeCols,
    rows: safeRows,
    elapsed: 0,
    rippleSpawnTimer: 1.4 + rng() * 1.6,
    attractors,
    ripples,
    clusters,
  };
}

/**
 * Advances the pixel field simulation by `dtSeconds` (clamped safely to avoid spikes after tab sleep).
 */
export function stepPixelFieldState(
  state: PixelFieldState,
  dtSeconds: number,
  rng: RngFn = Math.random
): PixelFieldState {
  const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 0.033, 0.001, 0.12);
  const { cols, rows } = state;
  const paletteLen = LIGHT_PIXEL_PALETTE.length;

  state.elapsed += dt;

  // 1. Update smoothly drifting virtual attractors with organic retargeting
  for (const attr of state.attractors) {
    attr.phase += dt * 0.85;
    attr.retargetTimer -= dt;

    const dx = attr.targetX - attr.x;
    const dy = attr.targetY - attr.y;
    const dist = Math.hypot(dx, dy);

    if (attr.retargetTimer <= 0 || dist < 0.75) {
      attr.targetX = clamp(rng() * cols, 0.5, cols - 0.5);
      attr.targetY = clamp(rng() * rows, 0.5, rows - 0.5);
      attr.retargetTimer = 3.2 + rng() * 4.2;
      if (rng() > 0.65) {
        attr.colorIndex = Math.floor(rng() * paletteLen);
      }
    }

    const steerX = (attr.targetX - attr.x) * 0.45 + Math.cos(attr.phase) * 0.35;
    const steerY = (attr.targetY - attr.y) * 0.45 + Math.sin(attr.phase * 0.83) * 0.35;

    attr.vx = attr.vx * 0.92 + steerX * dt * 2.1;
    attr.vy = attr.vy * 0.92 + steerY * dt * 2.1;

    // Limit velocity for calm ambient aesthetic
    const speed = Math.hypot(attr.vx, attr.vy);
    const maxSpeed = 1.65;
    if (speed > maxSpeed) {
      attr.vx = (attr.vx / speed) * maxSpeed;
      attr.vy = (attr.vy / speed) * maxSpeed;
    }

    attr.x = clamp(attr.x + attr.vx * dt, 0, cols);
    attr.y = clamp(attr.y + attr.vy * dt, 0, rows);
  }

  // 2. Update & organically spawn expanding soft wave ripples
  state.rippleSpawnTimer -= dt;
  if (
    state.rippleSpawnTimer <= 0 &&
    state.ripples.length < PIXEL_ENGINE_MAX_RIPPLES
  ) {
    state.ripples.push(spawnRipple(cols, rows, rng, paletteLen));
    state.rippleSpawnTimer = 1.8 + rng() * 2.2;
  }

  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const r = state.ripples[i];
    r.age += dt;
    r.radius += r.speed * dt;
    if (r.age >= r.duration || r.radius >= r.maxRadius) {
      state.ripples.splice(i, 1);
    }
  }

  // 3. Update glowing pixel clusters & constellation trails (infinite morph & respawn)
  const neighborSteps: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];

  for (let i = 0; i < state.clusters.length; i++) {
    const cluster = state.clusters[i];
    cluster.age += dt;
    cluster.stepTimer += dt;

    // Decay trail nodes smoothly
    for (let j = cluster.trail.length - 1; j >= 0; j--) {
      cluster.trail[j].energy -= dt * 0.42;
      if (cluster.trail[j].energy <= 0.04) {
        cluster.trail.splice(j, 1);
      }
    }

    // Wander to an adjacent cell to form organic constellation trails
    if (cluster.stepTimer >= cluster.stepInterval) {
      cluster.stepTimer = 0;
      const [dc, dr] =
        neighborSteps[Math.floor(rng() * neighborSteps.length)] || [1, 0];
      cluster.col = clamp(cluster.col + dc, 0, cols - 1);
      cluster.row = clamp(cluster.row + dr, 0, rows - 1);
      cluster.trail.unshift({
        col: cluster.col,
        row: cluster.row,
        energy: 0.92,
      });
      if (cluster.trail.length > 5) {
        cluster.trail.pop();
      }
    }

    // Respawn cluster seamlessly when lifecycle ends
    if (cluster.age >= cluster.lifetime) {
      state.clusters[i] = spawnCluster(cols, rows, rng, paletteLen);
    }
  }

  return state;
}

/**
 * Computes active glowing grid cells and faint constellation connector lines
 * for the current simulation frame.
 */
export function computePixelFieldFrame(state: PixelFieldState): {
  cells: LitPixelCell[];
  links: ConstellationLink[];
} {
  const { cols, rows } = state;
  const cellMap = new Map<number, LitPixelCell>();

  const accumulate = (
    col: number,
    row: number,
    intensity: number,
    colorIndex: number
  ) => {
    if (col < 0 || col >= cols || row < 0 || row >= rows || intensity <= 0.03) {
      return;
    }
    const key = row * cols + col;
    const existing = cellMap.get(key);
    if (!existing) {
      cellMap.set(key, {
        col,
        row,
        intensity: clamp(intensity, 0, 1),
        colorIndex,
      });
    } else {
      const nextIntensity = clamp(
        Math.max(existing.intensity, intensity) +
          Math.min(existing.intensity, intensity) * 0.35,
        0,
        1
      );
      if (intensity > existing.intensity) {
        existing.colorIndex = colorIndex;
      }
      existing.intensity = nextIntensity;
    }
  };

  // A. Drifting attractors softly light nearby cells
  for (const attr of state.attractors) {
    const minC = Math.max(0, Math.floor(attr.x - attr.radius));
    const maxC = Math.min(cols - 1, Math.ceil(attr.x + attr.radius));
    const minR = Math.max(0, Math.floor(attr.y - attr.radius));
    const maxR = Math.min(rows - 1, Math.ceil(attr.y + attr.radius));

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const d = Math.hypot(c + 0.5 - attr.x, r + 0.5 - attr.y);
        if (d < attr.radius) {
          const falloff = 1 - d / attr.radius;
          accumulate(c, r, falloff * falloff * 0.68, attr.colorIndex);
        }
      }
    }
  }

  // B. Soft expanding circular wave ripples
  for (const ripple of state.ripples) {
    const lifeProgress = clamp(ripple.age / ripple.duration, 0, 1);
    const fade = Math.sin(lifeProgress * Math.PI); // 0 -> 1 -> 0 smooth envelope
    const ringThickness = 0.85;
    const minC = Math.max(0, Math.floor(ripple.x - ripple.radius - ringThickness));
    const maxC = Math.min(cols - 1, Math.ceil(ripple.x + ripple.radius + ringThickness));
    const minR = Math.max(0, Math.floor(ripple.y - ripple.radius - ringThickness));
    const maxR = Math.min(rows - 1, Math.ceil(ripple.y + ripple.radius + ringThickness));

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const dist = Math.hypot(c + 0.5 - ripple.x, r + 0.5 - ripple.y);
        const delta = Math.abs(dist - ripple.radius);
        if (delta < ringThickness) {
          const ringStrength = (1 - delta / ringThickness) * fade * 0.65;
          accumulate(c, r, ringStrength, ripple.colorIndex);
        }
      }
    }
  }

  // C. Glowing pixel clusters & constellation trail connections
  const links: ConstellationLink[] = [];
  for (const cluster of state.clusters) {
    const lifeRatio = clamp(cluster.age / cluster.lifetime, 0, 1);
    const envelope = Math.sin(lifeRatio * Math.PI);

    for (let i = 0; i < cluster.trail.length; i++) {
      const node = cluster.trail[i];
      const strength = node.energy * envelope * 0.82;
      accumulate(node.col, node.row, strength, cluster.colorIndex);

      if (i > 0) {
        const prev = cluster.trail[i - 1];
        const linkStrength = Math.min(node.energy, prev.energy) * envelope * 0.55;
        if (linkStrength > 0.06) {
          links.push({
            fromCol: prev.col,
            fromRow: prev.row,
            toCol: node.col,
            toRow: node.row,
            intensity: linkStrength,
            colorIndex: cluster.colorIndex,
          });
        }
      }
    }
  }

  return {
    cells: Array.from(cellMap.values()),
    links,
  };
}
