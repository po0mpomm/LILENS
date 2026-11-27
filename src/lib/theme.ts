import { EventCode } from '../types';

export const THEME = {
  humanPath: {
    color: '#00E5FF',
    lineWidth: 2.5,
    alpha: 1.0,
  },
  botPath: {
    color: '#FFA726',
    lineWidth: 1.2,
    alpha: 0.55,
  },
  ghostPath: {
    color: '#E2E8F0',
    lineWidth: 1.0,
    alpha: 0.16,
  },
  killMarker: {
    color: '#FF1744',
    size: 7,
    stroke: 2.4,
  },
  deathMarker: {
    fillColor: '#FF6D00',
    strokeColor: '#FFFFFF',
    radius: 6,
    stroke: 1.5,
  },
  stormMarker: {
    color: '#E040FB',
    strokeColor: '#FFFFFF',
    size: 9,
  },
  lootMarker: {
    color: '#69F0AE',
    strokeColor: '#064E3B',
    size: 5,
    stroke: 1.2,
  },
  humanDot: {
    color: '#00E5FF',
    radius: 5.5,
    stroke: 2,
    strokeColor: '#FFFFFF',
  },
  botDot: {
    color: '#FFA726',
    radius: 3.5,
    stroke: 1.5,
    strokeColor: '#FFFFFF',
  },
  deadDot: {
    color: '#FF1744',
    radius: 4,
    alpha: 0.55,
  },
  heatmapMaxOpacity: 0.65,
} as const;

export const EVENT_LABELS: Record<EventCode, string> = {
  K: 'Player Kill (PvP)',
  BK: 'Bot Kill',
  D: 'Killed by Player',
  BD: 'Killed by Bot',
  S: 'Killed by Storm',
  L: 'Loot Pickup',
};

export function eventCategory(code: EventCode): 'K' | 'D' | 'S' | 'L' {
  if (code === 'K' || code === 'BK') return 'K';
  if (code === 'D' || code === 'BD') return 'D';
  if (code === 'S') return 'S';
  return 'L';
}
