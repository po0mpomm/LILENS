import React, { useEffect, useState } from 'react';
import { TerrainHoverInfo } from '../scene/TerrainMesh';
import { CameraMode3D, MapId, MatchData, Mode } from '../types';

interface DevTelemetryHUDProps {
  open: boolean;
  activeMap: MapId;
  mode: Mode;
  cameraMode: CameraMode3D;
  hoverInfo: TerrainHoverInfo | null;
  match: MatchData | null;
  verticalExag: number;
  eventCount: number;
}

export const DevTelemetryHUD: React.FC<DevTelemetryHUDProps> = ({
  open,
  activeMap,
  mode,
  cameraMode,
  hoverInfo,
  match,
  verticalExag,
  eventCount,
}) => {
  const [fps, setFps] = useState(60);

  useEffect(() => {
    if (!open) return;
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = () => {
      frames++;
      const now = performance.now();
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  return (
    <aside className="visor-devhud visor-glass">
      <div style={{ color: '#2dd4bf', marginBottom: 4, letterSpacing: '0.08em' }}>
        DEV TELEMETRY // BVH + R3F
      </div>
      <div>
        FPS: <strong>{fps}</strong> · EXAG: <strong>{verticalExag.toFixed(1)}x</strong>
      </div>
      <div>
        ARENA: <strong>{activeMap}</strong> ({mode.toUpperCase()})
      </div>
      <div>
        CAMERA: <strong>{cameraMode.toUpperCase()}</strong>
      </div>
      <div>
        ACTIVE EVENTS: <strong>{eventCount}</strong>
      </div>
      {match && (
        <div>
          MATCH: <strong>{match.id.slice(0, 8)}</strong> ({match.players.length} actors)
        </div>
      )}
      {hoverInfo ? (
        <div style={{ marginTop: 4, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 4 }}>
          UV: <strong>{hoverInfo.u.toFixed(3)}, {hoverInfo.v.toFixed(3)}</strong>
          <br />
          WORLD Y: <strong>{hoverInfo.rawY.toFixed(1)}u</strong>
        </div>
      ) : (
        <div style={{ marginTop: 4, color: '#64748b' }}>Hover terrain for BVH XYZ</div>
      )}
      <div
        style={{
          marginTop: 6,
          paddingTop: 6,
          borderTop: '1px solid rgba(255,255,255,0.08)',
          fontSize: 10,
          color: '#64748b',
        }}
      >
        KEYS: [2/3] 2D/3D · [V] Vault · [I] Inspector · [Space] Play
      </div>
    </aside>
  );
};
