import { gaussianBlurKDE } from '../dsa/GaussianKDE';
import { AggregateEvent, HeatmapLayer, PlayerData } from '../types';

export const GRID_SIZE = 128;
const KDE_RES = 512;

/** Sum multiple sparse [cellIndex, count] arrays into a dense 128x128 Float32Array. */
export function sumGrids(grids: [number, number][][]): Float32Array {
  const out = new Float32Array(GRID_SIZE * GRID_SIZE);
  for (const grid of grids) {
    for (const [idx, count] of grid) {
      if (idx >= 0 && idx < out.length) {
        out[idx] += count;
      }
    }
  }
  return out;
}

/** Sum 30s time-bucketed sparse traffic arrays [tBucket, cellIdx, count] inside timeRange. */
export function sumTimedTrafficGrids(
  timedArrays: [number, number, number][][],
  timeRange: [number, number]
): Float32Array {
  const out = new Float32Array(GRID_SIZE * GRID_SIZE);
  const [tMin, tMax] = timeRange;
  // A 30s bucket [tb, tb + 30) overlaps [tMin, tMax] if tb + 29 >= tMin && tb <= tMax
  for (const arr of timedArrays) {
    for (const [tb, idx, count] of arr) {
      if (tb + 29 < tMin || tb > tMax) continue;
      if (idx >= 0 && idx < out.length) {
        out[idx] += count;
      }
    }
  }
  return out;
}

/**
 * Convert UV [0, 1] into 128x128 image-space grid index.
 * Row 0 is top of image (v = 1), matching preprocess.py and screen_y = (1 - v) * H.
 */
export function uvToGridIndex(u: number, v: number): number {
  const col = Math.min(Math.max(Math.floor(u * GRID_SIZE), 0), GRID_SIZE - 1);
  const row = Math.min(Math.max(Math.floor((1 - v) * GRID_SIZE), 0), GRID_SIZE - 1);
  return row * GRID_SIZE + col;
}

/** Build a 128x128 grid dynamically from filtered Explore AggregateEvents. */
export function buildExploreGridFromEvents(
  events: AggregateEvent[],
  layer: Exclude<HeatmapLayer, 'off' | 'traffic'>,
  timeRange: [number, number],
  showDuplicates: boolean,
  actors: { humans: boolean; bots: boolean },
  allowedMatchIds?: Set<string> | null
): Float32Array {
  const out = new Float32Array(GRID_SIZE * GRID_SIZE);
  const [tMin, tMax] = timeRange;

  for (const ev of events) {
    if (ev.isBot && !actors.bots) continue;
    if (!ev.isBot && !actors.humans) continue;
    if (!showDuplicates && ev.isDup) continue;
    if (ev.t < tMin || ev.t > tMax) continue;
    if (allowedMatchIds && !allowedMatchIds.has(ev.matchId)) continue;

    const idx = uvToGridIndex(ev.u, ev.v);
    if (layer === 'kill' && (ev.code === 'K' || ev.code === 'BK')) out[idx] += 1;
    else if (layer === 'death' && (ev.code === 'D' || ev.code === 'BD' || ev.code === 'S')) out[idx] += 1;
    else if (layer === 'storm' && ev.code === 'S') out[idx] += 1;
    else if (layer === 'loot' && ev.code === 'L') out[idx] += 1;
  }

  return out;
}

/** Build a 128x128 grid from a single match's players & events. */
export function buildMatchGrid(
  players: PlayerData[],
  layer: Exclude<HeatmapLayer, 'off'>,
  showDuplicates: boolean,
  actors: { humans: boolean; bots: boolean },
  actorSplit: 'human' | 'bot' | 'both'
): Float32Array {
  const out = new Float32Array(GRID_SIZE * GRID_SIZE);

  for (const player of players) {
    if (player.bot && !actors.bots) continue;
    if (!player.bot && !actors.humans) continue;

    if (layer === 'traffic') {
      if (actorSplit === 'human' && player.bot) continue;
      if (actorSplit === 'bot' && !player.bot) continue;
      for (const [, u, v] of player.path) {
        out[uvToGridIndex(u, v)] += 1;
      }
      continue;
    }

    for (const [, u, v, code, dup] of player.ev) {
      if (!showDuplicates && dup === 1) continue;
      const idx = uvToGridIndex(u, v);
      if (layer === 'kill' && (code === 'K' || code === 'BK')) out[idx] += 1;
      else if (layer === 'death' && (code === 'D' || code === 'BD' || code === 'S')) out[idx] += 1;
      else if (layer === 'storm' && code === 'S') out[idx] += 1;
      else if (layer === 'loot' && code === 'L') out[idx] += 1;
    }
  }

  return out;
}

type ColorStop = [number, number, number, number];

function buildLutFromStops(stops: ColorStop[]): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s0 = stops[0];
    let s1 = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) {
      if (t >= stops[k][0] && t <= stops[k + 1][0]) {
        s0 = stops[k];
        s1 = stops[k + 1];
        break;
      }
    }
    const span = s1[0] - s0[0] || 1;
    const f = (t - s0[0]) / span;
    lut[i * 4 + 0] = Math.round(s0[1] + f * (s1[1] - s0[1]));
    lut[i * 4 + 1] = Math.round(s0[2] + f * (s1[2] - s0[2]));
    lut[i * 4 + 2] = Math.round(s0[3] + f * (s1[3] - s0[3]));
    lut[i * 4 + 3] = i <= 2 ? 0 : Math.min(255, Math.round(Math.pow(t, 0.62) * 245));
  }
  return lut;
}

