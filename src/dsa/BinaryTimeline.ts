/**
 * Binary search & Ramer-Douglas-Peucker polyline simplification utilities
 * for O(log N) temporal indexing and zoom-adaptive path decimation.
 */

/** Return index of first element where arr[i] > value (O(log N)). */
export function upperBound(sortedTimes: Float64Array | number[], value: number): number {
  let lo = 0;
  let hi = sortedTimes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedTimes[mid] <= value) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/** Return index of first element where arr[i] >= value (O(log N)). */
export function lowerBound(sortedTimes: Float64Array | number[], value: number): number {
  let lo = 0;
  let hi = sortedTimes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedTimes[mid] < value) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function perpDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) {
    return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

/**
 * Iterative Ramer-Douglas-Peucker simplification on [t, u, v][] paths.
 * Preserves start/end points and sharp turns within epsilonUv tolerance.
 */
export function rdpSimplifyPath(
  path: [number, number, number][],
  epsilonUv: number
): [number, number, number][] {
  const n = path.length;
  if (n <= 2 || epsilonUv <= 0) return path;

  const epsSq = epsilonUv * epsilonUv;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;

  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end - start <= 1) continue;

    let maxDistSq = -1;
    let maxIdx = -1;
    const [, ax, ay] = path[start];
    const [, bx, by] = path[end];

    for (let i = start + 1; i < end; i++) {
      const dSq = perpDistSq(path[i][1], path[i][2], ax, ay, bx, by);
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        maxIdx = i;
      }
    }

    if (maxDistSq > epsSq && maxIdx !== -1) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) out.push(path[i]);
  }
  return out;
}
