import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import './hud/visor.css';
import { CanvasView } from './components/CanvasView';
import { ArenaHighlightsHUD } from './hud/ArenaHighlightsHUD';
import { AuditModal } from './hud/AuditModal';
import { CommandPalette } from './hud/CommandPalette';
import { DevTelemetryHUD } from './hud/DevTelemetryHUD';
import { ElevationProfileSVG } from './hud/ElevationProfileSVG';
import { RaidTimelineHUD } from './hud/RaidTimelineHUD';
import { TacticalTopBar } from './hud/TacticalTopBar';
import { InspectorDrawer, MatchesDrawer } from './hud/VisorDrawer';
import {
  loadAggregate,
  loadHeatmap,
  loadIndex,
  loadMatch,
  loadTerrain,
  registerCustomMatch,
} from './lib/dataLoader';
import { computeMapHealthAudit } from './lib/mapHealthAudit';
import { parseDroppedTelemetryFile } from './lib/parquetDrop';
import { buildRaidChronicle } from './lib/raidChronicle';
import { sampleTerrainHeight } from './scene/coord3D';
import { CameraRig } from './scene/CameraRig';
import { Event3DItem, EventBeacons3D } from './scene/EventBeacons3D';
import { buildHeatmap3D } from './scene/heatmapTexture3D';
import { computeSightlineIsovist, SightlineIsovist3D } from './scene/SightlineIsovist3D';
import { computeRuler3DStats, Ruler3DPoint, SpatialTools3D } from './scene/SpatialTools3D';
import { StormDome } from './scene/StormDome';
import { SwarmFlow3D } from './scene/SwarmFlow3D';
import { TerrainHoverInfo, TerrainMesh } from './scene/TerrainMesh';
import { Trajectories3D } from './scene/Trajectories3D';
import { PillarHoverInfo, VolumetricHeatmap } from './scene/VolumetricHeatmap';
import { LightingPreset, WorldCanvas } from './scene/WorldCanvas';
import { WorldLabels3D } from './scene/WorldLabels3D';
import { StateProvider, useAppState } from './state';
import {
  AggregateData,
  AggregateEvent,
  CameraMode3D,
  HeatmapData,
  IndexData,
  MatchData,
  TerrainData,
} from './types';

