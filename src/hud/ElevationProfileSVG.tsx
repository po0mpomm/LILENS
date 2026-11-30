import React from 'react';
import { ElevationSample } from '../scene/SpatialTools3D';

interface ElevationProfileSVGProps {
  profile: ElevationSample[];
  clearLOS: boolean;
  width?: number;
  height?: number;
}

/**
 * Renders a crisp 2D terrain ridge cross-section silhouette with the straight
 * sightline laser beam overlaid between Point A and Point B.
 */
export const ElevationProfileSVG: React.FC<ElevationProfileSVGProps> = ({
  profile,
  clearLOS,
  width = 220,
  height = 48,
}) => {
  if (profile.length < 2) return null;

  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of profile) {
    if (pt.terrainRawY < minY) minY = pt.terrainRawY;
    if (pt.rayRawY < minY) minY = pt.rayRawY;
    if (pt.terrainRawY > maxY) maxY = pt.terrainRawY;
    if (pt.rayRawY > maxY) maxY = pt.rayRawY;
  }
  const pad = Math.max(1, (maxY - minY) * 0.15);
  minY -= pad;
  maxY += pad;
  const span = Math.max(0.01, maxY - minY);

  const mapX = (f: number) => f * width;
  const mapY = (y: number) => height - ((y - minY) / span) * (height - 6) - 3;

  const terrainPts = profile.map((p) => `${mapX(p.f).toFixed(1)},${mapY(p.terrainRawY).toFixed(1)}`);
  const polyPoints = `0,${height} ${terrainPts.join(' ')} ${width},${height}`;
  const linePoints = terrainPts.join(' ');

  const first = profile[0];
  const last = profile[profile.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{
        display: 'block',
        background: 'rgba(7, 9, 12, 0.72)',
        borderRadius: 3,
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <polygon points={polyPoints} fill="rgba(45, 212, 191, 0.16)" />
      <polyline points={linePoints} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
      <line
        x1={mapX(first.f)}
        y1={mapY(first.rayRawY)}
        x2={mapX(last.f)}
        y2={mapY(last.rayRawY)}
        stroke={clearLOS ? '#2dd4bf' : '#ff3b5c'}
        strokeWidth="1.6"
        strokeDasharray={clearLOS ? undefined : '4 3'}
      />
      <circle cx={mapX(first.f)} cy={mapY(first.rayRawY)} r="2.5" fill="#d1ff00" />
      <circle cx={mapX(last.f)} cy={mapY(last.rayRawY)} r="2.5" fill="#d1ff00" />
    </svg>
  );
};
