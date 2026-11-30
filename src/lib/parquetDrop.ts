import { parquetReadObjects } from 'hyparquet';
import { EventCode, EventTuple, MapId, MapInfo, MatchData, PathPoint } from '../types';

const EVENT_RULES: Record<string, EventCode> = {
  Kill: 'K',
  BotKill: 'BK',
  Killed: 'D',
  BotKilled: 'BD',
  KilledByStorm: 'S',
  Loot: 'L',
};

function decodeEventName(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val instanceof Uint8Array) return new TextDecoder().decode(val);
  return String(val ?? '');
}

/**
 * Parse a client-dropped .nakama-0 Apache Parquet file (or MatchData JSON)
 * directly in the browser with zero backend calls.
 */
export async function parseDroppedTelemetryFile(
  file: File,
  maps: Record<MapId, MapInfo>,
  fallbackMap: MapId
): Promise<MatchData> {
  if (file.name.toLowerCase().endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as MatchData;
    if (!parsed.id || !Array.isArray(parsed.players)) {
      throw new Error('Invalid MatchData JSON structure');
    }
    return parsed;
  }

  const buf = await file.arrayBuffer();
  const rows = (await parquetReadObjects({ file: buf })) as Record<string, unknown>[];
  if (!rows || rows.length === 0) {
    throw new Error('Empty Parquet telemetry file');
  }

  const rawMap = String(rows[0].map_id ?? fallbackMap);
  const mapId = maps[rawMap] ? rawMap : fallbackMap;
  const cfg = maps[mapId];
  const matchId = String(rows[0].match_id ?? file.name);

  // Auto-detect epoch seconds vs milliseconds
  const rawTimes = rows.map((r) => {
    const ts = r.ts;
    if (ts instanceof Date) return ts.getTime();
    if (typeof ts === 'bigint') return Number(ts);
    return Number(ts ?? 0);
  });
  const sortedTimes = [...rawTimes].sort((a, b) => a - b);
  const med = sortedTimes[Math.floor(sortedTimes.length / 2)] || 0;
  const timesSec = rawTimes.map((v) => (med > 1e11 ? Math.floor(v / 1000) : Math.floor(v)));
  const minT = Math.min(...timesSec);
  const dur = Math.max(...timesSec) - minT;

  const yMin = cfg.yMin ?? 0;
  const byActor = new Map<string, { bot: boolean; path: PathPoint[]; ev: EventTuple[] }>();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const uid = String(r.user_id ?? 'unknown');
    const bot = /^\d+$/.test(uid);
    const evName = decodeEventName(r.event);
    const t = Math.max(0, timesSec[i] - minT);

    const x = Number(r.x ?? 0);
    const y = Number(r.y ?? yMin);
    const z = Number(r.z ?? 0);
    const u = Math.max(0, Math.min(1, Number(((x - cfg.originX) / cfg.scale).toFixed(4))));
    const v = Math.max(0, Math.min(1, Number(((z - cfg.originZ) / cfg.scale).toFixed(4))));
    const yNorm = Math.max(0, Number(((y - yMin) / cfg.scale).toFixed(5)));

    let entry = byActor.get(uid);
    if (!entry) {
      entry = { bot, path: [], ev: [] };
      byActor.set(uid, entry);
    }

    if (evName === 'Position' || evName === 'BotPosition') {
      entry.path.push([t, u, v, yNorm]);
    } else if (evName in EVENT_RULES) {
      entry.ev.push([t, u, v, EVENT_RULES[evName], 0, yNorm]);
    }
  }

  const players = Array.from(byActor.entries()).map(([uid, d]) => ({
    uid,
    bot: d.bot,
    path: d.path.sort((a, b) => a[0] - b[0]),
    ev: d.ev.sort((a, b) => a[0] - b[0]),
  }));

  return {
    id: matchId,
    map: mapId,
    date: new Date().toISOString().slice(0, 10),
    dur,
    players,
  };
}