function UnifiedShell() {
  const { state, dispatch } = useAppState();
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [dimension, setDimension] = useState<'2d' | '3d'>('3d');
  const [indexData, setIndexData] = useState<IndexData | null>(null);
  const [terrainData, setTerrainData] = useState<TerrainData | null>(null);
  const [terrainMesh, setTerrainMesh] = useState<THREE.Mesh | null>(null);
  const [aggregates, setAggregates] = useState<AggregateData[]>([]);
  const [heatmaps, setHeatmaps] = useState<HeatmapData[]>([]);
  const [activeMatch, setActiveMatch] = useState<MatchData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Persistent Diegetic Visor HUD states (shared seamlessly across 2D & 3D)
  const [cameraMode, setCameraMode] = useState<CameraMode3D>('orbit');
  const [bearingDeg, setBearingDeg] = useState(0);
  const [resetCamSignal, setResetCamSignal] = useState(0);
  const [topDownSignal, setTopDownSignal] = useState(0);
  const [zoomSignal, setZoomSignal] = useState<{ dir: 1 | -1; seq: number } | null>(null);
  const [flyTarget, setFlyTarget] = useState<{
    u: number;
    v: number;
    close?: boolean;
    seq: number;
  } | null>(null);
  const [hoveredPillar, setHoveredPillar] = useState<PillarHoverInfo | null>(null);
  const [selectedPillar, setSelectedPillar] = useState<PillarHoverInfo | null>(null);
  const [hoveredEvent, setHoveredEvent] = useState<Event3DItem | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<Event3DItem | null>(null);

  // Full-bleed War-Room default: 95%+ 3D world open; drawers slide in via V / I / CMD+K
  const [matchesOpen, setMatchesOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [devHudOpen, setDevHudOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [showExfils, setShowExfils] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [dossierOpen, setDossierOpen] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  const [coverageMode, setCoverageMode] = useState(false);
  const [volumetricPillars, setVolumetricPillars] = useState(true);
  const [stormDome, setStormDome] = useState(false);
  const [showContours, setShowContours] = useState(true);
  const [showKillArcs, setShowKillArcs] = useState(true);
  const [verticalExag, setVerticalExag] = useState(1.6);
  const [lightingMode, setLightingMode] = useState<LightingPreset>('overcast');
  const [splitMode, setSplitMode] = useState<'off' | 'phase' | 'actors'>('off');
  const [splitU, setSplitU] = useState(0.5);

  const [hoverInfo, setHoverInfo] = useState<TerrainHoverInfo | null>(null);
  const [zoneCornerA, setZoneCornerA] = useState<[number, number] | null>(null);
  const [rulerPoints, setRulerPoints] = useState<Ruler3DPoint[]>([]);
  const [sightlineOrigin, setSightlineOrigin] = useState<TerrainHoverInfo | null>(null);
  const [stormSimCenter, setStormSimCenter] = useState<[number, number] | null>(null);
  const [stormSimRadiusU, setStormSimRadiusU] = useState(260);
  const [swarmActive, setSwarmActive] = useState(false);
  const [swarmMatches, setSwarmMatches] = useState<MatchData[]>([]);
  const [swarmT, setSwarmT] = useState(0);

  useEffect(() => {
    loadIndex()
      .then((data) => {
        setIndexData(data);
        dispatch({ type: 'INIT_FROM_INDEX', index: data });
      })
      .catch((err) => setErrorMsg(String(err)));
  }, [dispatch]);

  // Load 256x256 3D terrain heightfield when active map changes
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

  // Load aggregate & heatmap files for active map + selected days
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

  // Load active match for 2D/3D Replay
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

  // 60fps Replay clock
  useEffect(() => {
    if (state.mode !== 'match' || !state.playback.playing || !activeMatch) return;
    let raf = 0;
    let last = performance.now();
    const dur = Math.max(1, activeMatch.dur);

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = state.playback.t + dt * state.playback.speed;
      if (next >= dur) {
        if (state.playback.loop) {
          dispatch({ type: 'SET_PLAYBACK', playback: { t: 0 } });
        } else {
          dispatch({ type: 'SET_PLAYBACK', playback: { t: dur, playing: false } });
          return;
        }
      } else {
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
    state.playback.t,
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

  // All aggregate events (unfiltered by toggles, passed to CanvasView which applies toggles)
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

  // Filtered Explore events for 3D & Zone stats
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

  // GPU KDE heatmap texture + volumetric density grid (plus Split-Lens comparison B texture)
  const heatmap3D = useMemo(() => {
    const actorA = splitMode === 'actors' ? 'human' : state.heatmapOpts.actorSplit;
    const rangeA: [number, number] = splitMode === 'phase' ? [0, 180] : state.exploreTimeRange;
    const layerA = splitMode !== 'off' && state.heatmap === 'off' ? 'traffic' : state.heatmap;
    return buildHeatmap3D(
      heatmaps,
      layerA,
      actorA,
      state.heatmapOpts.radius,
      rangeA,
      coverageMode
    );
  }, [
    heatmaps,
    state.heatmap,
    state.heatmapOpts.actorSplit,
    state.heatmapOpts.radius,
    state.exploreTimeRange,
    coverageMode,
    splitMode,
  ]);

  const heatmap3DB = useMemo(() => {
    if (splitMode === 'off') return null;
    const layerB = state.heatmap === 'off' ? 'traffic' : state.heatmap;
    const actorB = splitMode === 'actors' ? 'bot' : state.heatmapOpts.actorSplit;
    const rangeB: [number, number] = splitMode === 'phase' ? [180, 99999] : state.exploreTimeRange;
    return buildHeatmap3D(
      heatmaps,
      layerB,
      actorB,
      state.heatmapOpts.radius,
      rangeB,
      false
    );
  }, [
    heatmaps,
    state.heatmap,
    state.heatmapOpts.actorSplit,
    state.heatmapOpts.radius,
    state.exploreTimeRange,
    splitMode,
  ]);

  useEffect(() => {
    return () => {
      heatmap3D?.texture.dispose();
    };
  }, [heatmap3D]);

  useEffect(() => {
    return () => {
      heatmap3DB?.texture.dispose();
    };
  }, [heatmap3DB]);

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

    for (const ev of exploreEvents) {
      if (ev.u < u0 || ev.u > u1 || ev.v < v0 || ev.v > v1) continue;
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
  }, [state.zoneRect, exploreEvents]);

  const rulerStats = useMemo(() => {
    if (rulerPoints.length !== 2 || !indexData || !state.map) return null;
    const mapInfo = indexData.maps[state.map];
    if (!mapInfo) return null;
    return computeRuler3DStats(
      rulerPoints[0],
      rulerPoints[1],
      mapInfo,
      terrainMesh,
      terrainData,
      verticalExag
    );
  }, [rulerPoints, indexData, state.map, terrainMesh, terrainData, verticalExag]);

  const activePillar = selectedPillar ?? hoveredPillar;
  const pillarBreakdown = useMemo(() => {
    if (!activePillar) return null;
    const r = 0.035;
    let kills = 0;
    let deaths = 0;
    let storm = 0;
    let loot = 0;
    const matchCounts = new Map<string, number>();

    for (const ev of exploreEvents) {
      if (Math.abs(ev.u - activePillar.u) > r || Math.abs(ev.v - activePillar.v) > r) continue;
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

    return {
      ...activePillar,
      kills,
      deaths,
      storm,
      loot,
      matches: matchCounts.size,
      topMatchId,
    };
  }, [activePillar, exploreEvents]);

  const handleTerrainClick = useCallback(
    (info: TerrainHoverInfo) => {
      if (state.activeTool === 'storm') {
        setStormSimCenter([info.u, info.v]);
        setStormDome(true);
      } else if (state.activeTool === 'sightline') {
        setSightlineOrigin(info);
      } else if (state.activeTool === 'ruler') {
        setRulerPoints((prev) => {
          const next = prev.length >= 2 ? [info] : [...prev, info];
          if (next.length === 2) setInspectorOpen(true);
          return next;
        });
      } else if (state.activeTool === 'zone') {
        if (!zoneCornerA) {
          setZoneCornerA([info.u, info.v]);
        } else {
          dispatch({
            type: 'SET_ZONE_RECT',
            zone: { u0: zoneCornerA[0], v0: zoneCornerA[1], u1: info.u, v1: info.v },
          });
          setZoneCornerA(null);
          setInspectorOpen(true);
        }
      }
    },
    [state.activeTool, zoneCornerA, dispatch]
  );

  // Preload up to 40 matches for multi-match 3D Swarm Flow Time-Lapse or Audit Exfil inference
  useEffect(() => {
    if ((!swarmActive && !showExfils && !auditOpen) || state.mode !== 'explore') return;
    let cancelled = false;
    const sampleIds = displayedMatches.slice(0, swarmActive ? 40 : 15).map((m) => m.id);
    Promise.all(sampleIds.map((id) => loadMatch(id).catch(() => null))).then((res) => {
      if (!cancelled) setSwarmMatches(res.filter((x): x is MatchData => x !== null));
    });
    return () => {
      cancelled = true;
    };
  }, [swarmActive, showExfils, auditOpen, state.mode, displayedMatches]);

  // Animate Swarm Flow clock (t = 0 -> 820s looping at 28x speed)
  useEffect(() => {
    if (!swarmActive || state.mode !== 'explore' || swarmMatches.length === 0) return;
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
  }, [swarmActive, state.mode, swarmMatches.length]);

  const handleDropTelemetryFile = useCallback(
    async (file: File) => {
      if (!indexData) throw new Error('Index not loaded yet');
      const parsed = await parseDroppedTelemetryFile(file, indexData.maps, state.map);
      registerCustomMatch(parsed);
      setDimension('3d');
      dispatch({ type: 'SELECT_MATCH', matchId: parsed.id, map: parsed.map });
    },
    [indexData, state.map, dispatch]
  );

  const handleSetDimension = useCallback(
    (dim: '2d' | '3d') => {
      if (dim === '2d') {
        dispatch({ type: 'SET_PROJECTION', projection: '2d' });
      }
      setDimension(dim);
    },
    [dispatch]
  );

  const handleSnapshot = useCallback(() => {
    const selector = dimension === '3d' ? '.stage-layer.active canvas' : null;
    const canvas = selector
      ? (document.querySelector(selector) as HTMLCanvasElement | null)
      : fgCanvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `lila-black-${state.map || 'arena'}-${dimension}.png`;
    a.click();
  }, [dimension, state.map]);

  const handleShareLink = useCallback(() => {
    navigator.clipboard?.writeText(window.location.href).catch(() => { });
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }, []);

  // Designer & Developer keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdkOpen((o) => !o);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '2') handleSetDimension('2d');
      else if (e.key === '3') handleSetDimension('3d');
      else if (e.key === 'v' || e.key === 'V') setMatchesOpen((o) => !o);
      else if (e.key === 'i' || e.key === 'I') setInspectorOpen((o) => !o);
      else if (e.key === ' ' && state.mode === 'match') {
        e.preventDefault();
        dispatch({ type: 'SET_PLAYBACK', playback: { playing: !state.playback.playing } });
      } else if (e.key === 'Escape') {
        if (cmdkOpen) setCmdkOpen(false);
        dispatch({ type: 'SET_ZONE_RECT', zone: null });
        setRulerPoints([]);
        setZoneCornerA(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSetDimension, state.mode, state.playback.playing, cmdkOpen, dispatch]);

  const mapInfo = indexData && state.map ? indexData.maps[state.map] : null;

  const sightlineData = useMemo(() => {
    if (!sightlineOrigin || !mapInfo) return null;
    return computeSightlineIsovist(
      sightlineOrigin,
      terrainMesh,
      terrainData,
      mapInfo,
      exploreEvents,
      verticalExag
    );
  }, [sightlineOrigin, mapInfo, terrainMesh, terrainData, exploreEvents, verticalExag]);

  useEffect(() => {
    return () => {
      sightlineData?.fanGeometry.dispose();
    };
  }, [sightlineData]);

  const stormSimStats = useMemo(() => {
    if (!stormSimCenter || !mapInfo) return null;
    const stormEvents = exploreEvents.filter((e) => e.code === 'S');
    const rUv = stormSimRadiusU / Math.max(1, mapInfo.scale);
    let insideSaved = 0;
    for (const ev of stormEvents) {
      if (Math.hypot(ev.u - stormSimCenter[0], ev.v - stormSimCenter[1]) <= rUv) insideSaved++;
    }
    const pctSaved = stormEvents.length > 0 ? (insideSaved / stormEvents.length) * 100 : 0;
    return {
      totalStorm: stormEvents.length,
      savedCount: insideSaved,
      pctSaved,
      worldRadius3D: rUv * 100,
    };
  }, [stormSimCenter, stormSimRadiusU, mapInfo, exploreEvents]);

  const auditReport = useMemo(() => {
    const sample = activeMatch ? [activeMatch, ...swarmMatches] : swarmMatches;
    return computeMapHealthAudit(heatmaps, exploreEvents, displayedMatches, sample);
  }, [heatmaps, exploreEvents, displayedMatches, activeMatch, swarmMatches]);

  const chronicleBeats = useMemo(() => {
    if (state.mode !== 'match' || !activeMatch || !mapInfo) return [];
    return buildRaidChronicle(activeMatch, mapInfo);
  }, [state.mode, activeMatch, mapInfo]);

  return (
    <div className="stage-viewport">
      {/* 2D Orthographic Canvas Stage */}
      <div className={`stage-layer ${dimension === '2d' ? 'active' : 'inactive'}`}>
        <CanvasView
          bgCanvasRef={bgCanvasRef}
          fgCanvasRef={fgCanvasRef}
          mapInfo={mapInfo}
          aggEvents={rawAggEvents}
          allowedMatchIds={allowedMatchIds}
          heatmaps={heatmaps}
          samplePlayers={[]}
          activeMatch={activeMatch}
          maxDur={indexData?.maxDur ?? 900}
          loadingData={loadingData}
        />
      </div>

      {/* 3D Realistic PBR Terrain Stage (default) */}
      <div className={`stage-layer ${dimension === '3d' ? 'active' : 'inactive'}`}>
        {mapInfo && (
          <WorldCanvas lightingMode={lightingMode}>
            <TerrainMesh
              mapInfo={mapInfo}
              terrain={terrainData}
              heatmapTexture={heatmap3D?.texture ?? null}
              heatmapTextureB={heatmap3DB?.texture ?? null}
              splitEnabled={splitMode !== 'off'}
              splitU={splitU}
              nightMode={lightingMode === 'night'}
              heatmapOpacity={state.heatmapOpts.opacity}
              mapDim={state.mapDim}
              showContours={showContours}
              showGrid={state.showGrid}
              coverageMode={coverageMode}
              verticalExag={verticalExag}
              onHover={setHoverInfo}
              onTerrainClick={handleTerrainClick}
              onMeshReady={setTerrainMesh}
            />

            <VolumetricHeatmap
              gridNorm={heatmap3D?.gridNorm ?? null}
              layerColor={heatmap3D?.layerColor ?? null}
              mapInfo={mapInfo}
              terrain={terrainData}
              opacity={state.heatmapOpts.opacity}
              visible={volumetricPillars && !coverageMode && state.heatmap !== 'off'}
              interactive={state.activeTool === 'pan'}
              verticalExag={verticalExag}
              onHoverPillar={setHoveredPillar}
              onClickPillar={(info) => {
                setSelectedPillar(info);
                setCameraMode('orbit');
                setFlyTarget((prev) => ({
                  u: info.u,
                  v: info.v,
                  close: true,
                  seq: (prev?.seq ?? 0) + 1,
                }));
              }}
            />

            <StormDome
              mapInfo={mapInfo}
              visible={stormDome || state.heatmap === 'storm' || stormSimCenter !== null}
              centerUv={stormSimCenter ?? [0.5, 0.5]}
              radius={stormSimStats ? stormSimStats.worldRadius3D : 45}
            />

            {swarmActive && state.mode === 'explore' && (
              <SwarmFlow3D
                matches={swarmMatches}
                mapInfo={mapInfo}
                terrain={terrainData}
                swarmT={swarmT}
                showHumans={state.actors.humans}
                showBots={state.actors.bots}
                verticalExag={verticalExag}
              />
            )}

            {state.mode === 'match' && (
              <Trajectories3D
                match={activeMatch}
                mapInfo={mapInfo}
                terrain={terrainData}
                playbackT={state.playback.t}
                showHumans={state.actors.humans}
                showBots={state.actors.bots}
                showGhost={state.showGhost}
                selectedPlayerUid={state.selectedPlayerUid}
                hideSelectedAvatar={cameraMode === 'pov'}
                verticalExag={verticalExag}
                onSelectPlayer={(uid) => {
                  dispatch({ type: 'SELECT_PLAYER', uid });
                  setCameraMode('pov');
                }}
              />
            )}

            <EventBeacons3D
              events={events3D}
              mapInfo={mapInfo}
              terrain={terrainData}
              terrainMesh={terrainMesh}
              verticalExag={verticalExag}
              showKillArcs={showKillArcs && state.mode === 'match'}
              showEventLabels={state.mode === 'match'}
              interactive={state.activeTool === 'pan'}
              onHoverEvent={setHoveredEvent}
              onClickEvent={(ev) => {
                setSelectedEvent(ev);
                setSelectedPillar(null);
                setCameraMode('orbit');
                setFlyTarget((prev) => ({
                  u: ev.u,
                  v: ev.v,
                  close: true,
                  seq: (prev?.seq ?? 0) + 1,
                }));
              }}
            />

            <WorldLabels3D
              mapInfo={mapInfo}
              terrain={terrainData}
              showGrid={state.showGrid}
              exfils={showExfils ? auditReport.exfils : []}
              verticalExag={verticalExag}
            />

            <SpatialTools3D
              mapInfo={mapInfo}
              terrain={terrainData}
              terrainMesh={terrainMesh}
              zoneRect={state.zoneRect}
              rulerPoints={rulerPoints}
              verticalExag={verticalExag}
            />

            <SightlineIsovist3D
              fanGeometry={sightlineData?.fanGeometry ?? null}
              perimeterPts={sightlineData?.perimeterPts ?? []}
              blockedPts={sightlineData?.blockedPts ?? []}
              origin={sightlineOrigin}
            />

            <CameraRig
              mode={cameraMode}
              mapInfo={mapInfo}
              terrain={terrainData}
              match={activeMatch}
              selectedPlayerUid={state.selectedPlayerUid}
              playbackT={state.playback.t}
              verticalExag={verticalExag}
              resetSignal={resetCamSignal}
              topDownSignal={topDownSignal}
              zoomSignal={zoomSignal}
              flyTarget={flyTarget}
              onBearingChange={setBearingDeg}
            />
          </WorldCanvas>
        )}
      </div>

      {/* Persistent Diegetic Visor HUD (shared across 2D & 3D — zero navbar jump!) */}
      <div className="visor-root">
        {indexData && (
          <TacticalTopBar
            maps={indexData.maps}
            activeMap={state.map}
            dimension={dimension}
            mode={state.mode}
            cameraMode={cameraMode}
            activeTool={state.activeTool}
            bearingDeg={bearingDeg}
            matchesOpen={matchesOpen}
            layersOpen={inspectorOpen}
            devHudOpen={devHudOpen}
            onSelectMap={(map) => {
              dispatch({ type: 'SET_MAP', map });
              setRulerPoints([]);
              setZoneCornerA(null);
            }}
            onSetDimension={handleSetDimension}
            onSetMode={(m) => {
              dispatch({ type: 'SET_MODE', mode: m });
              if (m === 'explore' && cameraMode === 'pov') setCameraMode('orbit');
            }}
            onSetCameraMode={setCameraMode}
            onSetTool={(tool) => {
              dispatch({ type: 'SET_TOOL', tool });
              setZoneCornerA(null);
              setHoveredPillar(null);
              setHoveredEvent(null);
              setSelectedPillar(null);
              setSelectedEvent(null);
              if (tool !== 'ruler') setRulerPoints([]);
              if (tool !== 'sightline') setSightlineOrigin(null);
              if (tool !== 'storm') setStormSimCenter(null);

              if (tool === 'storm') {
                setStormSimCenter(state.map === 'Lockdown' ? [0.72, 0.74] : [0.5, 0.5]);
                setStormDome(true);
              } else if (tool === 'sightline' && mapInfo) {
                const wy = sampleTerrainHeight(terrainData, 0.5, 0.5, verticalExag);
                const rawY = (mapInfo.yMin ?? 0) + (wy / (100 * verticalExag)) * mapInfo.scale;
                setSightlineOrigin({
                  u: 0.5,
                  v: 0.5,
                  worldX: 0,
                  worldY: wy,
                  worldZ: 0,
                  rawY,
                });
              }
            }}
            onTopDownSnap={() => setTopDownSignal((s) => s + 1)}
            onResetCamera={() => {
              setCameraMode('orbit');
              setResetCamSignal((s) => s + 1);
            }}
            onZoomIn={() => setZoomSignal((z) => ({ dir: 1, seq: (z?.seq ?? 0) + 1 }))}
            onZoomOut={() => setZoomSignal((z) => ({ dir: -1, seq: (z?.seq ?? 0) + 1 }))}
            onToggleMatches={() => setMatchesOpen((o) => !o)}
            onToggleLayers={() => setInspectorOpen((o) => !o)}
            onToggleDevHud={() => setDevHudOpen((o) => !o)}
            onOpenAudit={() => setAuditOpen((o) => !o)}
            auditOpen={auditOpen}
            onSnapshot={handleSnapshot}
            onShareLink={handleShareLink}
            onOpenCmdK={() => setCmdkOpen(true)}
            copiedLink={copiedLink}
          />
        )}

        <DevTelemetryHUD
          open={devHudOpen}
          activeMap={state.map}
          mode={state.mode}
          cameraMode={cameraMode}
          hoverInfo={hoverInfo}
          match={activeMatch}
          verticalExag={verticalExag}
          eventCount={events3D.length}
        />

        {indexData && (
          <MatchesDrawer
            open={matchesOpen}
            days={indexData.days}
            selectedDates={state.dates}
            matches={displayedMatches}
            activeMatchId={state.matchId}
            searchQuery={state.searchQuery}
            quickFilter={state.quickFilter}
            onClose={() => setMatchesOpen(false)}
            onToggleDate={(iso) => dispatch({ type: 'TOGGLE_DATE', date: iso })}
            onClearDates={() => dispatch({ type: 'CLEAR_DATES' })}
            onSearch={(q) => dispatch({ type: 'SET_SEARCH', query: q })}
            onQuickFilter={(filter) => dispatch({ type: 'SET_QUICK_FILTER', filter })}
            onSelectMatch={(matchId) => {
              dispatch({ type: 'SELECT_MATCH', matchId });
              setMatchesOpen(false);
            }}
          />
        )}

        <InspectorDrawer
          open={inspectorOpen}
          heatmap={state.heatmap}
          coverageMode={coverageMode}
          volumetricPillars={volumetricPillars}
          stormDome={stormDome}
          showContours={showContours}
          showGrid={state.showGrid}
          showKillArcs={showKillArcs}
          verticalExag={verticalExag}
          lightingMode={lightingMode}
          splitMode={splitMode}
          zoneRect={state.zoneRect}
          zoneStats={zoneStats}
          rulerStats={rulerStats}
          match={activeMatch}
          onClose={() => setInspectorOpen(false)}
          onSetHeatmap={(layer) => {
            setCoverageMode(false);
            dispatch({ type: 'SET_HEATMAP', layer });
          }}
          onToggleCoverage={() => setCoverageMode((c) => !c)}
          onToggleVolumetric={() => setVolumetricPillars((v) => !v)}
          onToggleStormDome={() => setStormDome((s) => !s)}
          onToggleContours={() => setShowContours((c) => !c)}
          onToggleGrid={() => dispatch({ type: 'TOGGLE_GRID' })}
          onToggleKillArcs={() => setShowKillArcs((k) => !k)}
          onSetVerticalExag={setVerticalExag}
          onSetLightingMode={setLightingMode}
          onSetSplitMode={setSplitMode}
          onClearZone={() => dispatch({ type: 'SET_ZONE_RECT', zone: null })}
          onInspectMatch={(matchId) => dispatch({ type: 'SELECT_MATCH', matchId })}
          onClearRuler={() => setRulerPoints([])}
          onFlyToEvent={(u, v, t) => {
            setCameraMode('orbit');
            setFlyTarget((prev) => ({ u, v, close: true, seq: (prev?.seq ?? 0) + 1 }));
            dispatch({ type: 'SET_PLAYBACK', playback: { t } });
          }}
        />

        <RaidTimelineHUD
          mode={state.mode}
          activePreset={state.activePreset}
          coverageMode={coverageMode}
          swarmActive={swarmActive}
          swarmT={swarmT}
          swarmMatchCount={swarmMatches.length}
          match={activeMatch}
          playback={state.playback}
          kpis={kpis}
          onApplyPreset={(preset) => {
            if (!indexData) return;
            setCoverageMode(false);
            dispatch({ type: 'APPLY_PRESET', preset, index: indexData });
          }}
          onToggleCoverage={() => setCoverageMode((c) => !c)}
          onToggleSwarm={() => setSwarmActive((s) => !s)}
          onTogglePlay={() =>
            dispatch({ type: 'SET_PLAYBACK', playback: { playing: !state.playback.playing } })
          }
          onSeek={(t) => dispatch({ type: 'SET_PLAYBACK', playback: { t } })}
          onSetSpeed={(speed) => dispatch({ type: 'SET_PLAYBACK', playback: { speed } })}
          onToggleLoop={() =>
            dispatch({ type: 'SET_PLAYBACK', playback: { loop: !state.playback.loop } })
          }
        />

        {dimension === '3d' && cameraMode === 'pov' && state.mode === 'match' && (
          <div className="visor-fpp-reticle" aria-hidden="true" />
        )}

        {dimension === '3d' && splitMode !== 'off' && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '6px 14px',
              borderRadius: 4,
              borderColor: 'rgba(209, 255, 0, 0.5)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              zIndex: 33,
              whiteSpace: 'nowrap',
            }}
          >
            <strong style={{ color: '#2dd4bf' }}>
              {splitMode === 'phase' ? 'EARLY 0-3M' : 'HUMANS'}
            </strong>
            <input
              type="range"
              aria-label="3D Split Lens Position"
              min={0.05}
              max={0.95}
              step={0.01}
              value={splitU}
              onChange={(e) => setSplitU(Number(e.target.value))}
              style={{ width: 130, accentColor: '#d1ff00' }}
            />
            <strong style={{ color: '#f59e0b' }}>
              {splitMode === 'phase' ? 'LATE 3M+' : 'BOTS'}
            </strong>
            <button type="button" className="visor-btn" onClick={() => setSplitMode('off')}>
              ✕
            </button>
          </div>
        )}

        {dimension === '3d' && state.activeTool !== 'pan' && !stormSimStats && !sightlineData && !rulerStats && splitMode === 'off' && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '7px 14px',
              borderRadius: 4,
              borderColor: 'rgba(209, 255, 0, 0.55)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: '#d1ff00',
              zIndex: 31,
              whiteSpace: 'nowrap',
            }}
          >
            {state.activeTool === 'zone' &&
              (zoneCornerA
                ? 'ZONE TOOL: CLICK 2ND CORNER ON TERRAIN'
                : 'ZONE TOOL: CLICK 1ST CORNER ON TERRAIN')}
            {state.activeTool === 'ruler' &&
              (rulerPoints.length === 1
                ? 'LASER LOS: CLICK POINT B ON TERRAIN'
                : 'LASER LOS: CLICK POINT A ON TERRAIN')}
            {state.activeTool === 'sightline' && 'SIGHTLINE LAB: CLICK ANY SPOT ON TERRAIN'}
            {state.activeTool === 'storm' && 'STORM SIM: CLICK ANYWHERE TO MOVE SAFE ZONE'}
          </div>
        )}

        {dimension === '3d' && stormSimStats && stormSimCenter && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 4,
              borderColor: 'rgba(192, 132, 252, 0.55)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              zIndex: 32,
              whiteSpace: 'nowrap',
            }}
          >
            <strong style={{ color: '#c084fc' }}>STORM SANDBOX</strong>
            <span>
              SAVES{' '}
              <strong style={{ color: '#34d399' }}>
                {stormSimStats.savedCount}/{stormSimStats.totalStorm}
              </strong>{' '}
              STORM DEATHS ({stormSimStats.pctSaved.toFixed(1)}%)
            </span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>R {stormSimRadiusU}u</span>
              <input
                type="range"
                min={100}
                max={450}
                step={10}
                value={stormSimRadiusU}
                onChange={(e) => setStormSimRadiusU(Number(e.target.value))}
                style={{ width: 80, accentColor: '#c084fc' }}
              />
            </label>
            <button type="button" className="visor-btn" onClick={() => setStormSimCenter(null)}>
              ✕
            </button>
          </div>
        )}

        {dimension === '3d' && sightlineData && !stormSimStats && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 4,
              borderColor: 'rgba(45, 212, 191, 0.55)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              zIndex: 31,
              whiteSpace: 'nowrap',
            }}
          >
            <strong style={{ color: '#2dd4bf' }}>360° BVH SIGHTLINE</strong>
            <span>
              EXPOSURE <strong style={{ color: '#d1ff00' }}>{sightlineData.stats.exposurePct.toFixed(0)}%</strong>
            </span>
            <span>
              AVG SHOT <strong>{sightlineData.stats.avgRangeU.toFixed(0)}u</strong> · MAX{' '}
              <strong>{sightlineData.stats.maxRangeU.toFixed(0)}u</strong>
            </span>
            <span>
              IN LOS: <strong style={{ color: '#ff3b5c' }}>{sightlineData.stats.killsInLOS}K</strong>{' '}
              <strong style={{ color: '#ff7a2f' }}>{sightlineData.stats.deathsInLOS}D</strong>
            </span>
            <button type="button" className="visor-btn" onClick={() => setSightlineOrigin(null)}>
              ✕
            </button>
          </div>
        )}

        {dimension === '3d' && rulerStats && !stormSimStats && !sightlineData && splitMode === 'off' && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 4,
              borderColor: rulerStats.clearLOS
                ? 'rgba(45, 212, 191, 0.5)'
                : 'rgba(255, 59, 92, 0.5)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              zIndex: 31,
              whiteSpace: 'nowrap',
            }}
          >
            <div>
              <div style={{ color: rulerStats.clearLOS ? '#2dd4bf' : '#ff3b5c', fontWeight: 700 }}>
                {rulerStats.clearLOS ? 'LOS CLEAR' : 'LOS BLOCKED'}
              </div>
              <div>
                {rulerStats.horizDist.toFixed(1)}u · ΔY {rulerStats.deltaY >= 0 ? '+' : ''}
                {rulerStats.deltaY.toFixed(1)}u
              </div>
            </div>
            <ElevationProfileSVG
              profile={rulerStats.profile}
              clearLOS={rulerStats.clearLOS}
              width={190}
              height={42}
            />
            <button type="button" className="visor-btn" onClick={() => setRulerPoints([])}>
              ✕
            </button>
          </div>
        )}

        {state.mode === 'match' && chronicleBeats.length > 0 && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              bottom: 72,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '5px 10px',
              borderRadius: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              zIndex: 23,
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ color: '#64748b', letterSpacing: '0.08em' }}>CHRONICLE</span>
            {chronicleBeats.map((beat) => (
              <button
                key={beat.id}
                type="button"
                className="visor-btn"
                style={{
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: beat.color,
                  fontSize: 10,
                  padding: '3px 7px',
                }}
                onClick={() => {
                  dispatch({ type: 'SET_PLAYBACK', playback: { t: beat.t } });
                  setFlyTarget((prev) => ({
                    u: beat.u,
                    v: beat.v,
                    close: true,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }}
              >
                {beat.tag} · {beat.label}
              </button>
            ))}
          </div>
        )}

        {dimension === '3d' && (selectedEvent ?? hoveredEvent) && !pillarBreakdown && (() => {
          const ev = (selectedEvent ?? hoveredEvent)!;
          const label =
            ev.code === 'K' ? 'KILL' :
              ev.code === 'BK' ? 'BOT KILL' :
                ev.code === 'D' ? 'DEATH' :
                  ev.code === 'BD' ? 'BOT DEATH' :
                    ev.code === 'S' ? 'STORM DEATH' : 'LOOT';
          const mins = Math.floor(ev.t / 60);
          const secs = String(ev.t % 60).padStart(2, '0');
          return (
            <div
              className="visor-glass visor-interactive"
              style={{
                position: 'fixed',
                top: 66,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 14px',
                borderRadius: 4,
                borderColor: selectedEvent
                  ? 'rgba(209, 255, 0, 0.55)'
                  : 'rgba(45, 212, 191, 0.4)',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                zIndex: 30,
                whiteSpace: 'nowrap',
              }}
            >
              <strong style={{ color: '#d1ff00' }}>{label}</strong>
              <span>{ev.isBot ? 'BOT' : 'HUMAN'}</span>
              <span>
                T {mins}:{secs} · UV {ev.u.toFixed(2)},{ev.v.toFixed(2)}
              </span>
              <span style={{ color: '#94a3b8' }}>MATCH {ev.matchId.slice(0, 8)}</span>
              {selectedEvent ? (
                <>
                  <button
                    type="button"
                    className="visor-btn active"
                    onClick={() => {
                      dispatch({ type: 'SELECT_MATCH', matchId: ev.matchId, t: ev.t });
                      setSelectedEvent(null);
                    }}
                  >
                    INSPECT MATCH
                  </button>
                  <button
                    type="button"
                    className="visor-btn"
                    onClick={() => setSelectedEvent(null)}
                  >
                    ✕
                  </button>
                </>
              ) : (
                <span style={{ color: '#2dd4bf' }}>CLICK TO ZOOM</span>
              )}
            </div>
          );
        })()}

        {dimension === '3d' && pillarBreakdown && (
          <div
            className="visor-glass visor-interactive"
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 4,
              borderColor: selectedPillar
                ? 'rgba(209, 255, 0, 0.55)'
                : 'rgba(45, 212, 191, 0.4)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              zIndex: 30,
              whiteSpace: 'nowrap',
            }}
          >
            <strong style={{ color: '#d1ff00' }}>
              {state.heatmap.toUpperCase()} {(pillarBreakdown.intensity * 100).toFixed(0)}%
            </strong>
            <span>
              UV {pillarBreakdown.u.toFixed(2)},{pillarBreakdown.v.toFixed(2)} · ELEV{' '}
              <strong style={{ color: '#2dd4bf' }}>{pillarBreakdown.rawY.toFixed(1)}u</strong>
            </span>
            <span>
              <strong style={{ color: '#ff3b5c' }}>{pillarBreakdown.kills}K</strong>{' '}
              <strong style={{ color: '#ff7a2f' }}>{pillarBreakdown.deaths}D</strong>{' '}
              <strong style={{ color: '#34d399' }}>{pillarBreakdown.loot}L</strong> ·{' '}
              {pillarBreakdown.matches}M
            </span>
            {selectedPillar && pillarBreakdown.topMatchId && (
              <button
                type="button"
                className="visor-btn active"
                onClick={() => {
                  dispatch({ type: 'SELECT_MATCH', matchId: pillarBreakdown.topMatchId! });
                  setSelectedPillar(null);
                }}
              >
                INSPECT MATCH
              </button>
            )}
            {selectedPillar ? (
              <button
                type="button"
                className="visor-btn"
                onClick={() => setSelectedPillar(null)}
              >
                ✕
              </button>
            ) : (
              <span style={{ color: '#2dd4bf' }}>CLICK TO ZOOM</span>
            )}
          </div>
        )}

        {dimension === '3d' && hoverInfo && !matchesOpen && (
          <div className="visor-coord-chip visor-glass">
            UV {hoverInfo.u.toFixed(3)}, {hoverInfo.v.toFixed(3)} · ELEV{' '}
            <strong style={{ color: '#2dd4bf' }}>{hoverInfo.rawY.toFixed(1)}u</strong>
            {state.activeTool === 'zone' && zoneCornerA && ' · CLICK 2ND CORNER'}
            {state.activeTool === 'ruler' &&
              rulerPoints.length === 1 &&
              ' · CLICK 2ND POINT FOR LOS'}
          </div>
        )}

        <ArenaHighlightsHUD
          activeMap={state.map}
          mapInfo={mapInfo}
          visible={dossierOpen && !matchesOpen && state.mode === 'explore'}
          onDismiss={() => setDossierOpen(false)}
          onFlyToFinding={(u, v, preset) => {
            if (indexData) {
              setCoverageMode(false);
              dispatch({ type: 'APPLY_PRESET', preset, index: indexData });
            }
            setDimension('3d');
            setCameraMode('orbit');
            setFlyTarget((prev) => ({ u, v, close: true, seq: (prev?.seq ?? 0) + 1 }));
          }}
        />

        {indexData && (
          <AuditModal
            open={auditOpen}
            activeMap={state.map}
            report={auditReport}
            showExfils={showExfils}
            onClose={() => setAuditOpen(false)}
            onFlyToSector={(u, v) => {
              setDimension('3d');
              setCameraMode('orbit');
              setFlyTarget((prev) => ({ u, v, close: true, seq: (prev?.seq ?? 0) + 1 }));
            }}
            onToggleExfils={() => setShowExfils((e) => !e)}
            onDropFile={handleDropTelemetryFile}
          />
        )}

        {indexData && (
          <CommandPalette
            open={cmdkOpen}
            maps={Object.keys(indexData.maps)}
            matches={indexData.matches}
            onClose={() => setCmdkOpen(false)}
            onSelectMap={(map) => {
              dispatch({ type: 'SET_MAP', map });
              setRulerPoints([]);
              setZoneCornerA(null);
            }}
            onApplyPreset={(preset) => {
              setCoverageMode(false);
              dispatch({ type: 'APPLY_PRESET', preset, index: indexData });
            }}
            onToggleCoverage={() => setCoverageMode((c) => !c)}
            onSetDimension={handleSetDimension}
            onFlyFinding={(map, u, v, preset) => {
              dispatch({ type: 'SET_MAP', map });
              setCoverageMode(false);
              dispatch({ type: 'APPLY_PRESET', preset, index: indexData });
              setDimension('3d');
              setCameraMode('orbit');
              setFlyTarget((prev) => ({ u, v, close: true, seq: (prev?.seq ?? 0) + 1 }));
            }}
            onSelectMatch={(matchId, map) => {
              dispatch({ type: 'SELECT_MATCH', matchId, map });
            }}
          />
        )}

        {errorMsg && (
          <div
            style={{
              position: 'fixed',
              top: 66,
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#7f1d1d',
              color: '#fecaca',
              padding: '6px 12px',
              borderRadius: 4,
              fontSize: 12,
              pointerEvents: 'auto',
            }}
          >
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <StateProvider>
      <UnifiedShell />
    </StateProvider>
  );
}
