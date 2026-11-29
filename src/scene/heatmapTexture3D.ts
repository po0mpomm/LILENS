import * as THREE from 'three';
import { gaussianBlurKDE } from '../dsa/GaussianKDE';
import { HEAT_LUTS } from '../lib/heat';
import { HeatmapData, HeatmapLayer } from '../types';

const GRID = 128;

export interface Heatmap3DResult {
  texture: THREE.DataTexture;
  gridNorm: Float32Array;
  layerColor: THREE.Color;
}

const LAYER_COLORS: Record<Exclude<HeatmapLayer, 'off'>, string> = {
  traffic: '#2dd4bf',
  kill: '#ff3b5c',
  death: '#ff7a2f',
  storm: '#c084fc',
  loot: '#34d399',
};

/**
 * Aggregates sparse 128x128 heatmap JSONs for active days, runs Kutskir 3-pass
 * Gaussian KDE, and outputs both a GPU DataTexture (for TerrainShader) and
 * normalized float grid (for 3D volumetric columns).
 */
export function buildHeatmap3D(
  heatFiles: HeatmapData[],
  layer: HeatmapLayer,
  actorSplit: 'human' | 'bot' | 'both',
  radiusPx: number,
  timeRange: [number, number],
  coverageMode = false
): Heatmap3DResult | null {
  const effectiveLayer: Exclude<HeatmapLayer, 'off'> = coverageMode
    ? 'traffic'
    : layer === 'off'
      ? 'traffic'
      : layer;

  if (!coverageMode && layer === 'off') return null;
  if (heatFiles.length === 0) return null;

  const raw = new Float32Array(GRID * GRID);
  const [tMin, tMax] = timeRange;
  const useTimed =
    effectiveLayer === 'traffic' && (tMin > 0 || (tMax > 0 && tMax < 99999));

  for (const hf of heatFiles) {
    if (effectiveLayer === 'traffic') {
      if (useTimed && hf.traffic_human_t && hf.traffic_bot_t) {
        if (actorSplit !== 'bot') {
          for (const [tb, idx, cnt] of hf.traffic_human_t) {
            if (tb >= tMin && tb <= tMax) raw[idx] += cnt;
          }
        }
        if (actorSplit !== 'human') {
          for (const [tb, idx, cnt] of hf.traffic_bot_t) {
            if (tb >= tMin && tb <= tMax) raw[idx] += cnt;
          }
        }
      } else {
        if (actorSplit !== 'bot') {
          for (const [idx, cnt] of hf.traffic_human) raw[idx] += cnt;
        }
        if (actorSplit !== 'human') {
          for (const [idx, cnt] of hf.traffic_bot) raw[idx] += cnt;
        }
      }
    } else {
      const arr = hf[effectiveLayer];
      if (!arr) continue;
      for (const [idx, cnt] of arr) raw[idx] += cnt;
    }
  }

  const sigma = Math.max(0.8, (radiusPx / 18) * 1.6);
  const blurred = gaussianBlurKDE(raw, GRID, GRID, sigma);

  // Robust p98 normalization
  const nonZero: number[] = [];
  for (let i = 0; i < blurred.length; i++) {
    if (blurred[i] > 1e-6) nonZero.push(blurred[i]);
  }
  nonZero.sort((a, b) => a - b);
  const normMax =
    nonZero.length > 0
      ? nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * 0.98))]
      : 1;

  const gridNorm = new Float32Array(GRID * GRID);
  const rgba = new Uint8Array(GRID * GRID * 4);
  const lut = HEAT_LUTS[effectiveLayer];

  for (let row = 0; row < GRID; row++) {
    // Flip Y when writing DataTexture so UV v=0..1 aligns with PlaneGeometry UV
    const texRow = GRID - 1 - row;
    for (let col = 0; col < GRID; col++) {
      const srcIdx = row * GRID + col;
      const val = Math.min(1, blurred[srcIdx] / Math.max(1e-6, normMax));
      gridNorm[srcIdx] = val;

      const lutIdx = Math.min(255, Math.max(0, Math.round(val * 255))) * 4;
      const dstIdx = (texRow * GRID + col) * 4;
      rgba[dstIdx] = lut[lutIdx];
      rgba[dstIdx + 1] = lut[lutIdx + 1];
      rgba[dstIdx + 2] = lut[lutIdx + 2];
      rgba[dstIdx + 3] = lut[lutIdx + 3];
    }
  }

  const texture = new THREE.DataTexture(rgba, GRID, GRID, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return {
    texture,
    gridNorm,
    layerColor: new THREE.Color(LAYER_COLORS[effectiveLayer]),
  };
}
