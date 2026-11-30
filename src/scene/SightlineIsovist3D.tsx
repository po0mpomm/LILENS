import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { PackedHilbertRTree } from '../dsa/SpatialIndex';
import { AggregateEvent, MapInfo, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ, worldXZToUv } from './coord3D';
import { TerrainHoverInfo } from './TerrainMesh';

export interface SightlineStats {
  u: number;
  v: number;
  rawY: number;
  exposurePct: number;
  avgRangeU: number;
  maxRangeU: number;
  killsInLOS: number;
  deathsInLOS: number;
}

const RAY_COUNT = 120;
const MAX_WORLD_RADIUS = 28;

/**
 * Check if a point (wx, wz) around (cx, cz) lies inside the 360-deg polar ray polygon.
 */
export function isPointInPolarFan(
  wx: number,
  wz: number,
  cx: number,
  cz: number,
  radii: Float32Array
): boolean {
  const dx = wx - cx;
  const dz = wz - cz;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return true;
  if (dist > MAX_WORLD_RADIUS) return false;
  let angle = Math.atan2(dz, dx);
  if (angle < 0) angle += Math.PI * 2;
  const idx = Math.floor((angle / (Math.PI * 2)) * radii.length) % radii.length;
  return dist <= radii[idx] + 0.6;
}

export function computeSightlineIsovist(
  origin: TerrainHoverInfo,
  terrainMesh: THREE.Mesh | null,
  terrain: TerrainData | null,
  mapInfo: MapInfo,
  exploreEvents: AggregateEvent[],
  verticalExag = 1.6,
  exploreRTree?: PackedHilbertRTree | null
): {
  stats: SightlineStats;
  fanGeometry: THREE.BufferGeometry;
  perimeterPts: [number, number, number][];
  blockedPts: [number, number, number][];
} {
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);
  const eyePos = new THREE.Vector3(origin.worldX, origin.worldY + 1.85, origin.worldZ);
  const raycaster = new THREE.Raycaster() as THREE.Raycaster & { firstHitOnly?: boolean };
  raycaster.firstHitOnly = true;
  const dir = new THREE.Vector3();

  const radii = new Float32Array(RAY_COUNT);
  const perimeterPts: [number, number, number][] = [];
  const blockedPts: [number, number, number][] = [];

  let sumDist = 0;
  let maxDist = 0;

  // Build triangle fan vertices: vertex 0 = center, vertices 1..RAY_COUNT = perimeter
  const positions = new Float32Array((RAY_COUNT + 1) * 3);
  positions[0] = origin.worldX;
  positions[1] = origin.worldY + 0.42;
  positions[2] = origin.worldZ;

  for (let i = 0; i < RAY_COUNT; i++) {
    const theta = (i / RAY_COUNT) * Math.PI * 2;
    const dx = Math.cos(theta);
    const dz = Math.sin(theta);

    let hitDist = MAX_WORLD_RADIUS;
    let blocked = false;

    if (terrainMesh) {
      dir.set(dx, -0.025, dz).normalize();
      raycaster.set(eyePos, dir);
      raycaster.near = 0.6;
      raycaster.far = MAX_WORLD_RADIUS;
      const hits = raycaster.intersectObject(terrainMesh, false);
      if (hits.length > 0 && hits[0].distance < MAX_WORLD_RADIUS) {
        hitDist = hits[0].distance;
        blocked = true;
      }
    }

    radii[i] = hitDist;
    sumDist += hitDist;
    if (hitDist > maxDist) maxDist = hitDist;

    const px = origin.worldX + dx * hitDist;
    const pz = origin.worldZ + dz * hitDist;
    const [pu, pv] = worldXZToUv(px, pz, aspect);
    const py = sampleTerrainHeight(terrain, pu, pv, verticalExag) + 0.42;

    const vOff = (i + 1) * 3;
    positions[vOff] = px;
    positions[vOff + 1] = py;
    positions[vOff + 2] = pz;

    perimeterPts.push([px, py + 0.08, pz]);
    if (blocked) blockedPts.push([px, py + 0.2, pz]);
  }
  if (perimeterPts.length > 0) perimeterPts.push(perimeterPts[0]);

  const indices: number[] = [];
  for (let i = 0; i < RAY_COUNT; i++) {
    const next = i + 1 < RAY_COUNT ? i + 2 : 1;
    indices.push(0, i + 1, next);
  }

  const fanGeometry = new THREE.BufferGeometry();
  fanGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  fanGeometry.setIndex(indices);
  fanGeometry.computeVertexNormals();

  // Count historical Kills & Deaths visible inside this 360-deg BVH polygon (R-Tree narrowed)
  let killsInLOS = 0;
  let deathsInLOS = 0;
  const rUv = (MAX_WORLD_RADIUS + 1) / 100;
  const candidateIndices = exploreRTree
    ? exploreRTree.range(origin.u - rUv, origin.v - rUv, origin.u + rUv, origin.v + rUv)
    : null;
  const count = candidateIndices ? candidateIndices.length : exploreEvents.length;
  for (let i = 0; i < count; i++) {
    const ev = candidateIndices ? exploreEvents[candidateIndices[i]] : exploreEvents[i];
    const [ex, ez] = uvToWorldXZ(ev.u, ev.v, aspect);
    if (isPointInPolarFan(ex, ez, origin.worldX, origin.worldZ, radii)) {
      if (ev.code === 'K' || ev.code === 'BK') killsInLOS++;
      else if (ev.code === 'D' || ev.code === 'BD' || ev.code === 'S') deathsInLOS++;
    }
  }

  const avgWorldDist = sumDist / RAY_COUNT;
  const worldToGame = mapInfo.scale / 100;
  return {
    stats: {
      u: origin.u,
      v: origin.v,
      rawY: origin.rawY,
      exposurePct: (avgWorldDist / MAX_WORLD_RADIUS) * 100,
      avgRangeU: avgWorldDist * worldToGame,
      maxRangeU: maxDist * worldToGame,
      killsInLOS,
      deathsInLOS,
    },
    fanGeometry,
    perimeterPts,
    blockedPts,
  };
}

