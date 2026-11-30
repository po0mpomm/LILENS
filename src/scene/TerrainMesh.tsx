import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import { MapInfo, TerrainData } from '../types';
import { WORLD_SIZE, worldXZToUv } from './coord3D';
import { getTerrainPBRMaps } from './pbrTextures';
import { createTerrainMaterial, TerrainShaderUniforms } from './terrainShader';

// Patch Three.js prototype once for BVH-accelerated terrain raycasting
(THREE.BufferGeometry.prototype as unknown as { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree =
  computeBoundsTree;
(THREE.BufferGeometry.prototype as unknown as { disposeBoundsTree: typeof disposeBoundsTree }).disposeBoundsTree =
  disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export interface TerrainHoverInfo {
  u: number;
  v: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  rawY: number;
}

interface TerrainMeshProps {
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  heatmapTexture: THREE.Texture | null;
  heatmapTextureB?: THREE.Texture | null;
  splitEnabled?: boolean;
  splitU?: number;
  nightMode?: boolean;
  heatmapOpacity: number;
  mapDim: number;
  showContours: boolean;
  showGrid: boolean;
  coverageMode: boolean;
  verticalExag?: number;
  onHover?: (info: TerrainHoverInfo | null) => void;
  onTerrainClick?: (info: TerrainHoverInfo) => void;
  onMeshReady?: (mesh: THREE.Mesh | null) => void;
}

export const TerrainMesh: React.FC<TerrainMeshProps> = ({
  mapInfo,
  terrain,
  heatmapTexture,
  heatmapTextureB = null,
  splitEnabled = false,
  splitU = 0.5,
  nightMode = false,
  heatmapOpacity,
  mapDim,
  showContours,
  showGrid,
  coverageMode,
  verticalExag = 1.6,
  onHover,
  onTerrainClick,
  onMeshReady,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);
  const worldW = WORLD_SIZE * (aspect >= 1 ? 1 : aspect);
  const worldH = WORLD_SIZE * (aspect >= 1 ? 1 / aspect : 1);

  const pbr = useMemo(() => getTerrainPBRMaps(), []);

  // Load official arena minimap texture
  const minimapTex = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(`/${mapInfo.image}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }, [mapInfo.image]);

  useEffect(() => {
    return () => {
      minimapTex.dispose();
    };
  }, [minimapTex]);

  // Empty 1x1 fallback texture when heatmap is off
  const emptyTex = useMemo(() => {
    const data = new Uint8Array([0, 0, 0, 0]);
    const t = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
    t.needsUpdate = true;
    return t;
  }, []);

  const uniforms = useMemo<TerrainShaderUniforms>(
    () => ({
      uMinimapTex: { value: minimapTex },
      uHeatmapTex: { value: emptyTex },
      uHeatmapTexB: { value: emptyTex },
      uHeatmapOpacity: { value: 0 },
      uSplitEnabled: { value: 0 },
      uSplitU: { value: 0.5 },
      uNightMode: { value: 0 },
      uMapDim: { value: 0.12 },
      uShowContours: { value: 1 },
      uShowGrid: { value: 0 },
      uCoverageMode: { value: 0 },
      uContourStep: { value: 1.4 },
      uTime: { value: 0 },
    }),
    [emptyTex, minimapTex]
  );

  useFrame((_, delta) => {
    uniforms.uTime.value += delta;
  });

  // Sync dynamic uniforms without recreating shader
  useEffect(() => {
    uniforms.uMinimapTex.value = minimapTex;
    uniforms.uHeatmapTex.value = heatmapTexture ?? emptyTex;
    uniforms.uHeatmapTexB.value = heatmapTextureB ?? emptyTex;
    uniforms.uSplitEnabled.value = splitEnabled ? 1 : 0;
    uniforms.uSplitU.value = splitU;
    uniforms.uNightMode.value = nightMode ? 1 : 0;
    uniforms.uHeatmapOpacity.value = heatmapOpacity;
    uniforms.uMapDim.value = mapDim;
    uniforms.uShowContours.value = showContours ? 1 : 0;
    uniforms.uShowGrid.value = showGrid ? 1 : 0;
    uniforms.uCoverageMode.value = coverageMode ? 1 : 0;
  }, [
    uniforms,
    minimapTex,
    heatmapTexture,
    heatmapTextureB,
    splitEnabled,
    splitU,
    nightMode,
    emptyTex,
    heatmapOpacity,
    mapDim,
    showContours,
    showGrid,
    coverageMode,
  ]);

  const material = useMemo(
    () => createTerrainMaterial(pbr.normalMap, pbr.roughnessMap, uniforms),
    [pbr, uniforms]
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  // Build 256x256 displaced PlaneGeometry + BVH
  const geometry = useMemo(() => {
    const segs = terrain ? terrain.gridSize - 1 : 127;
    const geom = new THREE.PlaneGeometry(worldW, worldH, segs, segs);
    geom.rotateX(-Math.PI / 2);

    if (terrain && terrain.heights.length === (segs + 1) * (segs + 1)) {
      const pos = geom.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, terrain.heights[i] * WORLD_SIZE * verticalExag);
      }
      pos.needsUpdate = true;
      geom.computeVertexNormals();
    }

    (geom as unknown as { computeBoundsTree: () => void }).computeBoundsTree();
    return geom;
  }, [terrain, worldW, worldH, verticalExag]);

  useEffect(() => {
    const mesh = meshRef.current;
    onMeshReady?.(mesh);
    return () => {
      onMeshReady?.(null);
      (geometry as unknown as { disposeBoundsTree?: () => void }).disposeBoundsTree?.();
      geometry.dispose();
    };
  }, [geometry, onMeshReady]);

  const toHoverInfo = (e: ThreeEvent<PointerEvent | MouseEvent>): TerrainHoverInfo => {
    const p = e.point;
    const [u, v] = worldXZToUv(p.x, p.z, aspect);
    const yMin = mapInfo.yMin ?? 0;
    const rawY = yMin + (p.y / (WORLD_SIZE * verticalExag)) * mapInfo.scale;
    return {
      u: Math.max(0, Math.min(1, u)),
      v: Math.max(0, Math.min(1, v)),
      worldX: p.x,
      worldY: p.y,
      worldZ: p.z,
      rawY,
    };
  };

  return (
    <group>
      <mesh
        ref={meshRef}
        geometry={geometry}
        material={material}
        receiveShadow
        castShadow
        onPointerMove={(e) => {
          if (!onHover) return;
          e.stopPropagation();
          onHover(toHoverInfo(e));
        }}
        onPointerOut={() => onHover?.(null)}
        onClick={(e) => {
          if (!onTerrainClick) return;
          e.stopPropagation();
          onTerrainClick(toHoverInfo(e));
        }}
      />

      {/* Tactical diorama plinth base + architectural edge frame */}
      <mesh position={[0, -1.25, 0]} receiveShadow>
        <boxGeometry args={[worldW + 0.8, 2.2, worldH + 0.8]} />
        <meshStandardMaterial color="#0b0e13" roughness={0.82} metalness={0.42} />
      </mesh>
      <lineSegments position={[0, -0.12, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(worldW + 0.85, 0.08, worldH + 0.85)]} />
        <lineBasicMaterial color="#2dd4bf" transparent opacity={0.38} />
      </lineSegments>
      <gridHelper
        args={[Math.max(worldW, worldH) + 32, 24, '#1e293b', '#0f172a']}
        position={[0, -2.38, 0]}
      />
    </group>
  );
};
