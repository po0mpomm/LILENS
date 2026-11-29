import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { getPlayerDeathTime, positionAtTime3D } from '../lib/interp';
import { MapInfo, MatchData, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ, yNormToWorldY } from './coord3D';

interface Trajectories3DProps {
  match: MatchData | null;
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  playbackT: number;
  showHumans: boolean;
  showBots: boolean;
  showGhost: boolean;
  selectedPlayerUid: string | null;
  hideSelectedAvatar?: boolean;
  verticalExag?: number;
  onSelectPlayer?: (uid: string) => void;
}

const HUMAN_COLOR = '#2dd4bf';
const BOT_COLOR = '#f59e0b';

export const Trajectories3D: React.FC<Trajectories3DProps> = ({
  match,
  mapInfo,
  terrain,
  playbackT,
  showHumans,
  showBots,
  showGhost,
  selectedPlayerUid,
  hideSelectedAvatar = false,
  verticalExag = 1.6,
  onSelectPlayer,
}) => {
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);

  const visiblePlayers = useMemo(() => {
    if (!match) return [];
    return match.players.filter((p) => (p.bot ? showBots : showHumans));
  }, [match, showHumans, showBots]);

  // Precompute full 3D world-space paths per player
  const playerPaths = useMemo(() => {
    return visiblePlayers.map((p) => {
      const deathT = getPlayerDeathTime(p);
      const pts: [number, number, number][] = p.path.map((pt) => {
        const [wx, wz] = uvToWorldXZ(pt[1], pt[2], aspect);
        const wy =
          pt[3] !== undefined
            ? yNormToWorldY(pt[3], verticalExag)
            : sampleTerrainHeight(terrain, pt[1], pt[2], verticalExag);
        return [wx, wy + 0.35, wz];
      });
      return { player: p, deathT, pts };
    });
  }, [visiblePlayers, aspect, terrain, verticalExag]);

  return (
    <group>
      {playerPaths.map(({ player, deathT, pts }) => {
        if (pts.length < 2) return null;
        const effectiveT = Math.min(playbackT, deathT);
        const isDead = playbackT >= deathT;
        const isSelected = selectedPlayerUid === player.uid;
        const color = player.bot ? BOT_COLOR : HUMAN_COLOR;

        // Slice active trail up to effectiveT
        const activePts: [number, number, number][] = [];
        for (let i = 0; i < player.path.length; i++) {
          if (player.path[i][0] <= effectiveT) {
            activePts.push(pts[i]);
          } else {
            break;
          }
        }

        const pos3d = positionAtTime3D(player.path, effectiveT);
        let headPos: [number, number, number] | null = null;
        if (pos3d) {
          const [wx, wz] = uvToWorldXZ(pos3d[0], pos3d[1], aspect);
          const wy =
            pos3d[2] > 0
              ? yNormToWorldY(pos3d[2], verticalExag)
              : sampleTerrainHeight(terrain, pos3d[0], pos3d[1], verticalExag);
          headPos = [wx, wy + 0.35, wz];
          if (activePts.length > 0) activePts.push(headPos);
        }

        return (
          <group key={player.uid}>
            {/* Full ghost trail */}
            {showGhost && pts.length >= 2 && (
              <Line
                points={pts}
                color={color}
                lineWidth={1.2}
                transparent
                opacity={0.2}
                dashed
                dashScale={2}
                dashSize={0.8}
                gapSize={0.6}
              />
            )}

            {/* Active glowing animated trail */}
            {activePts.length >= 2 && (
              <AnimatedTrail
                points={activePts}
                color={isSelected ? '#d1ff00' : color}
                lineWidth={isSelected ? 3.2 : player.bot ? 1.8 : 2.5}
              />
            )}

            {/* 3D Tactical Actor Beacon (hidden for active FPP camera owner so view is clear) */}
            {headPos && !(hideSelectedAvatar && isSelected) && (
              <group
                position={headPos}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlayer?.(player.uid);
                }}
              >
                <mesh position={[0, 0.75, 0]}>
                  <coneGeometry args={[isSelected ? 0.65 : 0.45, 1.4, 6]} />
                  <meshStandardMaterial
                    color={isDead ? '#ef4444' : isSelected ? '#d1ff00' : color}
                    emissive={isDead ? '#ef4444' : isSelected ? '#d1ff00' : color}
                    emissiveIntensity={isSelected ? 2.2 : 1.4}
                    toneMapped={false}
                  />
                </mesh>

                {/* Ground pulse ring */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.15, 0]}>
                  <ringGeometry args={[0.55, 0.85, 24]} />
                  <meshBasicMaterial
                    color={isDead ? '#ef4444' : isSelected ? '#d1ff00' : color}
                    transparent
                    opacity={0.85}
                    side={THREE.DoubleSide}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
};

const AnimatedTrail: React.FC<{
  points: [number, number, number][];
  color: string;
  lineWidth: number;
}> = ({ points, color, lineWidth }) => {
  const matRef = useRef<{ dashOffset?: number } | null>(null);

  useFrame((_, delta) => {
    if (matRef.current && typeof matRef.current.dashOffset === 'number') {
      matRef.current.dashOffset -= delta * 2.5;
    }
  });

  return (
    <Line
      ref={matRef as never}
      points={points}
      color={color}
      lineWidth={lineWidth}
      dashed
      dashScale={1.5}
      dashSize={1.8}
      gapSize={0.5}
      toneMapped={false}
    />
  );
};
