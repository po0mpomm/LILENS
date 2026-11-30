import {
  AggregateData,
  HeatmapData,
  IndexData,
  MapId,
  MatchData,
  TerrainData,
} from '../types';

export interface ValidationReport {
  files_read: number;
  rows_read: number;
  matches: number;
  unique_humans: number;
  unique_bots: number;
  event_counts: Record<string, number>;
  flagged_duplicates: number;
  collapsed_position_duplicates: number;
  match_duration_s: { min: number; median: number; max: number };
  matches_by_human_count: Record<string, number>;
  n1_numeric_ids_with_position: { ids: string[]; rows: number; matches: number };
  n5_multi_day_matches: Record<string, Record<string, number>>;
  n8_duplicate_file_across_folders: Record<string, string[]>;
  days: { iso: string; label: string; matches: number; partial: boolean }[];
}

const matchCache = new Map<string, MatchData>();
const aggCache = new Map<string, AggregateData>();
const heatCache = new Map<string, HeatmapData>();
const terrainCache = new Map<string, TerrainData>();
const inflight = new Map<string, Promise<unknown>>();
let indexCache: IndexData | null = null;
let reportCache: ValidationReport | null = null;

function dedupedFetch<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fetcher().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export async function loadIndex(): Promise<IndexData> {
  if (indexCache) return indexCache;
  return dedupedFetch('index', async () => {
    const res = await fetch('/data/index.json');
    if (!res.ok) throw new Error(`Failed to load index.json (${res.status})`);
    indexCache = (await res.json()) as IndexData;
    return indexCache;
  });
}

export async function loadReport(): Promise<ValidationReport> {
  if (reportCache) return reportCache;
  return dedupedFetch('report', async () => {
    const res = await fetch('/data/report.json');
    if (!res.ok) throw new Error(`Failed to load report.json (${res.status})`);
    reportCache = (await res.json()) as ValidationReport;
    return reportCache;
  });
}

export function registerCustomMatch(match: MatchData): void {
  matchCache.set(match.id, match);
}

export async function loadMatch(matchId: string): Promise<MatchData> {
  const cached = matchCache.get(matchId);
  if (cached) return cached;
  return dedupedFetch(`match:${matchId}`, async () => {
    const safeName = matchId.replace(/\//g, '_');
    const res = await fetch(`/data/matches/${encodeURIComponent(safeName)}.json`);
    if (!res.ok) throw new Error(`Match data unavailable (${res.status})`);
    const data = (await res.json()) as MatchData;
    matchCache.set(matchId, data);
    return data;
  });
}

export async function loadAggregate(map: MapId, day: string): Promise<AggregateData | null> {
  const key = `${map}_${day}`;
  const cached = aggCache.get(key);
  if (cached) return cached;
  return dedupedFetch(`agg:${key}`, async () => {
    const res = await fetch(`/data/aggregate/${encodeURIComponent(key)}.json`);
    if (!res.ok) return null;
    const data = (await res.json()) as AggregateData;
    aggCache.set(key, data);
    return data;
  });
}

export async function loadHeatmap(map: MapId, day: string): Promise<HeatmapData | null> {
  const key = `${map}_${day}`;
  const cached = heatCache.get(key);
  if (cached) return cached;
  return dedupedFetch(`heat:${key}`, async () => {
    const res = await fetch(`/data/heatmaps/${encodeURIComponent(key)}.json`);
    if (!res.ok) return null;
    const data = (await res.json()) as HeatmapData;
    heatCache.set(key, data);
    return data;
  });
}

export async function loadTerrain(map: MapId): Promise<TerrainData | null> {
  const cached = terrainCache.get(map);
  if (cached) return cached;
  return dedupedFetch(`terrain:${map}`, async () => {
    const res = await fetch(`/data/terrain/${encodeURIComponent(map)}.json`);
    if (!res.ok) return null;
    const data = (await res.json()) as TerrainData;
    terrainCache.set(map, data);
    return data;
  });
}
