import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import './hud/visor.css';
import { CanvasView } from './components/CanvasView';
import { DevTelemetryHUD } from './hud/DevTelemetryHUD';
import { RaidTimelineHUD } from './hud/RaidTimelineHUD';
import { TacticalTopBar } from './hud/TacticalTopBar';
import { InspectorDrawer, MatchesDrawer } from './hud/VisorDrawer';
import {
  loadAggregate,
  loadHeatmap,
  loadIndex,
  loadMatch,
  loadTerrain,
} from './lib/dataLoader';
import { CameraRig } from './scene/CameraRig';
import { Event3DItem, EventBeacons3D } from './scene/EventBeacons3D';
import { buildHeatmap3D } from './scene/heatmapTexture3D';
import { computeRuler3DStats, Ruler3DPoint, SpatialTools3D } from './scene/SpatialTools3D';
import { StormDome } from './scene/StormDome';
import { TerrainHoverInfo, TerrainMesh } from './scene/TerrainMesh';
import { Trajectories3D } from './scene/Trajectories3D';
import { PillarHoverInfo, VolumetricHeatmap } from './scene/VolumetricHeatmap';
import { WorldCanvas } from './scene/WorldCanvas';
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

  const [matchesOpen, setMatchesOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [devHudOpen, setDevHudOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [coverageMode, setCoverageMode] = useState(false);
  const [volumetricPillars, setVolumetricPillars] = useState(true);
  const [stormDome, setStormDome] = useState(false);
  const [showContours, setShowContours] = useState(true);
  const [showKillArcs, setShowKillArcs] = useState(true);
  const [verticalExag, setVerticalExag] = useState(1.6);

  const [hoverInfo, setHoverInfo] = useState<TerrainHoverInfo | null>(null);
  const [zoneCornerA, setZoneCornerA] = useState<[number, number] | null>(null);
  const [rulerPoints, setRulerPoints] = useState<Ruler3DPoint[]>([]);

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

  // GPU KDE heatmap texture + volumetric density grid
  const heatmap3D = useMemo(() => {
    return buildHeatmap3D(
      heatmaps,
      state.heatmap,
      state.heatmapOpts.actorSplit,
      state.heatmapOpts.radius,
      state.exploreTimeRange,
      coverageMode
    );
  }, [
    heatmaps,
    state.heatmap,
    state.heatmapOpts.actorSplit,
    state.heatmapOpts.radius,
    state.exploreTimeRange,
    coverageMode,
  ]);

  useEffect(() => {
    return () => {
      heatmap3D?.texture.dispose();
    };
  }, [heatmap3D]);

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
    return computeRuler3DStats(rulerPoints[0], rulerPoints[1], mapInfo, terrainMesh);
  }, [rulerPoints, indexData, state.map, terrainMesh]);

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
      if (state.activeTool === 'ruler') {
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
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }, []);

  // Designer & Developer keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
        dispatch({ type: 'SET_ZONE_RECT', zone: null });
        setRulerPoints([]);
        setZoneCornerA(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSetDimension, state.mode, state.playback.playing, dispatch]);

  const mapInfo = indexData && state.map ? indexData.maps[state.map] : null;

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
          <WorldCanvas>
            <TerrainMesh
              mapInfo={mapInfo}
              terrain={terrainData}
              heatmapTexture={heatmap3D?.texture ?? null}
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
              visible={stormDome || state.heatmap === 'storm'}
            />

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
            onSnapshot={handleSnapshot}
            onShareLink={handleShareLink}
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
          match={activeMatch}
          playback={state.playback}
          kpis={kpis}
          onApplyPreset={(preset) => {
            if (!indexData) return;
            setCoverageMode(false);
            dispatch({ type: 'APPLY_PRESET', preset, index: indexData });
          }}
          onToggleCoverage={() => setCoverageMode((c) => !c)}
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
