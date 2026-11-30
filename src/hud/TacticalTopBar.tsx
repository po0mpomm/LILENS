import React from 'react';
import { CameraMode3D, CanvasTool, MapId, MapInfo, Mode } from '../types';

interface TacticalTopBarProps {
  maps: Record<MapId, MapInfo>;
  activeMap: MapId;
  dimension: '2d' | '3d';
  mode: Mode;
  cameraMode: CameraMode3D;
  activeTool: CanvasTool;
  bearingDeg: number;
  matchesOpen: boolean;
  layersOpen: boolean;
  devHudOpen: boolean;
  onSelectMap: (map: MapId) => void;
  onSetDimension: (dim: '2d' | '3d') => void;
  onSetMode: (mode: Mode) => void;
  onSetCameraMode: (cam: CameraMode3D) => void;
  onSetTool: (tool: CanvasTool) => void;
  onTopDownSnap: () => void;
  onResetCamera: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onToggleMatches: () => void;
  onToggleLayers: () => void;
  onToggleDevHud: () => void;
  onOpenAudit?: () => void;
  auditOpen?: boolean;
  onSnapshot?: () => void;
  onShareLink?: () => void;
  onOpenCmdK?: () => void;
  copiedLink?: boolean;
}

function bearingToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export const TacticalTopBar: React.FC<TacticalTopBarProps> = ({
  maps,
  activeMap,
  dimension,
  mode,
  cameraMode,
  activeTool,
  bearingDeg,
  matchesOpen,
  layersOpen,
  devHudOpen,
  onSelectMap,
  onSetDimension,
  onSetMode,
  onSetCameraMode,
  onSetTool,
  onTopDownSnap,
  onResetCamera,
  onZoomIn,
  onZoomOut,
  onToggleMatches,
  onToggleLayers,
  onToggleDevHud,
  onOpenAudit,
  auditOpen,
  onSnapshot,
  onShareLink,
  onOpenCmdK,
  copiedLink,
}) => {
  const is3d = dimension === '3d';
  return (
    <header className="visor-topbar visor-glass visor-interactive">
      <div className="visor-group">
        <div className="visor-brand">
          <span className="visor-brand-dot" />
          <span>LILA BLACK // {is3d ? '3D' : '2D'}</span>
        </div>

        <select
          className="visor-select"
          aria-label="Select Arena"
          value={activeMap}
          onChange={(e) => onSelectMap(e.target.value)}
        >
          {Object.keys(maps).map((m) => (
            <option key={m} value={m}>
              {m.toUpperCase()}
            </option>
          ))}
        </select>

        <div className="visor-pill-group">
          <button
            type="button"
            className={`visor-btn ${mode === 'explore' ? 'active' : ''}`}
            onClick={() => onSetMode('explore')}
          >
            EXPLORE
          </button>
          <button
            type="button"
            className={`visor-btn ${mode === 'match' ? 'active' : ''}`}
            onClick={() => onSetMode('match')}
          >
            REPLAY
          </button>
        </div>

        <div className="visor-pill-group" title="Smoothly switch between 2D & 3D">
          <button
            type="button"
            className={`visor-btn ${dimension === '2d' ? 'active' : ''}`}
            onClick={() => onSetDimension('2d')}
          >
            2D
          </button>
          <button
            type="button"
            className={`visor-btn ${dimension === '3d' ? 'active' : ''}`}
            onClick={() => onSetDimension('3d')}
          >
            3D
          </button>
        </div>
      </div>

      <div
        className="visor-group"
        style={{
          opacity: is3d ? 1 : 0.28,
          pointerEvents: is3d ? 'auto' : 'none',
          transition: 'opacity 220ms ease',
        }}
      >
        <div className="visor-compass" title="Camera Azimuth Bearing">
          <span>{is3d ? bearingToCardinal(bearingDeg) : 'N'}</span>
          <span>{is3d ? `${String(bearingDeg).padStart(3, '0')}°` : '000°'}</span>
        </div>

        <div className="visor-pill-group" title="3D Camera Perspective">
          <button
            type="button"
            className={`visor-btn ${cameraMode === 'orbit' ? 'active-cyan' : ''}`}
            onClick={() => onSetCameraMode('orbit')}
          >
            ORBIT
          </button>
          <button
            type="button"
            className={`visor-btn ${cameraMode === 'pov' ? 'active-cyan' : ''}`}
            onClick={() => onSetCameraMode('pov')}
            disabled={mode !== 'match'}
            title="First-Person Perspective (FPP) following replay coordinates"
          >
            FPP
          </button>
          <button
            type="button"
            className={`visor-btn ${cameraMode === 'flythrough' ? 'active-cyan' : ''}`}
            onClick={() => onSetCameraMode('flythrough')}
          >
            FLYTHROUGH
          </button>
        </div>

        <div className="visor-pill-group">
          {onZoomIn && (
            <button type="button" className="visor-btn" onClick={onZoomIn} title="Zoom In">
              +
            </button>
          )}
          {onZoomOut && (
            <button type="button" className="visor-btn" onClick={onZoomOut} title="Zoom Out">
              −
            </button>
          )}
          <button type="button" className="visor-btn" onClick={onTopDownSnap} title="Top-Down Snap">
            TOP
          </button>
          <button type="button" className="visor-btn" onClick={onResetCamera} title="Reset Camera">
            RESET
          </button>
        </div>
      </div>

      <div className="visor-group">
        <div className="visor-pill-group">
          <button
            type="button"
            className={`visor-btn ${activeTool === 'pan' ? 'active' : ''}`}
            onClick={() => onSetTool('pan')}
          >
            NAV
          </button>
          <button
            type="button"
            className={`visor-btn ${activeTool === 'zone' ? 'active' : ''}`}
            onClick={() => onSetTool('zone')}
          >
            ZONE
          </button>
          <button
            type="button"
            className={`visor-btn ${activeTool === 'ruler' ? 'active' : ''}`}
            onClick={() => onSetTool('ruler')}
          >
            {is3d ? 'LASER LOS' : 'RULER'}
          </button>
          {is3d && (
            <>
              <button
                type="button"
                className={`visor-btn ${activeTool === 'sightline' ? 'active' : ''}`}
                onClick={() => onSetTool('sightline')}
                title="360° BVH Sniper Sightline & Cover Isovist Lab"
              >
                SIGHTLINE
              </button>
              <button
                type="button"
                className={`visor-btn ${activeTool === 'storm' ? 'active' : ''}`}
                onClick={() => onSetTool('storm')}
                title="What-If Storm Circle Simulator (Click terrain to move safe zone)"
              >
                STORM SIM
              </button>
            </>
          )}
        </div>

        <div className="visor-pill-group">
          <button
            type="button"
            className={`visor-btn ${matchesOpen ? 'active-cyan' : ''}`}
            onClick={onToggleMatches}
          >
            VAULT
          </button>
          <button
            type="button"
            className={`visor-btn ${layersOpen ? 'active-cyan' : ''}`}
            onClick={onToggleLayers}
          >
            INSPECTOR
          </button>
          {onOpenAudit && (
            <button
              type="button"
              className={`visor-btn ${auditOpen ? 'active-cyan' : ''}`}
              onClick={onOpenAudit}
              title="Automated Map Health Scorecard & .nakama-0 Parquet Dropzone"
            >
              AUDIT
            </button>
          )}
          <button
            type="button"
            className={`visor-btn ${devHudOpen ? 'active-cyan' : ''}`}
            onClick={onToggleDevHud}
          >
            DEV
          </button>
        </div>

        <div className="visor-pill-group">
          {onOpenCmdK && (
            <button
              type="button"
              className="visor-btn"
              onClick={onOpenCmdK}
              title="Open Tactical Command Palette (Ctrl+K)"
              style={{ color: '#d1ff00' }}
            >
              CMD+K
            </button>
          )}
          {onSnapshot && (
            <button type="button" className="visor-btn" onClick={onSnapshot} title="Export PNG Snapshot">
              SNAP
            </button>
          )}
          {onShareLink && (
            <button
              type="button"
              className={`visor-btn ${copiedLink ? 'active-cyan' : ''}`}
              onClick={onShareLink}
              title="Copy Shareable Deep-Link URL"
            >
              {copiedLink ? 'COPIED' : 'SHARE'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