const LAYER_STOPS: Record<Exclude<HeatmapLayer, 'off'>, { stops: ColorStop[]; css: string }> = {
  traffic: {
    stops: [
      [0.0, 10, 18, 36],
      [0.2, 0, 145, 234],
      [0.48, 0, 229, 255],
      [0.76, 160, 255, 60],
      [1.0, 210, 255, 0],
    ],
    css: 'linear-gradient(90deg, #0a1224, #0091ea, #00e5ff, #a0ff3c, #d2ff00)',
  },
  kill: {
    stops: [
      [0.0, 24, 10, 16],
      [0.22, 183, 28, 28],
      [0.52, 255, 109, 0],
      [0.8, 255, 23, 68],
      [1.0, 255, 138, 178],
    ],
    css: 'linear-gradient(90deg, #180a10, #b71c1c, #ff6d00, #ff1744, #ff8ab2)',
  },
  death: {
    stops: [
      [0.0, 22, 12, 8],
      [0.25, 191, 54, 12],
      [0.58, 255, 109, 0],
      [0.85, 255, 171, 64],
      [1.0, 255, 229, 127],
    ],
    css: 'linear-gradient(90deg, #160c08, #bf360c, #ff6d00, #ffab40, #ffe57f)',
  },
  storm: {
    stops: [
      [0.0, 16, 8, 28],
      [0.24, 98, 0, 234],
      [0.56, 213, 0, 249],
      [0.84, 224, 64, 251],
      [1.0, 248, 187, 208],
    ],
    css: 'linear-gradient(90deg, #10081c, #6200ea, #d500f9, #e040fb, #f8bbd0)',
  },
  loot: {
    stops: [
      [0.0, 6, 24, 18],
      [0.24, 0, 150, 136],
      [0.56, 0, 230, 118],
      [0.84, 105, 240, 174],
      [1.0, 255, 234, 0],
    ],
    css: 'linear-gradient(90deg, #061812, #009688, #00e676, #69f0ae, #ffea00)',
  },
};

export const HEAT_LUTS: Record<Exclude<HeatmapLayer, 'off'>, Uint8ClampedArray> = {
  traffic: buildLutFromStops(LAYER_STOPS.traffic.stops),
  kill: buildLutFromStops(LAYER_STOPS.kill.stops),
  death: buildLutFromStops(LAYER_STOPS.death.stops),
  storm: buildLutFromStops(LAYER_STOPS.storm.stops),
  loot: buildLutFromStops(LAYER_STOPS.loot.stops),
};

export function getHeatmapGradientCss(layer: HeatmapLayer): string {
  if (layer === 'off') return LAYER_STOPS.traffic.css;
  return LAYER_STOPS[layer].css;
}

export function renderHeatmapCanvas(
  grid: Float32Array,
  aspectRatio: number,
  radiusPx: number,
  opacity: number,
  layer: HeatmapLayer = 'traffic'
): HTMLCanvasElement {
  const w = KDE_RES;
  const h = Math.max(1, Math.round(KDE_RES / (aspectRatio || 1)));
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const kdeInput = new Float32Array(w * h);
  let hasData = false;
  for (let idx = 0; idx < grid.length; idx++) {
    const val = grid[idx];
    if (val <= 0) continue;
    hasData = true;
    const col128 = idx % GRID_SIZE;
    const row128 = Math.floor(idx / GRID_SIZE);
    const x = Math.min(w - 1, Math.floor(((col128 + 0.5) / GRID_SIZE) * w));
    const y = Math.min(h - 1, Math.floor(((row128 + 0.5) / GRID_SIZE) * h));
    kdeInput[y * w + x] += val;
  }
  if (!hasData) return off;

  const sigma = Math.max(2.0, radiusPx * 0.48);
  const smoothed = gaussianBlurKDE(kdeInput, w, h, sigma);

  const nonZero: number[] = [];
  for (let i = 0; i < smoothed.length; i++) {
    if (smoothed[i] > 1e-4) nonZero.push(smoothed[i]);
  }
  if (nonZero.length === 0) return off;

  nonZero.sort((a, b) => a - b);
  const p98 = Math.max(
    1e-4,
    nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * 0.985))]
  );

  const imgData = ctx.createImageData(w, h);
  const px = imgData.data;
  const clampOpacity = Math.max(0, Math.min(1, opacity));
  const lut = HEAT_LUTS[layer === 'off' ? 'traffic' : layer];

  for (let i = 0; i < smoothed.length; i++) {
    const val = smoothed[i];
    if (val <= 1e-4) continue;
    const norm = Math.min(val / p98, 1.0);
    const lutIdx = Math.min(255, Math.floor(norm * 255)) * 4;
    const pIdx = i * 4;
    px[pIdx + 0] = lut[lutIdx + 0];
    px[pIdx + 1] = lut[lutIdx + 1];
    px[pIdx + 2] = lut[lutIdx + 2];
    px[pIdx + 3] = Math.round(lut[lutIdx + 3] * clampOpacity);
  }

  ctx.putImageData(imgData, 0, 0);
  return off;
}
