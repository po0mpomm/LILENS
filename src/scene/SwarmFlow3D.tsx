import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getPlayerDeathTime, positionAtTime3D } from '../lib/interp';
import { MapInfo, MatchData, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ, yNormToWorldY } from './coord3D';

interface SwarmFlow3DProps {
  matches: MatchData[];
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  swarmT: number;
  showHumans: boolean;
  showBots: boolean;
  verticalExag?: number;
}

const MAX_SWARM_ACTORS = 800;

/**
 * Multi-match population time-lapse: renders all human & bot trajectories across
 * 40+ matches simultaneously as luminous moving nodes on the 3D terrain.
 */
export const SwarmFlow3D: React.FC<SwarmFlow3DProps> = ({
  matches,
  mapInfo,
  terrain,
  swarmT,
  showHumans,
  showBots,
  verticalExag = 1.6,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);

  const actors = useMemo(() => {
    const out: {
      path: MatchData['players'][0]['path'];
      bot: boolean;
      deathT: number;
    }[] = [];
    for (const m of matches) {
      for (const p of m.players) {
        if (p.bot && !showBots) continue;
        if (!p.bot && !showHumans) continue;
        if (p.path.length === 0) continue;
        out.push({ path: p.path, bot: p.bot, deathT: getPlayerDeathTime(p) });
        if (out.length >= MAX_SWARM_ACTORS) return out;
      }
    }
    return out;
  }, [matches, showHumans, showBots]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const humanCol = useMemo(() => new THREE.Color('#2dd4bf').multiplyScalar(1.6), []);
  const botCol = useMemo(() => new THREE.Color('#f59e0b').multiplyScalar(1.3), []);
  const deadCol = useMemo(() => new THREE.Color('#ef4444').multiplyScalar(0.85), []);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    let count = 0;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      const startT = a.path[0][0];
      const endT = Math.min(a.deathT, a.path[a.path.length - 1][0]);
      if (swarmT < startT) continue;
      // Keep KIA actors subtly visible for 20s after death then fade out
      if (swarmT > endT + 20) continue;

      const isDead = swarmT >= a.deathT;
      const effT = Math.min(swarmT, a.deathT);
      const pos = positionAtTime3D(a.path, effT);
      if (!pos) continue;

      const [wx, wz] = uvToWorldXZ(pos[0], pos[1], aspect);
      const wy =
        pos[2] > 0
          ? yNormToWorldY(pos[2], verticalExag)
          : sampleTerrainHeight(terrain, pos[0], pos[1], verticalExag);

      const s = isDead ? 0.35 : a.bot ? 0.48 : 0.68;
      dummy.position.set(wx, wy + 0.85, wz);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(count, dummy.matrix);
      mesh.setColorAt(count, isDead ? deadCol : a.bot ? botCol : humanCol);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.count = 0;
    }
  }, [matches]);

  if (actors.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, MAX_SWARM_ACTORS]}
      frustumCulled={false}
    >
      <sphereGeometry args={[1, 12, 12]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
};
