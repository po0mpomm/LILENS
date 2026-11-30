import React from 'react';
import { ChronicleBeat } from '../lib/raidChronicle';
import { Event3DItem } from '../scene/EventBeacons3D';
import { SightlineStats } from '../scene/SightlineIsovist3D';
import { Ruler3DStats } from '../scene/SpatialTools3D';
import { TerrainHoverInfo } from '../scene/TerrainMesh';
import { PillarHoverInfo } from '../scene/VolumetricHeatmap';
import { CameraMode3D, CanvasTool, HeatmapLayer, Mode, SplitMode3D } from '../types';
import { ElevationProfileSVG } from './ElevationProfileSVG';

interface VisorBannersProps {
  dimension: '2d' | '3d';
  mode: Mode;
  cameraMode: CameraMode3D;
  activeTool: CanvasTool;
  heatmap: HeatmapLayer;
  splitMode: SplitMode3D;
  splitU: number;
  splitDateLabels?: [string, string];
  zoneCornerA: [number, number] | null;
  rulerCount: number;
  rulerStats: Ruler3DStats | null;
  sightlineStats: SightlineStats | null;
  stormSimStats: { totalStorm: number; savedCount: number; pctSaved: number } | null;
  stormSimRadiusU: number;
  activeEvent: Event3DItem | null;
  selectedEvent: Event3DItem | null;
  pillarBreakdown:
    | (PillarHoverInfo & {
        kills: number;
        deaths: number;
        storm: number;
        loot: number;
        matches: number;
        topMatchId: string | null;
      })
    | null;
  selectedPillar: PillarHoverInfo | null;
  chronicleBeats: ChronicleBeat[];
  hoverInfo: TerrainHoverInfo | null;
  matchesOpen: boolean;
  hasActiveMatch?: boolean;
  onOpenVault?: () => void;
  inspectorOpen?: boolean;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onResetCamera?: () => void;
  onSetSplitU: (u: number) => void;
  onCloseSplit: () => void;
  onClearRuler: () => void;
  onClearSightline: () => void;
  onSetStormRadiusU: (r: number) => void;
  onClearStormSim: () => void;
  onInspectMatch: (matchId: string, t?: number) => void;
  onClearSelectedEvent: () => void;
  onClearSelectedPillar: () => void;
  onJumpChronicle: (beat: ChronicleBeat) => void;
}

