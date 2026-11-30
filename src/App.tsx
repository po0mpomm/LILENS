import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import './hud/visor.css';
import { CanvasView } from './components/CanvasView';
import { useTelemetryStore } from './hooks/useTelemetryStore';
import { ArenaHighlightsHUD } from './hud/ArenaHighlightsHUD';
import { AuditModal } from './hud/AuditModal';
import { CommandPalette } from './hud/CommandPalette';
import { DevTelemetryHUD } from './hud/DevTelemetryHUD';
import { RaidTimelineHUD } from './hud/RaidTimelineHUD';
import { TacticalTopBar } from './hud/TacticalTopBar';
import { VisorBanners } from './hud/VisorBanners';
import { InspectorDrawer, MatchesDrawer } from './hud/VisorDrawer';
import { PILLAR_BREAKDOWN_RADIUS_UV } from './config';
import { registerCustomMatch } from './lib/dataLoader';
import { parseDroppedTelemetryFile } from './lib/parquetDrop';
import { buildRaidChronicle } from './lib/raidChronicle';
import { sampleTerrainHeight } from './scene/coord3D';
import { Event3DItem } from './scene/EventBeacons3D';
import { SceneWorld3D } from './scene/SceneWorld3D';
import { computeSightlineIsovist } from './scene/SightlineIsovist3D';
import { computeRuler3DStats, Ruler3DPoint } from './scene/SpatialTools3D';
import { TerrainHoverInfo } from './scene/TerrainMesh';
import { PillarHoverInfo } from './scene/VolumetricHeatmap';
import { LightingPreset } from './scene/WorldCanvas';
import { sanitizeToolForDimension, StateProvider, useAppState } from './state';
import { CameraMode3D, CanvasTool, SplitMode3D } from './types';

