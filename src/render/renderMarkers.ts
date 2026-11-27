import { ClusteredGroup, RenderClusterItem } from '../dsa/ClusterIndex';
import { uvToScreen, ViewportFit } from '../lib/mapping';
import { eventCategory, THEME } from '../lib/theme';
import { EventCode, HitMarker, PlayerData, ProjectionMode } from '../types';

const ISO_PIN_LIFT_PX = 14;

function drawIsoStem(
  ctx: CanvasRenderingContext2D,
  baseSx: number,
  baseSy: number,
  topSy: number,
  color: string,
  alpha = 0.65
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(baseSx, baseSy, 3.2, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createLinearGradient(baseSx, baseSy, baseSx, topSy);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(255,255,255,0.85)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(baseSx, baseSy);
  ctx.lineTo(baseSx, topSy);
  ctx.stroke();
  ctx.restore();
}

function markerAccentColor(code: EventCode): string {
  if (code === 'K' || code === 'BK') return THEME.killMarker.color;
  if (code === 'D' || code === 'BD') return THEME.deathMarker.fillColor;
  if (code === 'S') return THEME.stormMarker.color;
  return THEME.lootMarker.color;
}

function drawKill(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  const s = THEME.killMarker.size * scale;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(5, 7, 13, 0.9)';
  ctx.lineWidth = THEME.killMarker.stroke * scale + 2.2;
  ctx.beginPath();
  ctx.moveTo(sx - s, sy - s);
  ctx.lineTo(sx + s, sy + s);
  ctx.moveTo(sx + s, sy - s);
  ctx.lineTo(sx - s, sy + s);
  ctx.stroke();

  ctx.strokeStyle = THEME.killMarker.color;
  ctx.lineWidth = THEME.killMarker.stroke * scale;
  ctx.beginPath();
  ctx.moveTo(sx - s, sy - s);
  ctx.lineTo(sx + s, sy + s);
  ctx.moveTo(sx + s, sy - s);
  ctx.lineTo(sx - s, sy + s);
  ctx.stroke();
  ctx.restore();
}

function drawDeath(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  const r = THEME.deathMarker.radius * scale;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = THEME.deathMarker.fillColor;
  ctx.fill();
  ctx.strokeStyle = THEME.deathMarker.strokeColor;
  ctx.lineWidth = THEME.deathMarker.stroke;
  ctx.stroke();
  ctx.restore();
}

function drawStorm(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  const s = THEME.stormMarker.size * scale;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx + s * 0.16, sy - s);
  ctx.lineTo(sx - s * 0.35, sy - s * 0.08);
  ctx.lineTo(sx + s * 0.12, sy - s * 0.08);
  ctx.lineTo(sx - s * 0.22, sy + s);
  ctx.lineTo(sx + s * 0.42, sy + s * 0.06);
  ctx.lineTo(sx - s * 0.05, sy + s * 0.06);
  ctx.closePath();
  ctx.fillStyle = THEME.stormMarker.color;
  ctx.fill();
  ctx.strokeStyle = THEME.stormMarker.strokeColor;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

function drawLoot(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  const s = THEME.lootMarker.size * scale;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx, sy - s);
  ctx.lineTo(sx + s, sy);
  ctx.lineTo(sx, sy + s);
  ctx.lineTo(sx - s, sy);
  ctx.closePath();
  ctx.fillStyle = THEME.lootMarker.color;
  ctx.fill();
  ctx.strokeStyle = THEME.lootMarker.strokeColor;
  ctx.lineWidth = THEME.lootMarker.stroke;
  ctx.stroke();
  ctx.restore();
}

export function drawMarkerShape(
  ctx: CanvasRenderingContext2D,
  code: EventCode,
  sx: number,
  sy: number,
  scale: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (code === 'K' || code === 'BK') {
    drawKill(ctx, sx, sy, scale);
  } else if (code === 'D' || code === 'BD') {
    drawDeath(ctx, sx, sy, scale);
  } else if (code === 'S') {
    drawStorm(ctx, sx, sy, scale);
  } else {
    drawLoot(ctx, sx, sy, scale);
  }
  ctx.restore();
}

function drawClusterBadge(
  ctx: CanvasRenderingContext2D,
  item: ClusteredGroup,
  projection: ProjectionMode
): { drawSx: number; drawSy: number } {
  const color =
    item.dominant === 'S'
      ? '#E040FB'
      : item.dominant === 'K'
        ? '#FF1744'
        : item.dominant === 'D'
          ? '#FF6D00'
          : '#69F0AE';
  const domCode: EventCode =
    item.dominant === 'S' ? 'S' : item.dominant === 'K' ? 'K' : item.dominant === 'D' ? 'D' : 'L';

  const label = item.count > 999 ? '999+' : String(item.count);
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  const textW = ctx.measureText(label).width;
  const pillH = 20;
  const iconPad = 13;
  const pillW = Math.max(28, iconPad + textW + 10);
  const drawSx = item.sx;
  const drawSy = projection === 'iso' ? item.sy - ISO_PIN_LIFT_PX : item.sy;

  if (projection === 'iso') {
    drawIsoStem(ctx, item.sx, item.sy, drawSy + pillH * 0.5, color, 0.72);
  }

  // Subtle ambient halo
  ctx.beginPath();
  ctx.roundRect(drawSx - pillW / 2 - 2.5, drawSy - pillH / 2 - 2.5, pillW + 5, pillH + 5, 99);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.16;
  ctx.fill();

  // Dark glass capsule
  ctx.globalAlpha = 0.94;
  ctx.beginPath();
  ctx.roundRect(drawSx - pillW / 2, drawSy - pillH / 2, pillW, pillH, 99);
  ctx.fillStyle = 'rgba(7, 11, 20, 0.94)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  // Semantic dominant glyph + count
  const iconX = drawSx - pillW / 2 + 10;
  drawMarkerShape(ctx, domCode, iconX, drawSy, 0.56, 0.98);

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, iconX + 7, drawSy + 0.5);
  ctx.restore();

  return { drawSx, drawSy };
}

