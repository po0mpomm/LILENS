import { MapInfo, ProjectionMode } from '../types';

export interface ViewportFit {
  baseX: number;
  baseY: number;
  drawnW: number;
  drawnH: number;
}

export const ISO_ANGLE = (-22 * Math.PI) / 180;
export const ISO_COS = Math.cos(ISO_ANGLE);
export const ISO_SIN = Math.sin(ISO_ANGLE);
export const ISO_TILT = 0.58;

export interface ViewportInsets {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

/**
 * Full-bleed viewport fit: maximizes the minimap inside the unobstructed safe region
 * between open floating glass islands.
 */
export function fitMapToViewport(
  canvasW: number,
  canvasH: number,
  mapW: number,
  mapH: number,
  insets?: ViewportInsets
): ViewportFit {
  if (canvasW <= 0 || canvasH <= 0 || mapW <= 0 || mapH <= 0) {
    return { baseX: 0, baseY: 0, drawnW: 0, drawnH: 0 };
  }
  const padLeft = insets?.left ?? 28;
  const padRight = insets?.right ?? 28;
  const padTop = insets?.top ?? 76;
  const padBottom = insets?.bottom ?? 84;
  const availW = Math.max(1, canvasW - padLeft - padRight);
  const availH = Math.max(1, canvasH - padTop - padBottom);
  const aspect = mapW / mapH;

  let drawnW = availW;
  let drawnH = drawnW / aspect;
  if (drawnH > availH) {
    drawnH = availH;
    drawnW = drawnH * aspect;
  }
  return {
    baseX: padLeft + (availW - drawnW) / 2,
    baseY: padTop + (availH - drawnH) / 2,
    drawnW,
    drawnH,
  };
}

/**
 * Convert normalized UV [0, 1] to screen pixel coordinates under 2D or 2.5D Isometric projection.
 * Uses exact affine matrix so screenToUv is its lossless mathematical inverse.
 */
export function uvToScreen(
  u: number,
  v: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  projection: ProjectionMode = '2d'
): { sx: number; sy: number } {
  if (projection === '2d') {
    return {
      sx: fit.baseX + panX + u * fit.drawnW * zoom,
      sy: fit.baseY + panY + (1 - v) * fit.drawnH * zoom,
    };
  }
  const w = fit.drawnW * zoom;
  const h = fit.drawnH * zoom;
  const cx = fit.baseX + panX + w * 0.5;
  const cy = fit.baseY + panY + h * 0.5;
  const dx = (u - 0.5) * w;
  const dy = (1 - v - 0.5) * h;
  const rx = dx * ISO_COS - dy * ISO_SIN;
  const ry = (dx * ISO_SIN + dy * ISO_COS) * ISO_TILT;
  return {
    sx: cx + rx,
    sy: cy + ry,
  };
}

/** Convert screen pixel coordinates back to normalized UV [0, 1] for both 2D and 2.5D Isometric. */
export function screenToUv(
  sx: number,
  sy: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  projection: ProjectionMode = '2d'
): { u: number; v: number } {
  const w = fit.drawnW * zoom || 1;
  const h = fit.drawnH * zoom || 1;
  if (projection === '2d') {
    return {
      u: (sx - fit.baseX - panX) / w,
      v: 1 - (sy - fit.baseY - panY) / h,
    };
  }
  const cx = fit.baseX + panX + w * 0.5;
  const cy = fit.baseY + panY + h * 0.5;
  const rx = sx - cx;
  const ry = (sy - cy) / ISO_TILT;
  const dx = rx * ISO_COS + ry * ISO_SIN;
  const dy = -rx * ISO_SIN + ry * ISO_COS;
  return {
    u: dx / w + 0.5,
    v: 1 - (dy / h + 0.5),
  };
}

/** Convert UV [0, 1] back to World (x, z) coordinates using dynamic MapInfo. */
export function uvToWorld(
  u: number,
  v: number,
  mapInfo: Pick<MapInfo, 'scale' | 'originX' | 'originZ'>
): { x: number; z: number } {
  return {
    x: mapInfo.originX + u * mapInfo.scale,
    z: mapInfo.originZ + v * mapInfo.scale,
  };
}

/** Compute World distance between two UV coordinates. */
export function uvWorldDistance(
  u1: number,
  v1: number,
  u2: number,
  v2: number,
  scale: number
): number {
  return Math.hypot((u2 - u1) * scale, (v2 - v1) * scale);
}

/** Clamp pan so the map stays comfortably inside the spatial viewport. */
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
    const minX = canvasW - fit.baseX - scaledW - 60;
    const maxX = -fit.baseX + 60;
    clampedX = Math.max(minX, Math.min(maxX, panX));
  }

  let clampedY = panY;
  if (scaledH <= canvasH) {
    clampedY = (canvasH - scaledH) / 2 - fit.baseY;
  } else {
    const minY = canvasH - fit.baseY - scaledH - 60;
    const maxY = -fit.baseY + 60;
    clampedY = Math.max(minY, Math.min(maxY, panY));
  }

  return { panX: clampedX, panY: clampedY };
}
