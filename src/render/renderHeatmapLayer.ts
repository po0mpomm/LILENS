import { ViewportFit } from '../lib/mapping';
import { ProjectionMode } from '../types';
import { applyMapProjection } from './renderMinimap';

/**
 * Layer 2: Draw the pre-colorized offscreen heatmap canvas aligned to the minimap rect
 * (in either 2D or 2.5D Isometric projection).
 */
export function renderHeatmapLayer(
  ctx: CanvasRenderingContext2D,
  heatCanvas: HTMLCanvasElement | null,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  projection: ProjectionMode = '2d'
): void {
  if (!heatCanvas) return;
  const x = fit.baseX + panX;
  const y = fit.baseY + panY;
  const w = fit.drawnW * zoom;
  const h = fit.drawnH * zoom;

  ctx.save();
  applyMapProjection(ctx, x, y, w, h, projection);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(heatCanvas, x, y, w, h);
  ctx.restore();
}
