import { ISO_ANGLE, ISO_TILT, ViewportFit } from '../lib/mapping';
import { ProjectionMode } from '../types';

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/** Apply the shared 2D / 2.5D Isometric affine transform centered on the current map rect. */
export function applyMapProjection(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  projection: ProjectionMode = '2d'
): void {
  if (projection !== 'iso') return;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  ctx.translate(cx, cy);
  ctx.scale(1, ISO_TILT);
  ctx.rotate(ISO_ANGLE);
  ctx.translate(-cx, -cy);
}

/**
 * Layer 1: Draw the minimap image, optional contrast dimmer, optional 8x8 tactical sector grid,
 * and subtle HUD corner brackets framing the map perimeter (supports 2D & 2.5D Isometric).
 */
export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  mapDim = 0,
  showGrid = false,
  projection: ProjectionMode = '2d'
): void {
  const x = fit.baseX + panX;
  const y = fit.baseY + panY;
  const w = fit.drawnW * zoom;
  const h = fit.drawnH * zoom;

  ctx.save();
  applyMapProjection(ctx, x, y, w, h, projection);

  if (projection === 'iso') {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 229, 255, 0.22)';
    ctx.shadowBlur = 32;
    ctx.fillStyle = '#060a14';
    ctx.fillRect(x + 6, y + 12, w, h);
    ctx.restore();

    ctx.fillStyle = 'rgba(210, 255, 0, 0.06)';
    ctx.fillRect(x + 3, y + 6, w, h);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h);

  if (mapDim > 0) {
    ctx.fillStyle = `rgba(5, 7, 13, ${Math.min(0.78, mapDim)})`;
    ctx.fillRect(x, y, w, h);
  }

  if (showGrid) {
    const sectors = 8;
    const cellW = w / sectors;
    const cellH = h / sectors;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < sectors; i++) {
      ctx.moveTo(x + i * cellW, y);
      ctx.lineTo(x + i * cellW, y + h);
      ctx.moveTo(x, y + i * cellH);
      ctx.lineTo(x + w, y + i * cellH);
    }
    ctx.stroke();

    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(0, 229, 255, 0.45)';
    ctx.textBaseline = 'top';
    for (let c = 0; c < sectors; c++) {
      for (let r = 0; r < sectors; r++) {
        ctx.fillText(`${COLS[c]}${r + 1}`, x + c * cellW + 4, y + r * cellH + 4);
      }
    }
  }

  ctx.strokeStyle = projection === 'iso' ? 'rgba(210, 255, 0, 0.22)' : 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  const b = 14;
  ctx.strokeStyle = projection === 'iso' ? 'rgba(210, 255, 0, 0.72)' : 'rgba(0, 229, 255, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y + b);
  ctx.lineTo(x, y);
  ctx.lineTo(x + b, y);
  ctx.moveTo(x + w - b, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + b);
  ctx.moveTo(x, y + h - b);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + b, y + h);
  ctx.moveTo(x + w - b, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - b);
  ctx.stroke();

  ctx.restore();
}
