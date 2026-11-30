import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { EventCode, MapInfo, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ, yNormToWorldY } from './coord3D';

export interface Event3DItem {
  t: number;
  u: number;
  v: number;
  yNorm?: number;
  code: EventCode;
  isBot: boolean;
  matchId: string;
}

interface EventBeacons3DProps {
  events: Event3DItem[];
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  terrainMesh: THREE.Mesh | null;
  verticalExag?: number;
  maxBeacons?: number;
  showKillArcs?: boolean;
  showEventLabels?: boolean;
  interactive?: boolean;
  onHoverEvent?: (ev: Event3DItem | null) => void;
  onClickEvent?: (ev: Event3DItem) => void;
}

const EVENT_COLORS: Record<EventCode, string> = {
  K: '#ff3b5c',
  BK: '#ff3b5c',
  D: '#ff7a2f',
  BD: '#ff7a2f',
  S: '#c084fc',
  L: '#34d399',
};

const MAX_INSTANCES = 4000;

/**
 * Renders 3D tactical event crystals via InstancedMesh + parabolic ballistic
 * killer->victim arcs with real BVH terrain Line-of-Sight checks.
 */
export const EventBeacons3D: React.FC<EventBeacons3DProps> = ({
  events,
  mapInfo,
  terrain,
  terrainMesh,
  verticalExag = 1.6,
  maxBeacons = MAX_INSTANCES,
  showKillArcs = true,
  showEventLabels = false,
  interactive = true,
  onHoverEvent,
  onClickEvent,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);

  const sliced = useMemo(
    () => (events.length > maxBeacons ? events.slice(0, maxBeacons) : events),
    [events, maxBeacons]
  );

  // Pair K/BK kills with D/BD deaths sharing matchId + timestamp for 3D ballistic arcs
  const killArcs = useMemo(() => {
    if (!showKillArcs) return [];
    const kills = sliced.filter((e) => e.code === 'K' || e.code === 'BK');
    const deaths = sliced.filter((e) => e.code === 'D' || e.code === 'BD');
    const arcs: {
      pts: [number, number, number][];
      clearLOS: boolean;
    }[] = [];

    const raycaster = new THREE.Raycaster();
    const dir = new THREE.Vector3();

    for (const k of kills.slice(0, 80)) {
      const victim = deaths.find(
        (d) => d.matchId === k.matchId && Math.abs(d.t - k.t) <= 1 && (d.u !== k.u || d.v !== k.v)
      );
      if (!victim) continue;

      const [kx, kz] = uvToWorldXZ(k.u, k.v, aspect);
      const ky =
        (k.yNorm !== undefined
          ? yNormToWorldY(k.yNorm, verticalExag)
          : sampleTerrainHeight(terrain, k.u, k.v, verticalExag)) + 1.1;

      const [vx, vz] = uvToWorldXZ(victim.u, victim.v, aspect);
      const vy =
        (victim.yNorm !== undefined
          ? yNormToWorldY(victim.yNorm, verticalExag)
          : sampleTerrainHeight(terrain, victim.u, victim.v, verticalExag)) + 1.1;

      // BVH terrain Line-of-Sight check
      let clearLOS = true;
      if (terrainMesh) {
        const origin = new THREE.Vector3(kx, ky, kz);
        const target = new THREE.Vector3(vx, vy, vz);
        dir.subVectors(target, origin);
        const dist = dir.length();
        if (dist > 0.5) {
          dir.normalize();
          raycaster.set(origin, dir);
          raycaster.far = dist - 0.3;
          const hits = raycaster.intersectObject(terrainMesh, false);
          clearLOS = hits.length === 0;
        }
      }

      // Parabolic ballistic arc (12 segments)
      const pts: [number, number, number][] = [];
      const distXZ = Math.hypot(vx - kx, vz - kz);
      const arcLift = Math.min(8, Math.max(1.2, distXZ * 0.16));
      for (let s = 0; s <= 12; s++) {
        const f = s / 12;
        const px = kx + (vx - kx) * f;
        const pz = kz + (vz - kz) * f;
        const py = ky + (vy - ky) * f + Math.sin(f * Math.PI) * arcLift;
        pts.push([px, py, pz]);
      }
      arcs.push({ pts, clearLOS });
    }
    return arcs;
  }, [sliced, showKillArcs, aspect, terrain, terrainMesh, verticalExag]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < sliced.length; i++) {
      const ev = sliced[i];
      const [wx, wz] = uvToWorldXZ(ev.u, ev.v, aspect);
      const wy =
        ev.yNorm !== undefined
          ? yNormToWorldY(ev.yNorm, verticalExag)
          : sampleTerrainHeight(terrain, ev.u, ev.v, verticalExag);

      const baseScale = ev.code === 'L' ? 0.24 : 0.36;
      const scale = hoveredIdx === i ? baseScale * 1.55 : baseScale;
      dummy.position.set(wx, wy + 0.85, wz);
      dummy.scale.set(scale, scale * 1.45, scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (hoveredIdx === i) {
        col.set('#d1ff00').multiplyScalar(2.0);
      } else {
        col.set(EVENT_COLORS[ev.code]).multiplyScalar(ev.code === 'L' ? 1.1 : 1.7);
      }
      mesh.setColorAt(i, col);
    }

    mesh.count = sliced.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [sliced, aspect, terrain, verticalExag, hoveredIdx]);

  return (
    <group>
      {sliced.length > 0 && (
        <instancedMesh
          ref={meshRef}
          args={[undefined, undefined, MAX_INSTANCES]}
          frustumCulled={false}
          raycast={interactive ? THREE.InstancedMesh.prototype.raycast : () => null}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            if (!interactive) return;
            e.stopPropagation();
            const id = e.instanceId;
            document.body.style.cursor = id !== undefined ? 'pointer' : 'auto';
            setHoveredIdx(id ?? null);
            onHoverEvent?.(id !== undefined && id < sliced.length ? sliced[id] : null);
          }}
          onPointerOut={() => {
            if (!interactive) return;
            document.body.style.cursor = 'auto';
            setHoveredIdx(null);
            onHoverEvent?.(null);
          }}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (!interactive) return;
            e.stopPropagation();
            const id = e.instanceId;
            if (id !== undefined && id < sliced.length) {
              onClickEvent?.(sliced[id]);
            }
          }}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}

      {killArcs.map((arc, idx) => (
        <Line
          key={idx}
          points={arc.pts}
          color={arc.clearLOS ? '#ff3b5c' : '#fb923c'}
          lineWidth={arc.clearLOS ? 2.0 : 1.4}
          dashed={!arc.clearLOS}
          dashScale={2}
          dashSize={0.9}
          gapSize={0.6}
          toneMapped={false}
        />
      ))}

      {/* Clean tactical vertical light beams + ground rings for combat/storm events (zero text clutter) */}
      {showEventLabels &&
        sliced
          .filter((ev) => ev.code !== 'L')
          .slice(0, 80)
          .map((ev, idx) => {
            const [wx, wz] = uvToWorldXZ(ev.u, ev.v, aspect);
            const wy =
              ev.yNorm !== undefined
                ? yNormToWorldY(ev.yNorm, verticalExag)
                : sampleTerrainHeight(terrain, ev.u, ev.v, verticalExag);
            const col = EVENT_COLORS[ev.code];
            const beamH = 3.2;
            return (
              <group key={`${ev.t}-${idx}`} position={[wx, wy, wz]}>
                <mesh position={[0, beamH * 0.5, 0]}>
                  <cylinderGeometry args={[0.025, 0.08, beamH, 8]} />
                  <meshBasicMaterial
                    color={col}
                    transparent
                    opacity={0.65}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
                  <ringGeometry args={[0.32, 0.48, 20]} />
                  <meshBasicMaterial
                    color={col}
                    transparent
                    opacity={0.7}
                    side={THREE.DoubleSide}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            );
          })}
    </group>
  );
};
