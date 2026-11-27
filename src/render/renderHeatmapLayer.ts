import { ViewportFit } from '../lib/mapping';

/**
 * Layer 2: Draw the pre-colorized offscreen heatmap canvas aligned to the minimap rect.
 */
export function renderHeatmapLayer(
  ctx: CanvasRenderingContext2D,
  heatCanvas: HTMLCanvasElement | null,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number
): void {
  if (!heatCanvas) return;
  const x = fit.baseX + panX;
  const y = fit.baseY + panY;
  const w = fit.drawnW * zoom;
  const h = fit.drawnH * zoom;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(heatCanvas, x, y, w, h);
  ctx.restore();
}
