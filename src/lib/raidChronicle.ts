import { getPlayerDeathEvent } from './interp';
import { MapInfo, MatchData } from '../types';

export interface ChronicleBeat {
  id: string;
  t: number;
  u: number;
  v: number;
  tag: string;
  label: string;
  color: string;
}

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function uvToSector(u: number, v: number): string {
  const c = Math.min(7, Math.max(0, Math.floor(u * 8)));
  const r = Math.min(7, Math.max(0, Math.floor((1 - v) * 8)));
  return `${COLS[c]}${r + 1}`;
}

function fmtT(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Generates an interactive, timestamped match storyline from telemetry & elevation.
 */
export function buildRaidChronicle(match: MatchData, mapInfo: MapInfo): ChronicleBeat[] {
  const hero = match.players.find((p) => !p.bot && p.path.length > 0) ?? match.players[0];
  if (!hero || hero.path.length === 0) return [];

  const yMin = mapInfo.yMin ?? 0;
  const beats: ChronicleBeat[] = [];

  // 1. Spawn / Drop Point
  const p0 = hero.path[0];
  const dropY = yMin + (p0[3] ?? 0) * mapInfo.scale;
  beats.push({
    id: 'drop',
    t: p0[0],
    u: p0[1],
    v: p0[2],
    tag: fmtT(p0[0]),
    label: `Drop ${uvToSector(p0[1], p0[2])} (${dropY.toFixed(0)}u)`,
    color: '#2dd4bf',
  });

  // 2. First Kill or Loot milestone
  const kills = hero.ev
    .filter((e) => e[3] === 'K' || e[3] === 'BK')
    .sort((a, b) => a[0] - b[0]);
  if (kills.length > 0) {
    const k = kills[0];
    beats.push({
      id: 'first-kill',
      t: k[0],
      u: k[1],
      v: k[2],
      tag: fmtT(k[0]),
      label: `${kills.length}K Peak · ${uvToSector(k[1], k[2])}`,
      color: '#ff3b5c',
    });
  }

  // 3. Highest terrain elevation climbed
  let apex = hero.path[0];
  for (const pt of hero.path) {
    if ((pt[3] ?? 0) > (apex[3] ?? 0)) apex = pt;
  }
  const apexY = yMin + (apex[3] ?? 0) * mapInfo.scale;
  if (apex[0] > p0[0] + 10) {
    beats.push({
      id: 'apex',
      t: apex[0],
      u: apex[1],
      v: apex[2],
      tag: fmtT(apex[0]),
      label: `Ridge ${apexY.toFixed(0)}u`,
      color: '#d1ff00',
    });
  }

  // 4. Final outcome (Death / Storm / Survival)
  const death = getPlayerDeathEvent(hero);
  if (death) {
    beats.push({
      id: 'end',
      t: death[0],
      u: death[1],
      v: death[2],
      tag: fmtT(death[0]),
      label: `${death[3] === 'S' ? 'Storm' : 'KIA'} ${uvToSector(death[1], death[2])}`,
      color: death[3] === 'S' ? '#c084fc' : '#ff7a2f',
    });
  } else {
    const last = hero.path[hero.path.length - 1];
    beats.push({
      id: 'end',
      t: last[0],
      u: last[1],
      v: last[2],
      tag: fmtT(last[0]),
      label: `Last Known · Survived ${uvToSector(last[1], last[2])}`,
      color: '#34d399',
    });
  }

  return beats.sort((a, b) => a.t - b.t);
}
