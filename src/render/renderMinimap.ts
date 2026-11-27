import { ViewportFit } from '../lib/mapping';

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/**
 * Layer 1: Draw the minimap image, optional contrast dimmer, optional 8x8 tactical sector grid,
 * and subtle HUD corner brackets framing the map perimeter.
 */
export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  mapDim = 0,
  showGrid = false
): void {
  const x = fit.baseX + panX;
  const y = fit.baseY + panY;
  const w = fit.drawnW * zoom;
  const h = fit.drawnH * zoom;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h);

  if (mapDim > 0) {
    ctx.fillStyle = `rgba(6, 9, 16, ${Math.min(0.75, mapDim)})`;
    ctx.fillRect(x, y, w, h);
  }

  if (showGrid) {
    const sectors = 8;
    const cellW = w / sectors;
    const cellH = h / sectors;
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.14)';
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
    ctx.fillStyle = 'rgba(0, 229, 255, 0.42)';
    ctx.textBaseline = 'top';
    for (let c = 0; c < sectors; c++) {
      for (let r = 0; r < sectors; r++) {
        ctx.fillText(`${COLS[c]}${r + 1}`, x + c * cellW + 4, y + r * cellH + 4);
      }
    }
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  const b = 12;
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
  ctx.lineWidth = 1.5;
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