interface SightlineIsovist3DProps {
  fanGeometry: THREE.BufferGeometry | null;
  perimeterPts: [number, number, number][];
  blockedPts: [number, number, number][];
  origin: TerrainHoverInfo | null;
}

export const SightlineIsovist3D: React.FC<SightlineIsovist3DProps> = ({
  fanGeometry,
  perimeterPts,
  blockedPts,
  origin,
}) => {
  const blockedPositions = useMemo(() => {
    const arr = new Float32Array(blockedPts.length * 3);
    blockedPts.forEach((p, i) => {
      arr[i * 3] = p[0];
      arr[i * 3 + 1] = p[1];
      arr[i * 3 + 2] = p[2];
    });
    return arr;
  }, [blockedPts]);

  if (!origin || !fanGeometry) return null;

  return (
    <group>
      {/* Origin sniper/observer beacon */}
      <mesh position={[origin.worldX, origin.worldY + 1.2, origin.worldZ]}>
        <cylinderGeometry args={[0.14, 0.32, 2.4, 12]} />
        <meshBasicMaterial color="#d1ff00" toneMapped={false} />
      </mesh>

      {/* 360-deg BVH Clear Sightline Fan */}
      <mesh geometry={fanGeometry}>
        <meshBasicMaterial
          color="#2dd4bf"
          transparent
          opacity={0.26}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Perimeter rim */}
      {perimeterPts.length > 2 && (
        <Line points={perimeterPts} color="#d1ff00" lineWidth={2.0} toneMapped={false} />
      )}

      {/* Occlusion points where hills/cover block LOS */}
      {blockedPts.length > 0 && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[blockedPositions, 3]}
            />
          </bufferGeometry>
          <pointsMaterial color="#ff3b5c" size={0.55} sizeAttenuation toneMapped={false} />
        </points>
      )}
    </group>
  );
};