export const VisorBanners: React.FC<VisorBannersProps> = ({
  dimension,
  mode,
  cameraMode,
  activeTool,
  heatmap,
  splitMode,
  splitU,
  splitDateLabels,
  zoneCornerA,
  rulerCount,
  rulerStats,
  sightlineStats,
  stormSimStats,
  stormSimRadiusU,
  activeEvent,
  selectedEvent,
  pillarBreakdown,
  selectedPillar,
  chronicleBeats,
  hoverInfo,
  matchesOpen,
  hasActiveMatch = true,
  onOpenVault,
  inspectorOpen = false,
  onZoomIn,
  onZoomOut,
  onResetCamera,
  onSetSplitU,
  onCloseSplit,
  onClearRuler,
  onClearSightline,
  onSetStormRadiusU,
  onClearStormSim,
  onInspectMatch,
  onClearSelectedEvent,
  onClearSelectedPillar,
  onJumpChronicle,
}) => {
  const is3d = dimension === '3d';

  return (
    <>
      {is3d && cameraMode === 'pov' && mode === 'match' && (
        <div className="visor-fpp-reticle" aria-hidden="true" />
      )}

      {splitMode !== 'off' && (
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
            {splitMode === 'phase'
              ? 'EARLY 0-3M'
              : splitMode === 'risk'
                ? 'KILLS'
                : splitMode === 'dates'
                  ? (splitDateLabels?.[0] ?? 'DAY A')
                  : 'HUMANS'}
          </strong>
          <input
            type="range"
            aria-label="3D Split Lens Position"
            min={0.05}
            max={0.95}
            step={0.01}
            value={splitU}
            onChange={(e) => onSetSplitU(Number(e.target.value))}
            style={{ width: 130, accentColor: '#d1ff00' }}
          />
          <strong style={{ color: '#f59e0b' }}>
            {splitMode === 'phase'
              ? 'LATE 3M+'
              : splitMode === 'risk'
                ? 'TRAFFIC'
                : splitMode === 'dates'
                  ? (splitDateLabels?.[1] ?? 'DAY B')
                  : 'BOTS'}
          </strong>
          <button type="button" className="visor-btn" onClick={onCloseSplit}>
            ✕
          </button>
        </div>
      )}

      {is3d &&
        activeTool !== 'pan' &&
        !stormSimStats &&
        !sightlineStats &&
        !rulerStats &&
        splitMode === 'off' && (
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
            {activeTool === 'zone' &&
              (zoneCornerA
                ? 'ZONE TOOL: CLICK 2ND CORNER ON TERRAIN'
                : 'ZONE TOOL: CLICK 1ST CORNER ON TERRAIN')}
            {activeTool === 'ruler' &&
              (rulerCount === 1
                ? 'LASER LOS: CLICK POINT B ON TERRAIN'
                : 'LASER LOS: CLICK POINT A ON TERRAIN')}
            {activeTool === 'sightline' && 'SIGHTLINE LAB: CLICK ANY SPOT ON TERRAIN'}
            {activeTool === 'storm' && 'STORM SIM: CLICK ANYWHERE TO MOVE SAFE ZONE'}
          </div>
        )}

      {is3d && stormSimStats && (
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
          <strong style={{ color: '#c084fc' }}>STORM SANDBOX · CIRCULAR MODEL</strong>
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
              onChange={(e) => onSetStormRadiusU(Number(e.target.value))}
              style={{ width: 80, accentColor: '#c084fc' }}
            />
          </label>
          <button type="button" className="visor-btn" onClick={onClearStormSim}>
            ✕
          </button>
        </div>
      )}

      {is3d && sightlineStats && !stormSimStats && (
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
          <strong
            style={{ color: '#2dd4bf' }}
            title="Computed over 256×256 telemetry-reconstructed terrain relief (excludes unmodeled buildings/walls)"
          >
            360° TERRAIN SIGHTLINE
          </strong>
          <span style={{ color: '#94a3b8', fontSize: 10 }}>MACRO RELIEF ONLY · NO BUILDINGS</span>
          <span>
            EXPOSURE <strong style={{ color: '#d1ff00' }}>{sightlineStats.exposurePct.toFixed(0)}%</strong>
          </span>
          <span>
            AVG SHOT <strong>{sightlineStats.avgRangeU.toFixed(0)}u</strong> · MAX{' '}
            <strong>{sightlineStats.maxRangeU.toFixed(0)}u</strong>
          </span>
          <span>
            IN LOS: <strong style={{ color: '#ff3b5c' }}>{sightlineStats.killsInLOS}K</strong>{' '}
            <strong style={{ color: '#ff7a2f' }}>{sightlineStats.deathsInLOS}D</strong>
          </span>
          <button type="button" className="visor-btn" onClick={onClearSightline}>
            ✕
          </button>
        </div>
      )}

      {is3d && rulerStats && !stormSimStats && !sightlineStats && splitMode === 'off' && (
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
          <button type="button" className="visor-btn" onClick={onClearRuler}>
            ✕
          </button>
        </div>
      )}

      {is3d && activeEvent && !pillarBreakdown && !sightlineStats && !stormSimStats && (() => {
        const label =
          activeEvent.code === 'K' ? 'PvP KILL' :
          activeEvent.code === 'BK' ? 'PvE BOT KILL' :
          activeEvent.code === 'D' ? 'PvP DEATH' :
          activeEvent.code === 'BD' ? 'PvE BOT DEATH' :
          activeEvent.code === 'S' ? 'STORM DEATH' : 'LOOT';
        const mins = Math.floor(activeEvent.t / 60);
        const secs = String(activeEvent.t % 60).padStart(2, '0');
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
            <span>{activeEvent.isBot ? 'BOT' : 'HUMAN'}</span>
            <span>
              T {mins}:{secs} · UV {activeEvent.u.toFixed(2)},{activeEvent.v.toFixed(2)}
            </span>
            <span style={{ color: '#94a3b8' }}>MATCH {activeEvent.matchId.slice(0, 8)}</span>
            {selectedEvent ? (
              <>
                <button
                  type="button"
                  className="visor-btn active"
                  onClick={() => onInspectMatch(activeEvent.matchId, activeEvent.t)}
                >
                  INSPECT MATCH
                </button>
                <button type="button" className="visor-btn" onClick={onClearSelectedEvent}>
                  ✕
                </button>
              </>
            ) : (
              <span style={{ color: '#2dd4bf' }}>CLICK TO ZOOM</span>
            )}
          </div>
        );
      })()}

      {is3d && pillarBreakdown && !stormSimStats && !sightlineStats && (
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
            {heatmap.toUpperCase()} {(pillarBreakdown.intensity * 100).toFixed(0)}%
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
              onClick={() => onInspectMatch(pillarBreakdown.topMatchId!)}
            >
              INSPECT MATCH
            </button>
          )}
          {selectedPillar ? (
            <button type="button" className="visor-btn" onClick={onClearSelectedPillar}>
              ✕
            </button>
          ) : (
            <span style={{ color: '#2dd4bf' }}>CLICK TO ZOOM</span>
          )}
        </div>
      )}

      {mode === 'match' && chronicleBeats.length > 0 && (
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
              onClick={() => onJumpChronicle(beat)}
            >
              {beat.tag} · {beat.label}
            </button>
          ))}
        </div>
      )}

      {mode === 'match' && !hasActiveMatch && !matchesOpen && (
        <div
          className="visor-glass visor-interactive"
          style={{
            position: 'fixed',
            top: 66,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 14px',
            borderRadius: 4,
            borderColor: 'rgba(209, 255, 0, 0.45)',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            zIndex: 28,
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: '#e2e8f0' }}>NO MATCH SELECTED FOR REPLAY</span>
          {onOpenVault && (
            <button type="button" className="visor-btn active" onClick={onOpenVault}>
              OPEN VAULT (V) →
            </button>
          )}
        </div>
      )}

      {is3d && hoverInfo && !matchesOpen && (
        <div className="visor-coord-chip visor-glass">
          UV {hoverInfo.u.toFixed(3)}, {hoverInfo.v.toFixed(3)} · ELEV{' '}
          <strong style={{ color: '#2dd4bf' }}>{hoverInfo.rawY.toFixed(1)}u</strong>
          {activeTool === 'zone' && zoneCornerA && ' · CLICK 2ND CORNER'}
          {activeTool === 'ruler' && rulerCount === 1 && ' · CLICK 2ND POINT FOR LOS'}
        </div>
      )}

      {is3d && onZoomIn && onZoomOut && (
        <div
          className="visor-glass visor-interactive"
          style={{
            position: 'fixed',
            bottom: 18,
            right: inspectorOpen ? 364 : 18,
            padding: 4,
            borderRadius: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            zIndex: 24,
            transition: 'right 200ms ease',
          }}
          aria-label="3D Camera Zoom Controls"
        >
          <button
            type="button"
            className="visor-btn"
            style={{ width: 30, height: 28, fontSize: 15, fontWeight: 700 }}
            onClick={onZoomIn}
            title="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            className="visor-btn"
            style={{ width: 30, height: 28, fontSize: 15, fontWeight: 700 }}
            onClick={onZoomOut}
            title="Zoom Out"
          >
            −
          </button>
          {onResetCamera && (
            <button
              type="button"
              className="visor-btn"
              style={{ width: 30, height: 26, fontSize: 11 }}
              onClick={onResetCamera}
              title="Reset Camera"
            >
              ⌖
            </button>
          )}
        </div>
      )}
    </>
  );
};
