import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';
import { MapInfo, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ } from './coord3D';

export interface PillarHoverInfo {
  u: number;
  v: number;
  intensity: number;
  rawY: number;
  wx: number;
  wy: number;
  wz: number;
}

interface VolumetricHeatmapProps {
  gridNorm: Float32Array | null;
  layerColor: THREE.Color | null;
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  opacity: number;
  visible: boolean;
  interactive?: boolean;
  verticalExag?: number;
  onHoverPillar?: (info: PillarHoverInfo | null) => void;
  onClickPillar?: (info: PillarHoverInfo) => void;
}

const GRID = 128;
const MAX_PILLARS = 1400;

const COLUMN_VERT = /* glsl */ `
  varying float vLocalY;
  varying vec3 vLocalNormal;

  void main() {
    vLocalY = position.y;
    vLocalNormal = normal;
  }
`;

const COLUMN_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying float vLocalY;
  varying vec3 vLocalNormal;

  void main() {
    // deck.gl / three-globe inspired vertical gradient + distinct top cap
    float grad = smoothstep(0.0, 0.85, vLocalY);
    float isCap = step(0.85, vLocalNormal.y);
    float topRim = smoothstep(0.94, 1.0, vLocalY);

    // Subtle precision telemetry tick lines along the column height
    float ticks = 0.94 + 0.06 * smoothstep(0.4, 0.8, sin(vLocalY * 42.0));

    vec3 baseCol = csm_DiffuseColor.rgb;
    vec3 shaded = mix(baseCol * 0.24, baseCol * 1.05, grad) * ticks;
    shaded = mix(shaded, baseCol * 1.35 + vec3(0.08), isCap * 0.65);

    // Crisp HDR reading-line only at the cap & top rim (prevents neon blob washout)
    vec3 emissive = baseCol * (isCap * 0.75 + topRim * 0.65);

    csm_DiffuseColor = vec4(shaded, clamp(uOpacity * (0.68 + grad * 0.32), 0.35, 0.96));
    csm_Emissive = emissive;
  }
`;

/**
 * Renders crisp, faceted hexagonal 3D telemetry columns (deck.gl ColumnLayer +
 * three-globe hexbin pattern) with base-pivot scaling, vertical gradient,
 * bright architectural caps, and per-pillar hover/click raycasting.
 */
export const VolumetricHeatmap: React.FC<VolumetricHeatmapProps> = ({
  gridNorm,
  layerColor,
  mapInfo,
  terrain,
  opacity,
  visible,
  interactive = true,
  verticalExag = 1.6,
  onHoverPillar,
  onClickPillar,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);

  // Base-pivot hexagonal prism (y = 0..1) with negative-space margin
  const geometry = useMemo(() => {
    const geom = new THREE.CylinderGeometry(0.4, 0.44, 1, 6, 1, false);
    geom.translate(0, 0.5, 0);
    return geom;
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const uniforms = useMemo(
    () => ({
      uOpacity: { value: 0.88 },
    }),
    []
  );

  useEffect(() => {
    uniforms.uOpacity.value = Math.max(0.45, Math.min(0.95, opacity * 1.1));
  }, [uniforms, opacity]);

  const material = useMemo(
    () =>
      new CustomShaderMaterial({
        baseMaterial: THREE.MeshStandardMaterial,
        vertexShader: COLUMN_VERT,
        fragmentShader: COLUMN_FRAG,
        uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
        flatShading: true,
        roughness: 0.34,
        metalness: 0.18,
        transparent: true,
        depthWrite: true,
      }),
    [uniforms]
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  const cells = useMemo(() => {
    if (!visible || !gridNorm) return [];
    const list: {
      idx: number;
      val: number;
      u: number;
      v: number;
      wx: number;
      wy: number;
      wz: number;
      rawY: number;
    }[] = [];
    const yMin = mapInfo.yMin ?? 0;

    for (let i = 0; i < gridNorm.length; i++) {
      if (gridNorm[i] > 0.14) {
        const row = Math.floor(i / GRID);
        const colIdx = i % GRID;
        const u = (colIdx + 0.5) / GRID;
        const v = 1 - (row + 0.5) / GRID;
        const [wx, wz] = uvToWorldXZ(u, v, aspect);
        const wy = sampleTerrainHeight(terrain, u, v, verticalExag);
        const rawY = yMin + (wy / (100 * verticalExag)) * mapInfo.scale;
        list.push({ idx: i, val: gridNorm[i], u, v, wx, wy, wz, rawY });
      }
    }
    list.sort((a, b) => b.val - a.val);
    return list.slice(0, MAX_PILLARS);
  }, [gridNorm, visible, aspect, terrain, verticalExag, mapInfo.yMin, mapInfo.scale]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const baseColor = layerColor ?? new THREE.Color('#2dd4bf');

    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const h = 0.65 + Math.pow(c.val, 1.35) * 10.5;
      const wScale = hoveredIdx === i ? 0.72 : 0.56;

      // Base-pivot geometry sits directly on terrain surface (wy) and grows upward by h
      dummy.position.set(c.wx, c.wy, c.wz);
      dummy.scale.set(wScale, h, wScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (hoveredIdx === i) {
        col.set('#d1ff00').multiplyScalar(1.25);
      } else {
        col.copy(baseColor).multiplyScalar(0.7 + c.val * 0.55);
      }
      mesh.setColorAt(i, col);
    }

    mesh.count = cells.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
  }, [cells, layerColor, hoveredIdx]);

  if (!visible || cells.length === 0) return null;

  const toInfo = (id: number | undefined): PillarHoverInfo | null => {
    if (id === undefined || id < 0 || id >= cells.length) return null;
    const c = cells[id];
    return {
      u: c.u,
      v: c.v,
      intensity: c.val,
      rawY: c.rawY,
      wx: c.wx,
      wy: c.wy,
      wz: c.wz,
    };
  };

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, MAX_PILLARS]}
      frustumCulled={false}
      raycast={interactive ? THREE.InstancedMesh.prototype.raycast : () => null}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (!interactive) return;
        e.stopPropagation();
        const id = e.instanceId;
        document.body.style.cursor = id !== undefined ? 'pointer' : 'auto';
        setHoveredIdx(id ?? null);
        onHoverPillar?.(toInfo(id));
      }}
      onPointerOut={() => {
        if (!interactive) return;
        document.body.style.cursor = 'auto';
        setHoveredIdx(null);
        onHoverPillar?.(null);
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!interactive) return;
        e.stopPropagation();
        const info = toInfo(e.instanceId);
        if (info) onClickPillar?.(info);
      }}
    />
  );
};
