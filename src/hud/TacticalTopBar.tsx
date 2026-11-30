import React, { useState } from 'react';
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
  const [moreOpen, setMoreOpen] = useState(false);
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
                title="360° Terrain-Relief Sightline Lab"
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
              title="Composite Telemetry Scorecard & .nakama-0 Parquet Dropzone"
            >
              AUDIT
            </button>
          )}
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
        </div>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={`visor-btn ${moreOpen || devHudOpen ? 'active-cyan' : ''}`}
            onClick={() => setMoreOpen((o) => !o)}
            title="Camera & Utility Tools"
          >
            MORE ▾
          </button>
          {moreOpen && (
            <div
              className="visor-glass visor-interactive"
              style={{
                position: 'absolute',
                top: 34,
                right: 0,
                padding: 6,
                borderRadius: 4,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                minWidth: 148,
                zIndex: 40,
              }}
            >
              {is3d && (
                <>
                  <button
                    type="button"
                    className={`visor-btn ${cameraMode === 'flythrough' ? 'active-cyan' : ''}`}
                    onClick={() => {
                      onSetCameraMode('flythrough');
                      setMoreOpen(false);
                    }}
                  >
                    FLYTHROUGH CAM
                  </button>
                  <button
                    type="button"
                    className="visor-btn"
                    onClick={() => {
                      onTopDownSnap();
                      setMoreOpen(false);
                    }}
                  >
                    TOP-DOWN SNAP
                  </button>
                  {onZoomIn && onZoomOut && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="visor-btn" style={{ flex: 1 }} onClick={onZoomIn}>
                        ZOOM +
                      </button>
                      <button type="button" className="visor-btn" style={{ flex: 1 }} onClick={onZoomOut}>
                        ZOOM −
                      </button>
                    </div>
                  )}
                </>
              )}
              <button
                type="button"
                className={`visor-btn ${devHudOpen ? 'active-cyan' : ''}`}
                onClick={() => {
                  onToggleDevHud();
                  setMoreOpen(false);
                }}
              >
                DEV TELEMETRY
              </button>
              {onSnapshot && (
                <button
                  type="button"
                  className="visor-btn"
                  onClick={() => {
                    onSnapshot();
                    setMoreOpen(false);
                  }}
                >
                  EXPORT PNG
                </button>
              )}
              {onShareLink && (
                <button
                  type="button"
                  className={`visor-btn ${copiedLink ? 'active-cyan' : ''}`}
                  onClick={() => {
                    onShareLink();
                    setMoreOpen(false);
                  }}
                >
                  {copiedLink ? 'COPIED URL ✓' : 'COPY SHARE URL'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