function UnifiedShell() {
  const { state, dispatch } = useAppState();
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [dimension, setDimension] = useState<'2d' | '3d'>('3d');
  const [terrainMesh, setTerrainMesh] = useState<THREE.Mesh | null>(null);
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
  const [splitMode, setSplitMode] = useState<SplitMode3D>('off');
  const [splitU, setSplitU] = useState(0.5);

  const [hoverInfo, setHoverInfo] = useState<TerrainHoverInfo | null>(null);
  const [zoneCornerA, setZoneCornerA] = useState<[number, number] | null>(null);
  const [rulerPoints, setRulerPoints] = useState<Ruler3DPoint[]>([]);
  const [sightlineOrigin, setSightlineOrigin] = useState<TerrainHoverInfo | null>(null);
  const [stormSimCenter, setStormSimCenter] = useState<[number, number] | null>(null);
  const [stormSimRadiusU, setStormSimRadiusU] = useState(260);
  const [swarmActive, setSwarmActive] = useState(false);

  const {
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
  } = useTelemetryStore(state, dispatch, {
    coverageMode,
    splitMode,
    swarmActive,
    showExfils,
    auditOpen,
  });

  const mapInfo = indexData && state.map ? indexData.maps[state.map] : null;

  const rulerStats = useMemo(() => {
    if (rulerPoints.length !== 2 || !mapInfo) return null;
    return computeRuler3DStats(
      rulerPoints[0],
      rulerPoints[1],
      mapInfo,
      terrainMesh,
      terrainData,
      verticalExag
    );
  }, [rulerPoints, mapInfo, terrainMesh, terrainData, verticalExag]);

  const activePillar = selectedPillar ?? hoveredPillar;
  const pillarBreakdown = useMemo(() => {
    if (!activePillar) return null;
    const r = PILLAR_BREAKDOWN_RADIUS_UV;
    let kills = 0;
    let deaths = 0;
    let storm = 0;
    let loot = 0;
    const matchCounts = new Map<string, number>();

    for (const idx of exploreRTree.range(
      activePillar.u - r,
      activePillar.v - r,
      activePillar.u + r,
      activePillar.v + r
    )) {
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
    return {
      ...activePillar,
      kills,
      deaths,
      storm,
      loot,
      matches: matchCounts.size,
      topMatchId,
    };
  }, [activePillar, exploreEvents, exploreRTree]);

  const sightlineData = useMemo(() => {
    if (!sightlineOrigin || !mapInfo) return null;
    return computeSightlineIsovist(
      sightlineOrigin,
      terrainMesh,
      terrainData,
      mapInfo,
      exploreEvents,
      verticalExag,
      exploreRTree
    );
  }, [sightlineOrigin, mapInfo, terrainMesh, terrainData, exploreEvents, verticalExag, exploreRTree]);

  useEffect(() => () => sightlineData?.fanGeometry.dispose(), [sightlineData]);

  const stormSimStats = useMemo(() => {
    if (!stormSimCenter || !mapInfo) return null;
    const rUv = stormSimRadiusU / Math.max(1, mapInfo.scale);
    let savedCount = 0;
    for (const ev of stormEvents) {
      if (Math.hypot(ev.u - stormSimCenter[0], ev.v - stormSimCenter[1]) <= rUv) savedCount++;
    }
    const pctSaved = stormEvents.length > 0 ? (savedCount / stormEvents.length) * 100 : 0;
    return { totalStorm: stormEvents.length, savedCount, pctSaved, worldRadius3D: rUv * 100 };
  }, [stormSimCenter, stormSimRadiusU, mapInfo, stormEvents]);

  const chronicleBeats = useMemo(() => {
    if (state.mode !== 'match' || !activeMatch || !mapInfo) return [];
    return buildRaidChronicle(activeMatch, mapInfo);
  }, [state.mode, activeMatch, mapInfo]);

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

  const handleSetDimension = useCallback(
    (dim: '2d' | '3d') => {
      if (dim === '2d') {
        dispatch({ type: 'SET_PROJECTION', projection: '2d' });
        const nextTool = sanitizeToolForDimension(state.activeTool, '2d');
        if (nextTool !== state.activeTool) {
          dispatch({ type: 'SET_TOOL', tool: nextTool });
        }
        setCameraMode((prev) => (prev === 'pov' ? 'orbit' : prev));
        setSightlineOrigin(null);
        setStormSimCenter(null);
        if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
      }
      setDimension(dim);
    },
    [dispatch, state.activeTool]
  );

  const handleSetTool = useCallback(
    (requested: CanvasTool) => {
      const tool: CanvasTool =
        requested !== 'pan' && state.activeTool === requested ? 'pan' : requested;
      dispatch({ type: 'SET_TOOL', tool });
      setZoneCornerA(null);
      setHoveredPillar(null);
      setHoveredEvent(null);
      setSelectedPillar(null);
      setSelectedEvent(null);
      if (tool !== 'ruler') setRulerPoints([]);
      if (tool !== 'sightline') setSightlineOrigin(null);
      if (tool !== 'storm') {
        setStormSimCenter(null);
        setStormDome(false);
      }

      if (tool === 'storm') {
        setStormSimCenter(state.map === 'Lockdown' ? [0.72, 0.74] : [0.5, 0.5]);
        setStormDome(true);
      } else if (tool === 'sightline' && mapInfo) {
        const wy = sampleTerrainHeight(terrainData, 0.5, 0.5, verticalExag);
        const rawY = (mapInfo.yMin ?? 0) + (wy / (100 * verticalExag)) * mapInfo.scale;
        setSightlineOrigin({ u: 0.5, v: 0.5, worldX: 0, worldY: wy, worldZ: 0, rawY });
      }
    },
    [dispatch, state.activeTool, state.map, mapInfo, terrainData, verticalExag]
  );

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

  const handleSnapshot = useCallback(() => {
    const canvas =
      dimension === '3d'
        ? (document.querySelector('.stage-layer.active canvas') as HTMLCanvasElement | null)
        : fgCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `lila-black-${state.map || 'arena'}-${dimension}.png`;
    a.click();
  }, [dimension, state.map]);

  const handleShareLink = useCallback(() => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }, []);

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

  const flyToUv = useCallback((u: number, v: number) => {
    setFlyTarget((prev) => ({ u, v, close: true, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  return (
    <div className="stage-viewport">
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
          splitMode={splitMode}
          splitU={splitU}
          inspectorOpen={inspectorOpen}
        />
      </div>

      <div className={`stage-layer ${dimension === '3d' ? 'active' : 'inactive'}`}>
        {mapInfo && (
          <SceneWorld3D
            active={dimension === '3d'}
            state={state}
            mapInfo={mapInfo}
            terrainData={terrainData}
            terrainMesh={terrainMesh}
            activeMatch={activeMatch}
            swarmMatches={swarmMatches}
            swarmActive={swarmActive}
            swarmT={swarmT}
            events3D={events3D}
            heatmap3D={heatmap3D}
            heatmap3DB={heatmap3DB}
            lightingMode={lightingMode}
            splitMode={splitMode}
            splitU={splitU}
            coverageMode={coverageMode}
            volumetricPillars={volumetricPillars}
            stormDome={stormDome}
            showContours={showContours}
            showKillArcs={showKillArcs}
            showExfils={showExfils}
            verticalExag={verticalExag}
            cameraMode={cameraMode}
            resetCamSignal={resetCamSignal}
            topDownSignal={topDownSignal}
            zoomSignal={zoomSignal}
            flyTarget={flyTarget}
            rulerPoints={rulerPoints}
            sightlineOrigin={sightlineOrigin}
            sightlineData={sightlineData}
            stormSimCenter={stormSimCenter}
            stormSimWorldRadius={stormSimStats ? stormSimStats.worldRadius3D : 45}
            auditReport={auditReport}
            onHoverTerrain={setHoverInfo}
            onTerrainClick={handleTerrainClick}
            onMeshReady={setTerrainMesh}
            onHoverPillar={setHoveredPillar}
            onClickPillar={(info) => {
              setSelectedPillar(info);
              setCameraMode('orbit');
              flyToUv(info.u, info.v);
            }}
            onSelectPlayer={(uid) => {
              dispatch({ type: 'SELECT_PLAYER', uid });
              setCameraMode('pov');
            }}
            onHoverEvent={setHoveredEvent}
            onClickEvent={(ev) => {
              setSelectedEvent(ev);
              setSelectedPillar(null);
              setCameraMode('orbit');
              flyToUv(ev.u, ev.v);
            }}
            onBearingChange={setBearingDeg}
            onFallback2D={() => handleSetDimension('2d')}
          />
        )}
      </div>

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
            auditOpen={auditOpen}
            copiedLink={copiedLink}
            onSelectMap={(map) => {
              dispatch({ type: 'SET_MAP', map });
              setRulerPoints([]);
              setZoneCornerA(null);
            }}
            onSetDimension={handleSetDimension}
            onSetMode={(m) => {
              dispatch({ type: 'SET_MODE', mode: m });
              if (m === 'explore' && cameraMode === 'pov') setCameraMode('orbit');
              if (m === 'match' && !state.matchId) setMatchesOpen(true);
            }}
            onSetCameraMode={setCameraMode}
            onSetTool={handleSetTool}
            onTopDownSnap={() => setTopDownSignal((s) => s + 1)}
            onResetCamera={() => {
              setCameraMode('orbit');
              setResetCamSignal((s) => s + 1);
            }}
            onToggleMatches={() => setMatchesOpen((o) => !o)}
            onToggleLayers={() => setInspectorOpen((o) => !o)}
            onToggleDevHud={() => setDevHudOpen((o) => !o)}
            onOpenAudit={() => setAuditOpen((o) => !o)}
            onSnapshot={handleSnapshot}
            onShareLink={handleShareLink}
            onOpenCmdK={() => setCmdkOpen(true)}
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
          dimension={dimension}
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
          onSetSplitMode={(nextMode) => {
            if (nextMode === 'dates' && state.dates.length === 1) {
              dispatch({ type: 'CLEAR_DATES' });
            }
            setSplitMode(nextMode);
          }}
          onClearZone={() => dispatch({ type: 'SET_ZONE_RECT', zone: null })}
          onInspectMatch={(matchId) => dispatch({ type: 'SELECT_MATCH', matchId })}
          onClearRuler={() => setRulerPoints([])}
          onFlyToEvent={(u, v, t) => {
            setCameraMode('orbit');
            flyToUv(u, v);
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

        <VisorBanners
          dimension={dimension}
          mode={state.mode}
          cameraMode={cameraMode}
          activeTool={state.activeTool}
          heatmap={state.heatmap}
          splitMode={splitMode}
          splitU={splitU}
          splitDateLabels={
            heatmaps.length > 0
              ? [heatmaps[0].day.slice(5), heatmaps[heatmaps.length - 1].day.slice(5)]
              : undefined
          }
          zoneCornerA={zoneCornerA}
          rulerCount={rulerPoints.length}
          rulerStats={rulerStats}
          sightlineStats={sightlineData?.stats ?? null}
          stormSimStats={stormSimStats}
          stormSimRadiusU={stormSimRadiusU}
          activeEvent={selectedEvent ?? hoveredEvent}
          selectedEvent={selectedEvent}
          pillarBreakdown={pillarBreakdown}
          selectedPillar={selectedPillar}
          chronicleBeats={chronicleBeats}
          hoverInfo={hoverInfo}
          matchesOpen={matchesOpen}
          hasActiveMatch={activeMatch !== null}
          onOpenVault={() => setMatchesOpen(true)}
          inspectorOpen={inspectorOpen}
          onZoomIn={() => setZoomSignal((z) => ({ dir: 1, seq: (z?.seq ?? 0) + 1 }))}
          onZoomOut={() => setZoomSignal((z) => ({ dir: -1, seq: (z?.seq ?? 0) + 1 }))}
          onResetCamera={() => {
            setCameraMode('orbit');
            setResetCamSignal((s) => s + 1);
          }}
          onSetSplitU={setSplitU}
          onCloseSplit={() => setSplitMode('off')}
          onClearRuler={() => setRulerPoints([])}
          onClearSightline={() => {
            setSightlineOrigin(null);
            dispatch({ type: 'SET_TOOL', tool: 'pan' });
          }}
          onSetStormRadiusU={setStormSimRadiusU}
          onClearStormSim={() => {
            setStormSimCenter(null);
            setStormDome(false);
            dispatch({ type: 'SET_TOOL', tool: 'pan' });
          }}
          onInspectMatch={(matchId, t) => {
            dispatch({ type: 'SELECT_MATCH', matchId, t });
            setSelectedEvent(null);
            setSelectedPillar(null);
          }}
          onClearSelectedEvent={() => setSelectedEvent(null)}
          onClearSelectedPillar={() => setSelectedPillar(null)}
          onJumpChronicle={(beat) => {
            dispatch({ type: 'SET_PLAYBACK', playback: { t: beat.t } });
            flyToUv(beat.u, beat.v);
          }}
        />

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
            flyToUv(u, v);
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
              flyToUv(u, v);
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
              flyToUv(u, v);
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
