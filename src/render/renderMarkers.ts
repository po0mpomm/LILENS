import { ClusteredGroup, RenderClusterItem } from '../dsa/ClusterIndex';
import { uvToScreen, ViewportFit } from '../lib/mapping';
import { eventCategory, THEME } from '../lib/theme';
import { EventCode, HitMarker, PlayerData } from '../types';

function drawKill(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  const s = THEME.killMarker.size * scale;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8, 11, 18, 0.85)';
  ctx.lineWidth = THEME.killMarker.stroke * scale + 2;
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

function drawClusterBadge(ctx: CanvasRenderingContext2D, item: ClusteredGroup): void {
  const r = Math.min(20, 8.5 + Math.log2(item.count) * 2.3);
  const color =
    item.dominant === 'S'
      ? '#E040FB'
      : item.dominant === 'K'
        ? '#FF1744'
        : item.dominant === 'D'
          ? '#FF6D00'
          : '#69F0AE';

  ctx.save();
  ctx.beginPath();
  ctx.arc(item.sx, item.sy, r + 3, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.2;
  ctx.fill();

  ctx.globalAlpha = 0.94;
  ctx.beginPath();
  ctx.arc(item.sx, item.sy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0c1322';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.count > 999 ? '999+' : String(item.count), item.sx, item.sy + 0.5);
  ctx.restore();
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
  opts: MarkerFilterOptions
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

      const { sx, sy } = uvToScreen(u, v, fit, zoom, panX, panY);
      const alpha = (dup === 1 ? 0.55 : 0.95) * (isDimmed ? 0.25 : 1);
      drawMarkerShape(ctx, code, sx, sy, 1.0, alpha);

      if ((cat === 'D' || cat === 'S') && currentT - t >= 0 && currentT - t <= 2.5) {
        const progress = (currentT - t) / 2.5;
        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.7;
        ctx.strokeStyle = cat === 'S' ? THEME.stormMarker.color : THEME.deathMarker.fillColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 6 + progress * 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      hits.push({
        sx,
        sy,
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
 * Layer 4 (Explore mode): Draw R-Tree culled & zoom-clustered aggregate events.
 */
export function renderClusteredAggregateMarkers(
  ctx: CanvasRenderingContext2D,
  items: RenderClusterItem[]
): { clusters: ClusteredGroup[]; singles: HitMarker[] } {
  const clusters: ClusteredGroup[] = [];
  const singles: HitMarker[] = [];

  // Pass 1: single Loot markers underneath
  for (const item of items) {
    if (item.kind === 'single' && item.ev.code === 'L') {
      drawMarkerShape(ctx, item.ev.code, item.sx, item.sy, 0.72, item.ev.isDup ? 0.35 : 0.68);
      singles.push({
        sx: item.sx,
        sy: item.sy,
        u: item.ev.u,
        v: item.ev.v,
        t: item.ev.t,
        code: item.ev.code,
        isBot: item.ev.isBot,
        isDup: item.ev.isDup,
        matchId: item.ev.matchId,
      });
    }
  }

  // Pass 2: single Combat & Storm markers
  for (const item of items) {
    if (item.kind === 'single' && item.ev.code !== 'L') {
      const cat = eventCategory(item.ev.code);
      drawMarkerShape(
        ctx,
        item.ev.code,
        item.sx,
        item.sy,
        cat === 'S' ? 1.0 : 0.85,
        item.ev.isDup ? 0.45 : 0.92
      );
      singles.push({
        sx: item.sx,
        sy: item.sy,
        u: item.ev.u,
        v: item.ev.v,
        t: item.ev.t,
        code: item.ev.code,
        isBot: item.ev.isBot,
        isDup: item.ev.isDup,
        matchId: item.ev.matchId,
      });
    }
  }

  // Pass 3: cluster badges on top
  for (const item of items) {
    if (item.kind === 'cluster') {
      drawClusterBadge(ctx, item);
      clusters.push(item);
    }
  }

  return { clusters, singles };
}
