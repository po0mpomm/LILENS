import { MapInfo } from '../types';

export interface ViewportFit {
  baseX: number;
  baseY: number;
  drawnW: number;
  drawnH: number;
}

/**
 * Compute base rectangle that fits map aspect ratio inside canvasW x canvasH centered.
 * Respects non-square maps dynamically using dimensions from index.json.
 */
export function fitMapToViewport(
  canvasW: number,
  canvasH: number,
  mapW: number,
  mapH: number
): ViewportFit {
  if (canvasW <= 0 || canvasH <= 0 || mapW <= 0 || mapH <= 0) {
    return { baseX: 0, baseY: 0, drawnW: 0, drawnH: 0 };
  }
  const pad = 16;
  const availW = Math.max(1, canvasW - pad * 2);
  const availH = Math.max(1, canvasH - pad * 2);
  const aspect = mapW / mapH;

  let drawnW = availW;
  let drawnH = drawnW / aspect;
  if (drawnH > availH) {
    drawnH = availH;
    drawnW = drawnH * aspect;
  }
  return {
    baseX: (canvasW - drawnW) / 2,
    baseY: (canvasH - drawnH) / 2,
    drawnW,
    drawnH,
  };
}

/** Convert normalized UV [0, 1] to canvas CSS pixel coordinates (with Y-axis flip). */
export function uvToScreen(
  u: number,
  v: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number
): { sx: number; sy: number } {
  return {
    sx: fit.baseX + panX + u * fit.drawnW * zoom,
    sy: fit.baseY + panY + (1 - v) * fit.drawnH * zoom,
  };
}

/** Convert canvas CSS pixel coordinates back to normalized UV [0, 1]. */
export function screenToUv(
  sx: number,
  sy: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number
): { u: number; v: number } {
  const denomW = fit.drawnW * zoom || 1;
  const denomH = fit.drawnH * zoom || 1;
  return {
    u: (sx - fit.baseX - panX) / denomW,
    v: 1 - (sy - fit.baseY - panY) / denomH,
  };
}

/** Convert UV [0, 1] back to World (x, z) coordinates using dynamic MapInfo from index.json. */
export function uvToWorld(u: number, v: number, mapInfo: Pick<MapInfo, 'scale' | 'originX' | 'originZ'>): { x: number; z: number } {
  return {
    x: mapInfo.originX + u * mapInfo.scale,
    z: mapInfo.originZ + v * mapInfo.scale,
  };
}

/** Compute World distance in meters/game-units between two UV coordinates. */
export function uvWorldDistance(
  u1: number,
  v1: number,
  u2: number,
  v2: number,
  scale: number
): number {
  return Math.hypot((u2 - u1) * scale, (v2 - v1) * scale);
}

/** Clamp pan so the map stays anchored inside the viewport. */
export function clampPan(
  panX: number,
  panY: number,
  zoom: number,
  fit: ViewportFit,
  canvasW: number,
  canvasH: number
): { panX: number; panY: number } {
  if (zoom <= 1.001) {
    return { panX: 0, panY: 0 };
  }
  const scaledW = fit.drawnW * zoom;
  const scaledH = fit.drawnH * zoom;

  let clampedX = panX;
  if (scaledW <= canvasW) {
    clampedX = (canvasW - scaledW) / 2 - fit.baseX;
  } else {
    const minX = canvasW - fit.baseX - scaledW;
    const maxX = -fit.baseX;
    clampedX = Math.max(minX, Math.min(maxX, panX));
  }

  let clampedY = panY;
  if (scaledH <= canvasH) {
    clampedY = (canvasH - scaledH) / 2 - fit.baseY;
  } else {
    const minY = canvasH - fit.baseY - scaledH;
    const maxY = -fit.baseY;
    clampedY = Math.max(minY, Math.min(maxY, panY));
  }

  return { panX: clampedX, panY: clampedY };
}
