import { getPlayerDeathTime } from './interp';
import { AggregateEvent, HeatmapData, MatchData, MatchMeta } from '../types';

export interface MapHealthReport {
  grade: 'A' | 'B' | 'C' | 'D';
  giniKill: number;
  deadArtPct: number;
  humanBotCorr: number;
  stormSharePct: number;
  hottestSector: { label: string; u: number; v: number; kills: number };
  deadestSector: { label: string; u: number; v: number; traffic: number };
  exfils: { u: number; v: number; count: number }[];
}

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function computeGini(values: number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  let sum = 0;
  let weighted = 0;
  for (let i = 0; i < n; i++) {
    sum += sorted[i];
    weighted += (i + 1) * sorted[i];
  }
  if (sum <= 0) return 0;
  return Math.max(0, Math.min(1, (2 * weighted) / (n * sum) - (n + 1) / n));
}

export function computePearson(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let sumA = 0;
  let sumB = 0;
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    if (a[i] === 0 && b[i] === 0) continue;
    sumA += a[i];
    sumB += b[i];
    cnt++;
  }
  if (cnt < 2) return 0;
  const meanA = sumA / cnt;
  const meanB = sumB / cnt;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    if (a[i] === 0 && b[i] === 0) continue;
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den > 1e-9 ? Math.max(-1, Math.min(1, num / den)) : 0;
}

/**
 * Infer extraction clusters from surviving human terminal positions across loaded matches.
 */
export function inferExfilZones(matches: MatchData[]): { u: number; v: number; count: number }[] {
  const ends: { u: number; v: number }[] = [];
  for (const m of matches) {
    for (const p of m.players) {
      if (p.bot || p.path.length === 0) continue;
      if (getPlayerDeathTime(p) === Infinity) {
        const last = p.path[p.path.length - 1];
        ends.push({ u: last[1], v: last[2] });
      }
    }
  }
  const clusters: { u: number; v: number; count: number }[] = [];
  const rad = 0.08;
  for (const pt of ends) {
    let hit = false;
    for (const c of clusters) {
      if (Math.hypot(pt.u - c.u, pt.v - c.v) <= rad) {
        c.u = (c.u * c.count + pt.u) / (c.count + 1);
        c.v = (c.v * c.count + pt.v) / (c.count + 1);
        c.count++;
        hit = true;
        break;
      }
    }
    if (!hit) clusters.push({ u: pt.u, v: pt.v, count: 1 });
  }
  return clusters.sort((a, b) => b.count - a.count).slice(0, 6);
}

export function computeMapHealthAudit(
  heatmaps: HeatmapData[],
  exploreEvents: AggregateEvent[],
  matchesMeta: MatchMeta[],
  sampleMatches: MatchData[]
): MapHealthReport {
  const sectorKills = new Array<number>(64).fill(0);
  for (const ev of exploreEvents) {
    if (ev.code !== 'K' && ev.code !== 'BK') continue;
    const col = Math.min(7, Math.max(0, Math.floor(ev.u * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((1 - ev.v) * 8)));
    sectorKills[row * 8 + col]++;
  }
  const giniKill = computeGini(sectorKills);

  let bestSecIdx = 0;
  for (let i = 1; i < 64; i++) {
    if (sectorKills[i] > sectorKills[bestSecIdx]) bestSecIdx = i;
  }
  const bCol = bestSecIdx % 8;
  const bRow = Math.floor(bestSecIdx / 8);

  const G = 128;
  const humanGrid = new Float32Array(G * G);
  const botGrid = new Float32Array(G * G);
  const sectorTraffic = new Array<number>(64).fill(0);
  let minCol = G;
  let maxCol = 0;
  let minRow = G;
  let maxRow = 0;

  for (const hf of heatmaps) {
    for (const [idx, cnt] of hf.traffic_human) {
      humanGrid[idx] += cnt;
    }
    for (const [idx, cnt] of hf.traffic_bot) {
      botGrid[idx] += cnt;
    }
  }

  for (let i = 0; i < G * G; i++) {
    const tot = humanGrid[i] + botGrid[i];
    if (tot > 0) {
      const col = i % G;
      const row = Math.floor(i / G);
      if (col < minCol) minCol = col;
      if (col > maxCol) maxCol = col;
      if (row < minRow) minRow = row;
      if (row > maxRow) maxRow = row;
      const sCol = Math.min(7, Math.floor((col / G) * 8));
      const sRow = Math.min(7, Math.floor((row / G) * 8));
      sectorTraffic[sRow * 8 + sCol] += tot;
    }
  }

  let playableCells = 0;
  let unvisitedCells = 0;
  if (maxCol >= minCol && maxRow >= minRow) {
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        playableCells++;
        if (humanGrid[r * G + c] + botGrid[r * G + c] === 0) unvisitedCells++;
      }
    }
  }
  const deadArtPct = playableCells > 0 ? (unvisitedCells / playableCells) * 100 : 0;
  const humanBotCorr = computePearson(humanGrid, botGrid);

  let deadSecIdx = 0;
  for (let i = 1; i < 64; i++) {
    if (sectorTraffic[i] < sectorTraffic[deadSecIdx]) deadSecIdx = i;
  }
  const dCol = deadSecIdx % 8;
  const dRow = Math.floor(deadSecIdx / 8);

  let totalDeaths = 0;
  let totalStorm = 0;
  for (const m of matchesMeta) {
    totalDeaths += m.deaths;
    totalStorm += m.storm;
  }
  const stormSharePct = totalDeaths > 0 ? (totalStorm / totalDeaths) * 100 : 0;

  let score = 100;
  score -= Math.max(0, (giniKill - 0.45) * 40);
  score -= Math.max(0, (deadArtPct - 25) * 0.6);
  score -= Math.max(0, stormSharePct * 2.2);
  score += Math.max(0, humanBotCorr * 10);
  const grade: 'A' | 'B' | 'C' | 'D' =
    score >= 82 ? 'A' : score >= 68 ? 'B' : score >= 52 ? 'C' : 'D';

  return {
    grade,
    giniKill,
    deadArtPct,
    humanBotCorr,
    stormSharePct,
    hottestSector: {
      label: `${COLS[bCol]}${bRow + 1}`,
      u: (bCol + 0.5) / 8,
      v: 1 - (bRow + 0.5) / 8,
      kills: sectorKills[bestSecIdx],
    },
    deadestSector: {
      label: `${COLS[dCol]}${dRow + 1}`,
      u: (dCol + 0.5) / 8,
      v: 1 - (dRow + 0.5) / 8,
      traffic: sectorTraffic[deadSecIdx],
    },
    exfils: inferExfilZones(sampleMatches),
  };
}
