import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Billboard, Line, Text } from '@react-three/drei';
import { MapInfo, TerrainData, ZoneRect } from '../types';
import { sampleTerrainHeight, uvToWorldXZ } from './coord3D';

export interface Ruler3DPoint {
  u: number;
  v: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  rawY: number;
}

export interface ElevationSample {
  f: number;
  terrainRawY: number;
  rayRawY: number;
}

export interface Ruler3DStats {
  horizDist: number;
  deltaY: number;
  slopeDist: number;
  clearLOS: boolean;
  profile: ElevationSample[];
}

export function computeRuler3DStats(
  a: Ruler3DPoint,
  b: Ruler3DPoint,
  mapInfo: MapInfo,
  terrainMesh: THREE.Mesh | null,
  terrain: TerrainData | null = null,
  verticalExag = 1.6
): Ruler3DStats {
  const dx = (b.u - a.u) * mapInfo.scale;
  const dz = (b.v - a.v) * mapInfo.scale;
  const dy = b.rawY - a.rawY;
  const horizDist = Math.hypot(dx, dz);
  const slopeDist = Math.hypot(horizDist, dy);

  let clearLOS = true;
  if (terrainMesh) {
    const origin = new THREE.Vector3(a.worldX, a.worldY + 1.1, a.worldZ);
    const target = new THREE.Vector3(b.worldX, b.worldY + 1.1, b.worldZ);
    const dir = new THREE.Vector3().subVectors(target, origin);
    const len = dir.length();
    if (len > 0.5) {
      dir.normalize();
      const rc = new THREE.Raycaster(origin, dir, 0.25, len - 0.25);
      const hits = rc.intersectObject(terrainMesh, false);
      clearLOS = hits.length === 0;
    }
  }

  // Sample 40-point terrain elevation cross-section between A and B
  const yMin = mapInfo.yMin ?? 0;
  const profile: ElevationSample[] = [];
  const samples = 40;
  for (let i = 0; i <= samples; i++) {
    const f = i / samples;
    const su = a.u + (b.u - a.u) * f;
    const sv = a.v + (b.v - a.v) * f;
    const wy = sampleTerrainHeight(terrain, su, sv, verticalExag);
    const terrainRawY = yMin + (wy / (100 * verticalExag)) * mapInfo.scale;
    const rayRawY = a.rawY + dy * f + (1.1 / (100 * verticalExag)) * mapInfo.scale;
    profile.push({ f, terrainRawY, rayRawY });
  }

  return { horizDist, deltaY: dy, slopeDist, clearLOS, profile };
}

interface SpatialTools3DProps {
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  terrainMesh: THREE.Mesh | null;
  zoneRect: ZoneRect | null;
  rulerPoints: Ruler3DPoint[];
  verticalExag?: number;
}

export const SpatialTools3D: React.FC<SpatialTools3DProps> = ({
  mapInfo,
  terrain,
  terrainMesh,
  zoneRect,
  rulerPoints,
  verticalExag = 1.6,
}) => {
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);

  const zoneBox = useMemo(() => {
    if (!zoneRect) return null;
    const u0 = Math.min(zoneRect.u0, zoneRect.u1);
    const u1 = Math.max(zoneRect.u0, zoneRect.u1);
    const v0 = Math.min(zoneRect.v0, zoneRect.v1);
    const v1 = Math.max(zoneRect.v0, zoneRect.v1);
    const [x0, z0] = uvToWorldXZ(u0, v1, aspect);
    const [x1, z1] = uvToWorldXZ(u1, v0, aspect);
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const w = Math.max(0.5, Math.abs(x1 - x0));
    const d = Math.max(0.5, Math.abs(z1 - z0));
    const cy = sampleTerrainHeight(terrain, (u0 + u1) / 2, (v0 + v1) / 2, verticalExag);
    const h = 14;
    return { cx, cy: cy + h * 0.45, cz, w, h, d };
  }, [zoneRect, aspect, terrain, verticalExag]);

  const rulerStats = useMemo(() => {
    if (rulerPoints.length !== 2) return null;
    return computeRuler3DStats(
      rulerPoints[0],
      rulerPoints[1],
      mapInfo,
      terrainMesh,
      terrain,
      verticalExag
    );
  }, [rulerPoints, mapInfo, terrainMesh, terrain, verticalExag]);

  return (
    <group>
      {/* 3D Extruded Zone Volume */}
      {zoneBox && (
        <group position={[zoneBox.cx, zoneBox.cy, zoneBox.cz]}>
          <mesh>
            <boxGeometry args={[zoneBox.w, zoneBox.h, zoneBox.d]} />
            <meshBasicMaterial
              color="#d1ff00"
              transparent
              opacity={0.1}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <lineSegments>
            <edgesGeometry args={[new THREE.BoxGeometry(zoneBox.w, zoneBox.h, zoneBox.d)]} />
            <lineBasicMaterial color="#d1ff00" toneMapped={false} />
          </lineSegments>
          <Billboard position={[0, zoneBox.h * 0.5 + 1.2, 0]}>
            <Text
              fontSize={1.3}
              color="#d1ff00"
              anchorX="center"
              anchorY="bottom"
              outlineWidth={0.08}
              outlineColor="#07090c"
            >
              ACTIVE ZONE VOLUME
            </Text>
          </Billboard>
        </group>
      )}

      {/* 3D Laser Sightline Ruler Pins & Beam */}
      {rulerPoints.map((pt, idx) => (
        <group key={idx} position={[pt.worldX, pt.worldY + 0.9, pt.worldZ]}>
          <mesh>
            <sphereGeometry args={[0.45, 16, 16]} />
            <meshBasicMaterial color="#d1ff00" toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.45, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.9, 8]} />
            <meshBasicMaterial color="#d1ff00" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {rulerPoints.length === 2 && rulerStats && (
        <>
          <Line
            points={[
              [rulerPoints[0].worldX, rulerPoints[0].worldY + 1.1, rulerPoints[0].worldZ],
              [rulerPoints[1].worldX, rulerPoints[1].worldY + 1.1, rulerPoints[1].worldZ],
            ]}
            color={rulerStats.clearLOS ? '#2dd4bf' : '#ff3b5c'}
            lineWidth={2.5}
            dashed={!rulerStats.clearLOS}
            dashScale={2}
            dashSize={0.9}
            gapSize={0.5}
            toneMapped={false}
          />
          <Billboard
            position={[
              (rulerPoints[0].worldX + rulerPoints[1].worldX) / 2,
              Math.max(rulerPoints[0].worldY, rulerPoints[1].worldY) + 2.6,
              (rulerPoints[0].worldZ + rulerPoints[1].worldZ) / 2,
            ]}
          >
            <Text
              fontSize={1.15}
              color={rulerStats.clearLOS ? '#2dd4bf' : '#fca5a5'}
              anchorX="center"
              anchorY="bottom"
              outlineWidth={0.08}
              outlineColor="#07090c"
            >
              {`${rulerStats.horizDist.toFixed(1)}u · ΔY ${rulerStats.deltaY >= 0 ? '+' : ''}${rulerStats.deltaY.toFixed(1)}u · ${rulerStats.clearLOS ? 'LOS CLEAR' : 'LOS BLOCKED'}`}
            </Text>
          </Billboard>
        </>
      )}
    </group>
  );
};
