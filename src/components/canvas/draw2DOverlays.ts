import { screenToUv, uvToScreen, uvWorldDistance, ViewportFit } from '../../lib/mapping';
import { ProjectionMode, ZoneRect } from '../../types';

export interface PipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function chooseNiceScaleUnits(pxPerUnit: number): { units: number; px: number } {
  const candidates = [5, 10, 25, 50, 100, 200, 250, 500];
  const targetPx = 84;
  let best = candidates[0];
  let bestDiff = Infinity;
  for (const u of candidates) {
    const px = u * pxPerUnit;
    if (px >= 34 && px <= 140) {
      const diff = Math.abs(px - targetPx);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = u;
      }
    }
  }
  return { units: best, px: Math.max(24, Math.round(best * pxPerUnit)) };
}

export function drawZoneOverlay(
  ctx: CanvasRenderingContext2D,
  zone: ZoneRect,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  projection: ProjectionMode
): void {
  const p00 = uvToScreen(zone.u0, zone.v0, fit, zoom, panX, panY, projection);
  const p10 = uvToScreen(zone.u1, zone.v0, fit, zoom, panX, panY, projection);
  const p11 = uvToScreen(zone.u1, zone.v1, fit, zoom, panX, panY, projection);
  const p01 = uvToScreen(zone.u0, zone.v1, fit, zoom, panX, panY, projection);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p00.sx, p00.sy);
  ctx.lineTo(p10.sx, p10.sy);
  ctx.lineTo(p11.sx, p11.sy);
  ctx.lineTo(p01.sx, p01.sy);
  ctx.closePath();
  ctx.fillStyle = 'rgba(210, 255, 0, 0.085)';
  ctx.fill();

  ctx.strokeStyle = '#D2FF00';
  ctx.lineWidth = 1.75;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const pt of [p00, p10, p11, p01]) {
    ctx.fillStyle = '#D2FF00';
    ctx.fillRect(pt.sx - 3, pt.sy - 3, 6, 6);
  }

  const tag = 'ZONE';
  ctx.font = '700 9px "JetBrains Mono", monospace';
  const tw = ctx.measureText(tag).width;
  ctx.fillStyle = '#D2FF00';
  ctx.beginPath();
  ctx.roundRect(p01.sx, p01.sy - 18, tw + 10, 15, 4);
  ctx.fill();
  ctx.fillStyle = '#070a03';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, p01.sx + 5, p01.sy - 10.5);
  ctx.restore();
}

export function drawRulerOverlay(
  ctx: CanvasRenderingContext2D,
  rulerStart: { u: number; v: number },
  rulerEnd: { u: number; v: number },
  mapScale: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  projection: ProjectionMode
): void {
  const p1 = uvToScreen(rulerStart.u, rulerStart.v, fit, zoom, panX, panY, projection);
  const p2 = uvToScreen(rulerEnd.u, rulerEnd.v, fit, zoom, panX, panY, projection);
  const dist = uvWorldDistance(rulerStart.u, rulerStart.v, rulerEnd.u, rulerEnd.v, mapScale);

  ctx.save();
  ctx.strokeStyle = '#D2FF00';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(p1.sx, p1.sy);
  ctx.lineTo(p2.sx, p2.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const pt of [p1, p2]) {
    ctx.fillStyle = '#D2FF00';
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#05070d';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  const mx = (p1.sx + p2.sx) / 2;
  const my = (p1.sy + p2.sy) / 2 - 14;
  const label = `${dist.toFixed(1)} units`;
  ctx.font = '700 11px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(5, 7, 13, 0.92)';
  ctx.beginPath();
  ctx.roundRect(mx - tw / 2 - 8, my - 10, tw + 16, 20, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 255, 0, 0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#D2FF00';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, mx, my);
  ctx.restore();
}

export function drawPipMinimap(
  ctx: CanvasRenderingContext2D,
  mapImg: HTMLImageElement,
  pipRect: PipRect,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  viewW: number,
  viewH: number,
  projection: ProjectionMode
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 7, 13, 0.9)';
  ctx.strokeStyle = 'rgba(210, 255, 0, 0.52)';
  ctx.lineWidth = 1;
  ctx.fillRect(pipRect.x - 2, pipRect.y - 2, pipRect.w + 4, pipRect.h + 4);
  ctx.strokeRect(pipRect.x - 2, pipRect.y - 2, pipRect.w + 4, pipRect.h + 4);
  ctx.globalAlpha = 0.85;
  ctx.drawImage(mapImg, pipRect.x, pipRect.y, pipRect.w, pipRect.h);
  ctx.globalAlpha = 1;

  const c1 = screenToUv(0, 0, fit, zoom, panX, panY, projection);
  const c2 = screenToUv(viewW, 0, fit, zoom, panX, panY, projection);
  const c3 = screenToUv(0, viewH, fit, zoom, panX, panY, projection);
  const c4 = screenToUv(viewW, viewH, fit, zoom, panX, panY, projection);
  const u0 = Math.max(0, Math.min(c1.u, c2.u, c3.u, c4.u));
  const u1 = Math.min(1, Math.max(c1.u, c2.u, c3.u, c4.u));
  const v0 = Math.max(0, Math.min(c1.v, c2.v, c3.v, c4.v));
  const v1 = Math.min(1, Math.max(c1.v, c2.v, c3.v, c4.v));
  const topFrac = 1 - v1;
  const botFrac = 1 - v0;
  const rx = pipRect.x + u0 * pipRect.w;
  const ry = pipRect.y + topFrac * pipRect.h;
  const rw = Math.max(6, (u1 - u0) * pipRect.w);
  const rh = Math.max(6, (botFrac - topFrac) * pipRect.h);
  ctx.strokeStyle = '#D2FF00';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rx, ry, rw, rh);
  ctx.restore();
}
