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
 * and clean studio cartography ticks (supports 2D & 2.5D Isometric).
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
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 36;
    ctx.fillStyle = '#070709';
    ctx.fillRect(x + 8, y + 14, w, h);
    ctx.restore();

    ctx.fillStyle = 'rgba(209, 255, 0, 0.08)';
    ctx.fillRect(x + 2, y + 4, w, h);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h);

  if (mapDim > 0) {
    ctx.fillStyle = `rgba(9, 9, 11, ${Math.min(0.8, mapDim)})`;
    ctx.fillRect(x, y, w, h);
  }

  if (showGrid) {
    const sectors = 8;
    const cellW = w / sectors;
    const cellH = h / sectors;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < sectors; i++) {
      ctx.moveTo(x + i * cellW, y);
      ctx.lineTo(x + i * cellW, y + h);
      ctx.moveTo(x, y + i * cellH);
      ctx.lineTo(x + w, y + i * cellH);
    }
    ctx.stroke();

    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.textBaseline = 'top';
    for (let c = 0; c < sectors; c++) {
      for (let r = 0; r < sectors; r++) {
        ctx.fillText(`${COLS[c]}${r + 1}`, x + c * cellW + 4, y + r * cellH + 4);
      }
    }
  }

  // Hairline cartographic frame + subtle 8-division perimeter graduation ticks
  ctx.strokeStyle = projection === 'iso' ? 'rgba(209, 255, 0, 0.25)' : 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  ctx.strokeStyle = projection === 'iso' ? 'rgba(209, 255, 0, 0.55)' : 'rgba(255, 255, 255, 0.24)';
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const px = x + (w * i) / 8;
    const py = y + (h * i) / 8;
    ctx.moveTo(px, y);
    ctx.lineTo(px, y - 5);
    ctx.moveTo(px, y + h);
    ctx.lineTo(px, y + h + 5);
    ctx.moveTo(x, py);
    ctx.lineTo(x - 5, py);
    ctx.moveTo(x + w, py);
    ctx.lineTo(x + w + 5, py);
  }
  ctx.stroke();

  ctx.restore();
}