export interface MarkerFilterOptions {
  actors: { humans: boolean; bots: boolean };
  eventToggles: { K: boolean; D: boolean; S: boolean; L: boolean };
  showDuplicates: boolean;
  selectedPlayerUid?: string | null;
}

/**
 * Layer 4 (Match mode): Draw discrete events for one match up to currentT, plus expanding death rings.
 */
export function renderMatchMarkers(
  ctx: CanvasRenderingContext2D,
  matchId: string,
  players: PlayerData[],
  currentT: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  opts: MarkerFilterOptions,
  projection: ProjectionMode = '2d'
): HitMarker[] {
  const hits: HitMarker[] = [];

  for (const player of players) {
    if (player.bot && !opts.actors.bots) continue;
    if (!player.bot && !opts.actors.humans) continue;

    const isDimmed = opts.selectedPlayerUid && opts.selectedPlayerUid !== player.uid;

    for (const [t, u, v, code, dup] of player.ev) {
      if (t > currentT) continue;
      if (!opts.showDuplicates && dup === 1) continue;
      const cat = eventCategory(code);
      if (!opts.eventToggles[cat]) continue;

      const { sx: baseSx, sy: baseSy } = uvToScreen(u, v, fit, zoom, panX, panY, projection);
      const drawSx = baseSx;
      const drawSy = projection === 'iso' ? baseSy - ISO_PIN_LIFT_PX : baseSy;
      const alpha = (dup === 1 ? 0.55 : 0.96) * (isDimmed ? 0.25 : 1);

      if (projection === 'iso') {
        drawIsoStem(ctx, baseSx, baseSy, drawSy + 4, markerAccentColor(code), alpha * 0.65);
      }

      drawMarkerShape(ctx, code, drawSx, drawSy, 1.0, alpha);

      if ((cat === 'D' || cat === 'S') && currentT - t >= 0 && currentT - t <= 2.5) {
        const progress = (currentT - t) / 2.5;
        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.72;
        ctx.strokeStyle = cat === 'S' ? THEME.stormMarker.color : THEME.deathMarker.fillColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(baseSx, baseSy, 6 + progress * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      hits.push({
        sx: drawSx,
        sy: drawSy,
        baseSx,
        baseSy,
        u,
        v,
        t,
        code,
        isBot: player.bot,
        isDup: dup === 1,
        matchId,
        uid: player.uid,
      });
    }
  }

  return hits;
}

/**
 * Layer 4 (Explore mode): Draw R-Tree culled & non-overlapping clustered aggregate events.
 */
export function renderClusteredAggregateMarkers(
  ctx: CanvasRenderingContext2D,
  items: RenderClusterItem[],
  projection: ProjectionMode = '2d'
): { clusters: ClusteredGroup[]; singles: HitMarker[] } {
  const clusters: ClusteredGroup[] = [];
  const singles: HitMarker[] = [];

  const emitSingle = (item: Extract<RenderClusterItem, { kind: 'single' }>, scale: number, alpha: number) => {
    const drawSx = item.sx;
    const drawSy = projection === 'iso' ? item.sy - ISO_PIN_LIFT_PX : item.sy;
    if (projection === 'iso') {
      drawIsoStem(ctx, item.sx, item.sy, drawSy + 4, markerAccentColor(item.ev.code), alpha * 0.6);
    }
    drawMarkerShape(ctx, item.ev.code, drawSx, drawSy, scale, alpha);
    singles.push({
      sx: drawSx,
      sy: drawSy,
      baseSx: item.sx,
      baseSy: item.sy,
      u: item.ev.u,
      v: item.ev.v,
      t: item.ev.t,
      code: item.ev.code,
      isBot: item.ev.isBot,
      isDup: item.ev.isDup,
      matchId: item.ev.matchId,
    });
  };

  for (const item of items) {
    if (item.kind === 'single' && item.ev.code === 'L') {
      emitSingle(item, 0.72, item.ev.isDup ? 0.35 : 0.7);
    }
  }

  for (const item of items) {
    if (item.kind === 'single' && item.ev.code !== 'L') {
      const cat = eventCategory(item.ev.code);
      emitSingle(item, cat === 'S' ? 1.05 : 0.88, item.ev.isDup ? 0.45 : 0.94);
    }
  }

  for (const item of items) {
    if (item.kind === 'cluster') {
      const { drawSx, drawSy } = drawClusterBadge(ctx, item, projection);
      clusters.push({
        ...item,
        sx: drawSx,
        sy: drawSy,
      });
    }
  }

  return { clusters, singles };
}
