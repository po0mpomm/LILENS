import React from 'react';
import * as THREE from 'three';
import { MapHealthReport } from '../lib/mapHealthAudit';
import { AppState, CameraMode3D, MapInfo, MatchData, SplitMode3D, TerrainData } from '../types';
import { CameraRig } from './CameraRig';
import { Event3DItem, EventBeacons3D } from './EventBeacons3D';
import { Heatmap3DResult } from './heatmapTexture3D';
import { SightlineIsovist3D } from './SightlineIsovist3D';
import { Ruler3DPoint, SpatialTools3D } from './SpatialTools3D';
import { StormDome } from './StormDome';
import { SwarmFlow3D } from './SwarmFlow3D';
import { TerrainHoverInfo, TerrainMesh } from './TerrainMesh';
import { Trajectories3D } from './Trajectories3D';
import { PillarHoverInfo, VolumetricHeatmap } from './VolumetricHeatmap';
import { LightingPreset, WorldCanvas } from './WorldCanvas';
import { WorldLabels3D } from './WorldLabels3D';

interface SceneWorld3DProps {
  active?: boolean;
  state: AppState;
  mapInfo: MapInfo;
  terrainData: TerrainData | null;
  terrainMesh: THREE.Mesh | null;
  activeMatch: MatchData | null;
  swarmMatches: MatchData[];
  swarmActive: boolean;
  swarmT: number;
  events3D: Event3DItem[];
  heatmap3D: Heatmap3DResult | null;
  heatmap3DB: Heatmap3DResult | null;
  lightingMode: LightingPreset;
  splitMode: SplitMode3D;
  splitU: number;
  coverageMode: boolean;
  volumetricPillars: boolean;
  stormDome: boolean;
  showContours: boolean;
  showKillArcs: boolean;
  showExfils: boolean;
  verticalExag: number;
  cameraMode: CameraMode3D;
  resetCamSignal: number;
  topDownSignal: number;
  zoomSignal: { dir: 1 | -1; seq: number } | null;
  flyTarget: { u: number; v: number; close?: boolean; seq: number } | null;
  rulerPoints: Ruler3DPoint[];
  sightlineOrigin: TerrainHoverInfo | null;
  sightlineData: {
    fanGeometry: THREE.BufferGeometry;
    perimeterPts: [number, number, number][];
    blockedPts: [number, number, number][];
  } | null;
  stormSimCenter: [number, number] | null;
  stormSimWorldRadius: number;
  auditReport: MapHealthReport;
  onHoverTerrain: (info: TerrainHoverInfo | null) => void;
  onTerrainClick: (info: TerrainHoverInfo) => void;
  onMeshReady: (mesh: THREE.Mesh | null) => void;
  onHoverPillar: (info: PillarHoverInfo | null) => void;
  onClickPillar: (info: PillarHoverInfo) => void;
  onSelectPlayer: (uid: string) => void;
  onHoverEvent: (ev: Event3DItem | null) => void;
  onClickEvent: (ev: Event3DItem) => void;
  onBearingChange: (deg: number) => void;
  onFallback2D?: () => void;
}

export const SceneWorld3D: React.FC<SceneWorld3DProps> = ({
  active = true,
  state,
  mapInfo,
  terrainData,
  terrainMesh,
  activeMatch,
  swarmMatches,
  swarmActive,
  swarmT,
  events3D,
  heatmap3D,
  heatmap3DB,
  lightingMode,
  splitMode,
  splitU,
  coverageMode,
  volumetricPillars,
  stormDome,
  showContours,
  showKillArcs,
  showExfils,
  verticalExag,
  cameraMode,
  resetCamSignal,
  topDownSignal,
  zoomSignal,
  flyTarget,
  rulerPoints,
  sightlineOrigin,
  sightlineData,
  stormSimCenter,
  stormSimWorldRadius,
  auditReport,
  onHoverTerrain,
  onTerrainClick,
  onMeshReady,
  onHoverPillar,
  onClickPillar,
  onSelectPlayer,
  onHoverEvent,
  onClickEvent,
  onBearingChange,
  onFallback2D,
}) => {
  return (
    <WorldCanvas lightingMode={lightingMode} active={active} onFallback2D={onFallback2D}>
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
        onHover={onHoverTerrain}
        onTerrainClick={onTerrainClick}
        onMeshReady={onMeshReady}
      />

      <VolumetricHeatmap
        gridNorm={heatmap3D?.gridNorm ?? null}
        layerColor={heatmap3D?.layerColor ?? null}
        mapInfo={mapInfo}
        terrain={terrainData}
        opacity={state.heatmapOpts.opacity}
        visible={volumetricPillars && !coverageMode && splitMode === 'off' && state.heatmap !== 'off'}
        interactive={state.activeTool === 'pan'}
        verticalExag={verticalExag}
        onHoverPillar={onHoverPillar}
        onClickPillar={onClickPillar}
      />

      <StormDome
        mapInfo={mapInfo}
        visible={stormDome || state.heatmap === 'storm' || stormSimCenter !== null}
        centerUv={stormSimCenter ?? [0.5, 0.5]}
        radius={stormSimWorldRadius}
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
          onSelectPlayer={onSelectPlayer}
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
        onHoverEvent={onHoverEvent}
        onClickEvent={onClickEvent}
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
        onBearingChange={onBearingChange}
      />
    </WorldCanvas>
  );
};
