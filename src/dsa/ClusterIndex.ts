import { eventCategory } from '../lib/theme';
import { ViewportFit, uvToScreen } from '../lib/mapping';
import { AggregateEvent, EventCode, ProjectionMode } from '../types';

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
 * Non-overlapping greedy spatial radius-merge clustering over R-Tree culled events.
 * Guarantees minimum pixel separation between cluster centers so badges NEVER overlap
 * and map landmarks remain clearly readable.
 */
export function clusterVisibleEvents(
  events: AggregateEvent[],
  visibleIndices: number[],
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  minRadiusPx = 46,
  enableClustering = true,
  projection: ProjectionMode = '2d'
): RenderClusterItem[] {
  if (!enableClustering || zoom >= 4.5) {
    const out: RenderClusterItem[] = [];
    for (const idx of visibleIndices) {
      const ev = events[idx];
      const { sx, sy } = uvToScreen(ev.u, ev.v, fit, zoom, panX, panY, projection);
      out.push({ kind: 'single', index: idx, sx, sy, ev });
    }
    return out;
  }

  interface ClusterNode {
    anchorSx: number;
    anchorSy: number;
    sumSx: number;
    sumSy: number;
    sumU: number;
    sumV: number;
    firstIdx: number;
    counts: { K: number; D: number; S: number; L: number };
  }

  const cell = minRadiusPx;
  const grid = new Map<number, ClusterNode[]>();
  const nodes: ClusterNode[] = [];
  const rSq = minRadiusPx * minRadiusPx;

  for (const idx of visibleIndices) {
    const ev = events[idx];
    const { sx, sy } = uvToScreen(ev.u, ev.v, fit, zoom, panX, panY, projection);
    const gx = Math.floor(sx / cell) + 1024;
    const gy = Math.floor(sy / cell) + 1024;
    const cat = eventCategory(ev.code as EventCode);

    let merged: ClusterNode | null = null;
    let bestDSq = rSq;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = grid.get(((gx + dx) << 16) ^ (gy + dy));
        if (!list) continue;
        for (const c of list) {
          const ddx = c.anchorSx - sx;
          const ddy = c.anchorSy - sy;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 <= bestDSq) {
            bestDSq = d2;
            merged = c;
          }
        }
      }
    }

    if (merged) {
      merged.sumSx += sx;
      merged.sumSy += sy;
      merged.sumU += ev.u;
      merged.sumV += ev.v;
      merged.counts[cat] += 1;
    } else {
      const node: ClusterNode = {
        anchorSx: sx,
        anchorSy: sy,
        sumSx: sx,
        sumSy: sy,
        sumU: ev.u,
        sumV: ev.v,
        firstIdx: idx,
        counts: { K: 0, D: 0, S: 0, L: 0 },
      };
      node.counts[cat] = 1;
      nodes.push(node);
      const key = (gx << 16) ^ gy;
      const arr = grid.get(key);
      if (arr) arr.push(node);
      else grid.set(key, [node]);
    }
  }

  const getCount = (n: ClusterNode) => n.counts.K + n.counts.D + n.counts.S + n.counts.L;
  let separated = nodes;
  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    separated.sort((a, b) => getCount(b) - getCount(a));
    const kept: ClusterNode[] = [];
    for (const n of separated) {
      const nCount = getCount(n);
      const nx = n.sumSx / nCount;
      const ny = n.sumSy / nCount;
      let target: ClusterNode | null = null;
      for (const k of kept) {
        const kCount = getCount(k);
        const kx = k.sumSx / kCount;
        const ky = k.sumSy / kCount;
        if (Math.hypot(kx - nx, ky - ny) < minRadiusPx) {
          target = k;
          break;
        }
      }
      if (target) {
        target.sumSx += n.sumSx;
        target.sumSy += n.sumSy;
        target.sumU += n.sumU;
        target.sumV += n.sumV;
        target.counts.K += n.counts.K;
        target.counts.D += n.counts.D;
        target.counts.S += n.counts.S;
        target.counts.L += n.counts.L;
        mergedAny = true;
      } else {
        kept.push(n);
      }
    }
    separated = kept;
  }

  const out: RenderClusterItem[] = [];
  for (const b of separated) {
    const total = getCount(b);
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
      let dominant: 'K' | 'D' | 'S' | 'L' = 'L';
      if (b.counts.S > 0 && b.counts.S >= b.counts.K * 0.2) dominant = 'S';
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
