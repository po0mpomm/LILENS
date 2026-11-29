import { TerrainData } from '../types';

export const WORLD_SIZE = 100;

/**
 * Convert normalized UV [0..1] into 3D Three.js world XZ coordinates.
 * u: 0 (West) -> 1 (East) maps to [-halfW, +halfW]
 * v: 0 (South) -> 1 (North) maps to [+halfH, -halfH] (North = -Z)
 */
export function uvToWorldXZ(u: number, v: number, aspect = 1): [number, number] {
  const halfW = (WORLD_SIZE * (aspect >= 1 ? 1 : aspect)) / 2;
  const halfH = (WORLD_SIZE * (aspect >= 1 ? 1 / aspect : 1)) / 2;
  const wx = (u - 0.5) * 2 * halfW;
  const wz = (0.5 - v) * 2 * halfH;
  return [wx, wz];
}

/**
 * Inverse mapping from 3D world XZ back into normalized UV [0..1].
 */
export function worldXZToUv(wx: number, wz: number, aspect = 1): [number, number] {
  const halfW = (WORLD_SIZE * (aspect >= 1 ? 1 : aspect)) / 2;
  const halfH = (WORLD_SIZE * (aspect >= 1 ? 1 / aspect : 1)) / 2;
  const u = wx / (2 * halfW) + 0.5;
  const v = 0.5 - wz / (2 * halfH);
  return [u, v];
}

/**
 * Bilinear interpolation of the 256x256 telemetry heightfield at (u, v).
 * Returns world Y in Three.js units (scaled by WORLD_SIZE * verticalExag).
 */
export function sampleTerrainHeight(
  terrain: TerrainData | null,
  u: number,
  v: number,
  verticalExag = 1.6
): number {
  if (!terrain || terrain.heights.length === 0) return 0;
  const g = terrain.gridSize;
  const cu = Math.max(0, Math.min(1, u));
  const cv = Math.max(0, Math.min(1, v));

  const fx = cu * (g - 1);
  const fy = (1 - cv) * (g - 1);

  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(g - 1, x0 + 1);
  const y1 = Math.min(g - 1, y0 + 1);

  const tx = fx - x0;
  const ty = fy - y0;

  const h00 = terrain.heights[y0 * g + x0];
  const h10 = terrain.heights[y0 * g + x1];
  const h01 = terrain.heights[y1 * g + x0];
  const h11 = terrain.heights[y1 * g + x1];

  const h0 = h00 + (h10 - h00) * tx;
  const h1 = h01 + (h11 - h01) * tx;
  const h = h0 + (h1 - h0) * ty;

  return h * WORLD_SIZE * verticalExag;
}

/**
 * Convert normalized telemetry yNorm directly into Three.js world Y.
 */
export function yNormToWorldY(yNorm: number, verticalExag = 1.6): number {
  return Math.max(0, yNorm) * WORLD_SIZE * verticalExag;
}
