import { rdpSimplifyPath, upperBound } from '../dsa/BinaryTimeline';
import { getPlayerDeathTime, positionAtTime } from '../lib/interp';
import { uvToScreen, ViewportFit } from '../lib/mapping';
import { THEME } from '../lib/theme';
import { PlayerData, ProjectionMode } from '../types';

const timesCache = new WeakMap<PlayerData, Float64Array>();
const rdpCache = new WeakMap<PlayerData, Map<string, [number, number, number][]>>();

function getPlayerTimes(player: PlayerData): Float64Array {
  let arr = timesCache.get(player);
  if (!arr || arr.length !== player.path.length) {
    arr = new Float64Array(player.path.length);
    for (let i = 0; i < player.path.length; i++) arr[i] = player.path[i][0];
    timesCache.set(player, arr);
  }
  return arr;
}

function getSimplifiedSlice(
  player: PlayerData,
  endIdx: number,
  eps: number
): [number, number, number][] {
  if (endIdx <= 2 || eps <= 0) return player.path.slice(0, endIdx);
  const key = `${endIdx}:${eps.toFixed(4)}`;
  let map = rdpCache.get(player);
  if (!map) {
    map = new Map();
    rdpCache.set(player, map);
  }
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size > 32) map.clear();
  const simplified = rdpSimplifyPath(player.path.slice(0, endIdx), eps);
  map.set(key, simplified);
  return simplified;
}

function strokePath(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  color: string,
  lineWidth: number,
  alpha: number,
  withGlow: boolean,
  drawDirection = true
): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;

  if (withGlow) {
    ctx.globalAlpha = alpha * 0.22;
    ctx.lineWidth = lineWidth * 2.6;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.globalAlpha = alpha;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();

  if (drawDirection && alpha >= 0.3) {
    // Spawn origin ring
    ctx.fillStyle = '#05070d';
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], Math.max(2.2, lineWidth * 1.15), 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Directional chevrons every ~92px along path
    let accum = 42;
    let count = 0;
    const chevSize = Math.max(3.6, lineWidth * 1.85);
    ctx.lineWidth = Math.max(1.2, lineWidth * 0.75);
    for (let i = 1; i < pts.length && count < 10; i++) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dy = pts[i][1] - pts[i - 1][1];
      const segLen = Math.hypot(dx, dy);
      if (segLen < 1e-3) continue;
      accum += segLen;
      if (accum >= 92) {
        accum = 0;
        count++;
        const mx = (pts[i - 1][0] + pts[i][0]) * 0.5;
        const my = (pts[i - 1][1] + pts[i][1]) * 0.5;
        const ang = Math.atan2(dy, dx);
        ctx.beginPath();
        ctx.moveTo(mx - Math.cos(ang - 0.55) * chevSize, my - Math.sin(ang - 0.55) * chevSize);
        ctx.lineTo(mx, my);
        ctx.lineTo(mx - Math.cos(ang + 0.55) * chevSize, my - Math.sin(ang + 0.55) * chevSize);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

/**
 * Layer 3: Draw player trails (bots below humans, selected player highlighted).
 * Uses WeakMap-cached Float64Array timestamps + O(log P) binary search + cached RDP decimation.
 */
export function renderPaths(
  ctx: CanvasRenderingContext2D,
  players: PlayerData[],
  currentT: number | null,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  showHumans: boolean,
  showBots: boolean,
  showGhost: boolean,
  selectedPlayerUid: string | null,
  alphaMultiplier = 1.0,
  projection: ProjectionMode = '2d'
): void {
  const ordered = [
    ...players.filter((p) => p.bot && p.uid !== selectedPlayerUid),
    ...players.filter((p) => !p.bot && p.uid !== selectedPlayerUid),
    ...players.filter((p) => p.uid === selectedPlayerUid),
  ];

  const rdpEps = zoom < 3.0 ? 0.0014 / zoom : 0;

  for (const player of ordered) {
    if (player.bot && !showBots) continue;
    if (!player.bot && !showHumans) continue;
    if (player.path.length < 2) continue;

    const isSelected = selectedPlayerUid === player.uid;
    const dimFactor = (selectedPlayerUid && !isSelected ? 0.22 : 1.0) * alphaMultiplier;
    const deathT = getPlayerDeathTime(player);
    const times = getPlayerTimes(player);
    const deathEnd = upperBound(times, deathT);

    if (showGhost && currentT !== null && deathEnd >= 2) {
      const ghostPath = getSimplifiedSlice(player, deathEnd, rdpEps);
      const ghostPts: [number, number][] = ghostPath.map(([, u, v]) => {
        const { sx, sy } = uvToScreen(u, v, fit, zoom, panX, panY, projection);
        return [sx, sy];
      });
      strokePath(
        ctx,
        ghostPts,
        THEME.ghostPath.color,
        THEME.ghostPath.lineWidth,
        (player.bot ? THEME.ghostPath.alpha * 0.6 : THEME.ghostPath.alpha) * dimFactor,
        false
      );
    }

    const limitT = currentT !== null ? Math.min(currentT, deathT) : deathT;
    const activeEnd = upperBound(times, limitT);
    const activePath = getSimplifiedSlice(player, activeEnd, rdpEps);

    const pts: [number, number][] = activePath.map(([, u, v]) => {
      const { sx, sy } = uvToScreen(u, v, fit, zoom, panX, panY, projection);
      return [sx, sy];
    });

    if (currentT !== null && activeEnd > 0) {
      const interpUv = positionAtTime(player.path, limitT);
      if (interpUv) {
        const { sx, sy } = uvToScreen(interpUv[0], interpUv[1], fit, zoom, panX, panY, projection);
        pts.push([sx, sy]);
      }
    }

    const cfg = player.bot ? THEME.botPath : THEME.humanPath;
    strokePath(
      ctx,
      pts,
      cfg.color,
      isSelected ? cfg.lineWidth * 1.45 : cfg.lineWidth,
      cfg.alpha * dimFactor,
      (!player.bot || isSelected) && dimFactor > 0.5
    );
  }
}
