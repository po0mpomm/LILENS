import { HitMarker } from '../types';

const CELL_PX = 24;

export class MarkerSpatialIndex {
  private buckets = new Map<string, HitMarker[]>();

  clear(): void {
    this.buckets.clear();
  }

  build(markers: HitMarker[]): void {
    this.buckets.clear();
    for (const m of markers) {
      const cx = Math.floor(m.sx / CELL_PX);
      const cy = Math.floor(m.sy / CELL_PX);
      const key = `${cx},${cy}`;
      let list = this.buckets.get(key);
      if (!list) {
        list = [];
        this.buckets.set(key, list);
      }
      list.push(m);
    }
  }

  /** Return nearest marker within radiusPx (default 10px), prioritizing top-most (last drawn). */
  findNearest(sx: number, sy: number, radiusPx = 10): HitMarker | null {
    const cx = Math.floor(sx / CELL_PX);
    const cy = Math.floor(sy / CELL_PX);
    const maxDistSq = radiusPx * radiusPx;
    let best: HitMarker | null = null;
    let bestDistSq = maxDistSq;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = this.buckets.get(`${cx + dx},${cy + dy}`);
        if (!list) continue;
        // Iterate reverse so markers drawn on top win ties
        for (let i = list.length - 1; i >= 0; i--) {
          const m = list[i];
          const ddx = m.sx - sx;
          const ddy = m.sy - sy;
          const dSq = ddx * ddx + ddy * ddy;
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            best = m;
          }
        }
      }
    }
    return best;
  }
}
