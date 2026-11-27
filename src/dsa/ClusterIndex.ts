import { eventCategory } from '../lib/theme';
import { ViewportFit, uvToScreen } from '../lib/mapping';
import { AggregateEvent, EventCode } from '../types';

export interface ClusteredSingle {
  kind: 'single';
  index: number;
  sx: number;
  sy: number;
  ev: AggregateEvent;
}

export interface ClusteredGroup {
  kind: 'cluster';
  sx: number;
  sy: number;
  u: number;
  v: number;
  count: number;
  dominant: 'K' | 'D' | 'S' | 'L';
  counts: { K: number; D: number; S: number; L: number };
  firstMatchId: string;
  firstT: number;
}

export type RenderClusterItem = ClusteredSingle | ClusteredGroup;

/**
 * Zoom-adaptive screen-space grid clustering over pre-culled visible event indices.
 * Runs in O(V) where V = visible items in viewport from R-Tree query.
 */
export function clusterVisibleEvents(
  events: AggregateEvent[],
  visibleIndices: number[],
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  cellSizePx = 22,
  enableClustering = true
): RenderClusterItem[] {
  if (!enableClustering || zoom >= 4.5) {
    const out: RenderClusterItem[] = [];
    for (const idx of visibleIndices) {
      const ev = events[idx];
      const { sx, sy } = uvToScreen(ev.u, ev.v, fit, zoom, panX, panY);
      out.push({ kind: 'single', index: idx, sx, sy, ev });
    }
    return out;
  }

  interface Bucket {
    sumSx: number;
    sumSy: number;
    sumU: number;
    sumV: number;
    firstIdx: number;
    counts: { K: number; D: number; S: number; L: number };
  }

  const buckets = new Map<number, Bucket>();
  const invCell = 1 / cellSizePx;

  for (const idx of visibleIndices) {
    const ev = events[idx];
    const { sx, sy } = uvToScreen(ev.u, ev.v, fit, zoom, panX, panY);
    const gx = Math.floor(sx * invCell) + 2048;
    const gy = Math.floor(sy * invCell) + 2048;
    const key = (gx << 16) ^ gy;

    const cat = eventCategory(ev.code as EventCode);
    let b = buckets.get(key);
    if (!b) {
      b = {
        sumSx: sx,
        sumSy: sy,
        sumU: ev.u,
        sumV: ev.v,
        firstIdx: idx,
        counts: { K: 0, D: 0, S: 0, L: 0 },
      };
      b.counts[cat] = 1;
      buckets.set(key, b);
    } else {
      b.sumSx += sx;
      b.sumSy += sy;
      b.sumU += ev.u;
      b.sumV += ev.v;
      b.counts[cat] += 1;
    }
  }

  const out: RenderClusterItem[] = [];
  for (const b of buckets.values()) {
    const total = b.counts.K + b.counts.D + b.counts.S + b.counts.L;
    if (total === 1) {
      const ev = events[b.firstIdx];
      out.push({
        kind: 'single',
        index: b.firstIdx,
        sx: b.sumSx,
        sy: b.sumSy,
        ev,
      });
    } else {
      // Prioritize Storm/Kills/Deaths visibility when picking dominant category
      let dominant: 'K' | 'D' | 'S' | 'L' = 'L';
      if (b.counts.S > 0 && b.counts.S >= b.counts.K * 0.25) dominant = 'S';
      else if (b.counts.K >= b.counts.D && b.counts.K >= b.counts.L * 0.35) dominant = 'K';
      else if (b.counts.D >= b.counts.L * 0.35) dominant = 'D';

      const firstEv = events[b.firstIdx];
      out.push({
        kind: 'cluster',
        sx: b.sumSx / total,
        sy: b.sumSy / total,
        u: b.sumU / total,
        v: b.sumV / total,
        count: total,
        dominant,
        counts: b.counts,
        firstMatchId: firstEv.matchId,
        firstT: firstEv.t,
      });
    }
  }
  return out;
}
