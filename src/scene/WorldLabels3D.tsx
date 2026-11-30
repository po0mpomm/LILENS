import React, { useMemo } from 'react';
import { Text } from '@react-three/drei';
import { MapInfo, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ, WORLD_SIZE } from './coord3D';

interface ExfilCluster {
  u: number;
  v: number;
  count: number;
}

interface WorldLabels3DProps {
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  showGrid: boolean;
  exfils?: ExfilCluster[];
  verticalExag?: number;
}

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/**
 * Crisp SDF world-space labels (troika-three-text) for A1-H8 tactical sector
 * coordinates and Inferred Exfil Zone extraction beacons.
 */
export const WorldLabels3D: React.FC<WorldLabels3DProps> = ({
  mapInfo,
  terrain,
  showGrid,
  exfils = [],
  verticalExag = 1.6,
}) => {
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);
  const halfW = (WORLD_SIZE * (aspect >= 1 ? 1 : aspect)) / 2;
  const halfH = (WORLD_SIZE * (aspect >= 1 ? 1 / aspect : 1)) / 2;

  const sectorLabels = useMemo(() => {
    if (!showGrid) return [];
    const list: { label: string; pos: [number, number, number] }[] = [];
    for (let i = 0; i < 8; i++) {
      const u = (i + 0.5) / 8;
      const [wx] = uvToWorldXZ(u, 0, aspect);
      list.push({ label: COLS[i], pos: [wx, 0.8, -halfH - 2.4] });

      const v = 1 - (i + 0.5) / 8;
      const [, wz] = uvToWorldXZ(0, v, aspect);
      list.push({ label: String(i + 1), pos: [-halfW - 2.4, 0.8, wz] });
    }
    return list;
  }, [showGrid, aspect, halfW, halfH]);

  return (
    <group>
      {sectorLabels.map((item) => (
        <Text
          key={item.label}
          position={item.pos}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={2.1}
          color="#94a3b8"
          anchorX="center"
          anchorY="middle"
        >
          {item.label}
        </Text>
      ))}

      {exfils.map((ex, idx) => {
        const [wx, wz] = uvToWorldXZ(ex.u, ex.v, aspect);
        const wy = sampleTerrainHeight(terrain, ex.u, ex.v, verticalExag);
        return (
          <group key={idx} position={[wx, wy, wz]}>
            <mesh position={[0, 3.5, 0]}>
              <cylinderGeometry args={[0.12, 0.45, 7, 16, 1, true]} />
              <meshBasicMaterial
                color="#2dd4bf"
                transparent
                opacity={0.45}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <Text
              position={[0, 7.6, 0]}
              fontSize={1.35}
              color="#2dd4bf"
              anchorX="center"
              anchorY="bottom"
              outlineWidth={0.08}
              outlineColor="#07090c"
            >
              {`INFERRED ENDPOINT (${ex.count})`}
            </Text>
          </group>
        );
      })}
    </group>
  );
};
