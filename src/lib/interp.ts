import { PathPoint, PlayerData } from '../types';

/**
 * Linearly interpolate a player's UV position at time t from sorted [t, u, v, yNorm?] samples.
 * Returns null if path is empty; clamps at endpoints if t is outside [tStart, tEnd].
 */
export function positionAtTime(
  path: PathPoint[],
  t: number
): [number, number] | null {
  const res = positionAtTime3D(path, t);
  return res ? [res[0], res[1]] : null;
}

/**
 * Linearly interpolate a player's 3D [u, v, yNorm] position at time t.
 */
export function positionAtTime3D(
  path: PathPoint[],
  t: number
): [number, number, number] | null {
  if (path.length === 0) return null;
  if (path.length === 1) return [path[0][1], path[0][2], path[0][3] ?? 0];
  if (t <= path[0][0]) return [path[0][1], path[0][2], path[0][3] ?? 0];
  const last = path[path.length - 1];
  if (t >= last[0]) return [last[1], last[2], last[3] ?? 0];

  let lo = 0;
  let hi = path.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (path[mid][0] <= t) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const [t0, u0, v0, y0 = 0] = path[lo];
  const [t1, u1, v1, y1 = 0] = path[lo + 1];
  if (t1 === t0) return [u1, v1, y1];
  const alpha = (t - t0) / (t1 - t0);
  return [
    u0 + alpha * (u1 - u0),
    v0 + alpha * (v1 - v0),
    y0 + alpha * (y1 - y0),
  ];
}

/** Return earliest death timestamp for a player, or Infinity if they did not die. */
export function getPlayerDeathTime(player: PlayerData): number {
  let minDeath = Infinity;
  for (const ev of player.ev) {
    const code = ev[3];
    if (code === 'D' || code === 'BD' || code === 'S') {
      if (ev[0] < minDeath) minDeath = ev[0];
    }
  }
  return minDeath;
}

/** Return earliest death event entry [t, u, v, code, dup, yNorm?] or null. */
export function getPlayerDeathEvent(
  player: PlayerData
): [number, number, number, string, 0 | 1, number?] | null {
  let best: [number, number, number, string, 0 | 1, number?] | null = null;
  for (const ev of player.ev) {
    const code = ev[3];
    if (code === 'D' || code === 'BD' || code === 'S') {
      if (!best || ev[0] < best[0]) best = ev;
    }
  }
  return best;
}
