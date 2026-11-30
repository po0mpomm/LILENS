import { useEffect, useMemo, useRef, useState } from 'react';
import { PackedHilbertRTree } from '../dsa/SpatialIndex';
import {
  loadAggregate,
  loadHeatmap,
  loadIndex,
  loadMatch,
  loadTerrain,
} from '../lib/dataLoader';
import { computeMapHealthAudit } from '../lib/mapHealthAudit';
import { Action } from '../state';
import { buildHeatmap3D } from '../scene/heatmapTexture3D';
import { Event3DItem } from '../scene/EventBeacons3D';
import {
  AggregateData,
  AggregateEvent,
  AppState,
  HeatmapData,
  IndexData,
  MatchData,
  SplitMode3D,
  TerrainData,
} from '../types';

export function useTelemetryStore(
  state: AppState,
  dispatch: React.Dispatch<Action>,
  opts: {
    coverageMode: boolean;
    splitMode: SplitMode3D;
    swarmActive: boolean;
    showExfils: boolean;
    auditOpen: boolean;
  }
) {
  const [indexData, setIndexData] = useState<IndexData | null>(null);
  const [terrainData, setTerrainData] = useState<TerrainData | null>(null);
  const [aggregates, setAggregates] = useState<AggregateData[]>([]);
  const [heatmaps, setHeatmaps] = useState<HeatmapData[]>([]);
  const [activeMatch, setActiveMatch] = useState<MatchData | null>(null);
  const [swarmMatches, setSwarmMatches] = useState<MatchData[]>([]);
  const [swarmT, setSwarmT] = useState(0);
  const [loadingData, setLoadingData] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    loadIndex()
      .then((data) => {
        setIndexData(data);
        dispatch({ type: 'INIT_FROM_INDEX', index: data });
      })
      .catch((err) => setErrorMsg(String(err)));
  }, [dispatch]);

  useEffect(() => {
    if (!state.map) return;
    let cancelled = false;
    loadTerrain(state.map).then((t) => {
      if (!cancelled) setTerrainData(t);
    });
    return () => {
      cancelled = true;
    };
  }, [state.map]);

  useEffect(() => {
    if (!indexData || !state.map) return;
    let cancelled = false;
    setLoadingData(true);
    const targetDays =
      state.dates.length > 0 ? state.dates : indexData.days.map((d) => d.iso);

    Promise.all([
      Promise.all(targetDays.map((d) => loadAggregate(state.map, d))),
      Promise.all(targetDays.map((d) => loadHeatmap(state.map, d))),
    ]).then(([aggs, heats]) => {
      if (cancelled) return;
      setAggregates(aggs.filter((x): x is AggregateData => x !== null));
      setHeatmaps(heats.filter((x): x is HeatmapData => x !== null));
      setLoadingData(false);
    });

    return () => {
      cancelled = true;
    };
  }, [indexData, state.map, state.dates]);

  useEffect(() => {
    if (state.mode !== 'match' || !state.matchId) {
      setActiveMatch(null);
      return;
    }
    let cancelled = false;
    loadMatch(state.matchId)
      .then((m) => {
        if (!cancelled) setActiveMatch(m);
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [state.mode, state.matchId]);

  // 60fps Match Replay clock (ref-tracked t avoids 60fps rAF effect teardown)
  const playbackTRef = useRef(state.playback.t);
  if (!state.playback.playing) {
    playbackTRef.current = state.playback.t;
  }

  useEffect(() => {
    if (state.mode !== 'match' || !state.playback.playing || !activeMatch) return;
    let raf = 0;
    let last = performance.now();
    const dur = Math.max(1, activeMatch.dur);
    playbackTRef.current = state.playback.t;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = playbackTRef.current + dt * state.playback.speed;
      if (next >= dur) {
        if (state.playback.loop) {
          playbackTRef.current = 0;
          dispatch({ type: 'SET_PLAYBACK', playback: { t: 0 } });
        } else {
          playbackTRef.current = dur;
          dispatch({ type: 'SET_PLAYBACK', playback: { t: dur, playing: false } });
          return;
        }
      } else {
        playbackTRef.current = next;
        dispatch({ type: 'SET_PLAYBACK', playback: { t: next } });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    state.mode,
    state.playback.playing,
    state.playback.speed,
    state.playback.loop,
    activeMatch,
    dispatch,
  ]);

  const mapDateMatches = useMemo(() => {
    if (!indexData || !state.map) return [];
    const dateSet = state.dates.length > 0 ? new Set(state.dates) : null;
    return indexData.matches.filter((m) => {
      if (m.map !== state.map) return false;
      if (dateSet && !dateSet.has(m.date)) return false;
      return true;
    });
  }, [indexData, state.map, state.dates]);

  const displayedMatches = useMemo(() => {
    const q = state.searchQuery.trim().toLowerCase();
    return mapDateMatches.filter((m) => {
      if (q && !m.id.toLowerCase().includes(q)) return false;
      if (state.quickFilter === 'bots' && m.bots === 0) return false;
      if (state.quickFilter === 'bot_only' && m.humans !== 0) return false;
      if (state.quickFilter === 'multi_human' && m.humans < 2) return false;
      if (state.quickFilter === 'storm' && m.storm === 0) return false;
      return true;
    });
  }, [mapDateMatches, state.searchQuery, state.quickFilter]);

  const allowedMatchIds = useMemo(
    () => new Set(displayedMatches.map((m) => m.id)),
    [displayedMatches]
  );

  const kpis = useMemo(() => {
    let kills = 0;
    let deaths = 0;
    let loot = 0;
    for (const m of displayedMatches) {
      kills += m.kills;
      deaths += m.deaths;
      loot += m.loot;
    }
    return { matches: displayedMatches.length, kills, deaths, loot };
  }, [displayedMatches]);

  const rawAggEvents = useMemo<AggregateEvent[]>(() => {
    const out: AggregateEvent[] = [];
    for (const agg of aggregates) {
      for (const row of agg.ev) {
        const [mIdx, t, u, v, code, botFlag, dupFlag] = row;
        out.push({
          matchId: agg.matches[mIdx],
          t,
          u,
          v,
          code,
          isBot: botFlag === 1,
          isDup: dupFlag === 1,
        });
      }
    }
    return out;
  }, [aggregates]);

  const exploreEvents = useMemo<AggregateEvent[]>(() => {
    if (state.mode !== 'explore') return [];
    const [tMin, tMax] = state.exploreTimeRange;
    const out: AggregateEvent[] = [];

    for (const ev of rawAggEvents) {
      if (!allowedMatchIds.has(ev.matchId)) continue;
      if (!state.showDuplicates && ev.isDup) continue;
      if (ev.isBot && !state.actors.bots) continue;
      if (!ev.isBot && !state.actors.humans) continue;
      if (ev.t < tMin || ev.t > tMax) continue;

      if ((ev.code === 'K' || ev.code === 'BK') && !state.eventToggles.K) continue;
      if ((ev.code === 'D' || ev.code === 'BD') && !state.eventToggles.D) continue;
      if (ev.code === 'S' && !state.eventToggles.S) continue;
      if (ev.code === 'L' && !state.eventToggles.L) continue;

      out.push(ev);
    }
    return out;
  }, [
    state.mode,
    rawAggEvents,
    allowedMatchIds,
    state.showDuplicates,
    state.actors,
    state.exploreTimeRange,
    state.eventToggles,
  ]);

  const events3D = useMemo<Event3DItem[]>(() => {
    if (state.mode === 'match' && activeMatch) {
      const out: Event3DItem[] = [];
      for (const p of activeMatch.players) {
        if (p.bot && !state.actors.bots) continue;
        if (!p.bot && !state.actors.humans) continue;
        for (const ev of p.ev) {
          if (ev[0] > state.playback.t) continue;
          if (!state.showDuplicates && ev[4] === 1) continue;
          out.push({
            t: ev[0],
            u: ev[1],
            v: ev[2],
            yNorm: ev[5],
            code: ev[3],
            isBot: p.bot,
            matchId: activeMatch.id,
          });
        }
      }
      return out;
    }

    return exploreEvents.map((e) => ({
      t: e.t,
      u: e.u,
      v: e.v,
      code: e.code,
      isBot: e.isBot,
      matchId: e.matchId,
    }));
  }, [
    state.mode,
    activeMatch,
    state.actors,
    state.playback.t,
    state.showDuplicates,
    exploreEvents,
  ]);

  const heatmap3D = useMemo(() => {
    const actorA = opts.splitMode === 'actors' ? 'human' : state.heatmapOpts.actorSplit;
    const rangeA: [number, number] =
      opts.splitMode === 'phase' ? [0, 180] : state.exploreTimeRange;
    // Timed buckets & actor splits exist on the traffic layer, so phase/actors force traffic
    const layerA =
      opts.splitMode === 'risk'
        ? 'kill'
        : opts.splitMode === 'phase' || opts.splitMode === 'actors'
          ? 'traffic'
          : opts.splitMode !== 'off' && state.heatmap === 'off'
            ? 'traffic'
            : state.heatmap;
    const sourceA =
      opts.splitMode === 'dates' && heatmaps.length > 0 ? [heatmaps[0]] : heatmaps;
    return buildHeatmap3D(
      sourceA,
      layerA,
      actorA,
      state.heatmapOpts.radius,
      rangeA,
      opts.coverageMode
    );
  }, [
    heatmaps,
    state.heatmap,
    state.heatmapOpts.actorSplit,
    state.heatmapOpts.radius,
    state.exploreTimeRange,
    opts.coverageMode,
    opts.splitMode,
  ]);

  const heatmap3DB = useMemo(() => {
    if (opts.splitMode === 'off') return null;
    const layerB =
      opts.splitMode === 'risk' || opts.splitMode === 'phase' || opts.splitMode === 'actors'
        ? 'traffic'
        : state.heatmap === 'off'
          ? 'traffic'
          : state.heatmap;
    const actorB = opts.splitMode === 'actors' ? 'bot' : state.heatmapOpts.actorSplit;
    const rangeB: [number, number] =
      opts.splitMode === 'phase' ? [180, 99999] : state.exploreTimeRange;
    const sourceB =
      opts.splitMode === 'dates' && heatmaps.length > 0
        ? [heatmaps[heatmaps.length - 1]]
        : heatmaps;
    return buildHeatmap3D(sourceB, layerB, actorB, state.heatmapOpts.radius, rangeB, false);
  }, [
    heatmaps,
    state.heatmap,
    state.heatmapOpts.actorSplit,
    state.heatmapOpts.radius,
    state.exploreTimeRange,
    opts.splitMode,
  ]);

  useEffect(() => () => heatmap3D?.texture.dispose(), [heatmap3D]);
  useEffect(() => () => heatmap3DB?.texture.dispose(), [heatmap3DB]);

  // Lazy load sample matches for Swarm Flow or Exfil Inference
  useEffect(() => {
    if ((!opts.swarmActive && !opts.showExfils && !opts.auditOpen) || state.mode !== 'explore') {
      return;
    }
    let cancelled = false;
    const sampleIds = displayedMatches.slice(0, opts.swarmActive ? 40 : 15).map((m) => m.id);
    Promise.all(
      sampleIds.map((id) =>
        loadMatch(id).catch((err) => {
          console.warn(`Failed to preload match ${id}:`, err);
          return null;
        })
      )
    ).then((res) => {
      if (!cancelled) setSwarmMatches(res.filter((x): x is MatchData => x !== null));
    });
    return () => {
      cancelled = true;
    };
  }, [opts.swarmActive, opts.showExfils, opts.auditOpen, state.mode, displayedMatches]);

  useEffect(() => {
    if (!opts.swarmActive || state.mode !== 'explore' || swarmMatches.length === 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setSwarmT((prev) => (prev + dt * 28 > 820 ? 0 : prev + dt * 28));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [opts.swarmActive, state.mode, swarmMatches.length]);

  const exploreRTree = useMemo(() => {
    const coords = new Float32Array(exploreEvents.length * 2);
    for (let i = 0; i < exploreEvents.length; i++) {
      coords[i * 2] = exploreEvents[i].u;
      coords[i * 2 + 1] = exploreEvents[i].v;
    }
    return new PackedHilbertRTree(coords);
  }, [exploreEvents]);

  const stormEvents = useMemo(
    () => exploreEvents.filter((e) => e.code === 'S'),
    [exploreEvents]
  );

  const zoneStats = useMemo(() => {
    if (!state.zoneRect) return null;
    const u0 = Math.min(state.zoneRect.u0, state.zoneRect.u1);
    const u1 = Math.max(state.zoneRect.u0, state.zoneRect.u1);
    const v0 = Math.min(state.zoneRect.v0, state.zoneRect.v1);
    const v1 = Math.max(state.zoneRect.v0, state.zoneRect.v1);
    const matchCounts = new Map<string, number>();
    let kills = 0;
    let deaths = 0;
    let storm = 0;
    let loot = 0;

    for (const idx of exploreRTree.range(u0, v0, u1, v1)) {
      const ev = exploreEvents[idx];
      matchCounts.set(ev.matchId, (matchCounts.get(ev.matchId) ?? 0) + 1);
      if (ev.code === 'K' || ev.code === 'BK') kills++;
      else if (ev.code === 'D' || ev.code === 'BD') deaths++;
      else if (ev.code === 'S') {
        storm++;
        deaths++;
      } else if (ev.code === 'L') loot++;
    }

    let topMatchId: string | null = null;
    let best = 0;
    for (const [mid, c] of matchCounts) {
      if (c > best) {
        best = c;
        topMatchId = mid;
      }
    }
    return { matches: matchCounts.size, kills, deaths, storm, loot, topMatchId };
  }, [state.zoneRect, exploreEvents, exploreRTree]);

  const auditReport = useMemo(() => {
    const sample = activeMatch ? [activeMatch, ...swarmMatches] : swarmMatches;
    return computeMapHealthAudit(heatmaps, exploreEvents, displayedMatches, sample);
  }, [heatmaps, exploreEvents, displayedMatches, activeMatch, swarmMatches]);

  return {
    indexData,
    terrainData,
    heatmaps,
    activeMatch,
    swarmMatches,
    swarmT,
    loadingData,
    errorMsg,
    displayedMatches,
    allowedMatchIds,
    kpis,
    rawAggEvents,
    exploreEvents,
    exploreRTree,
    stormEvents,
    events3D,
    heatmap3D,
    heatmap3DB,
    zoneStats,
    auditReport,
  };
}
