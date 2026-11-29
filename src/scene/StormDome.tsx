import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { MapInfo } from '../types';
import { uvToWorldXZ } from './coord3D';

interface StormDomeProps {
  mapInfo: MapInfo;
  visible: boolean;
  /** Normalized UV center of the safe/storm ring (defaults to arena center 0.5, 0.5) */
  centerUv?: [number, number];
  /** Radius in world units (defaults to 44) */
  radius?: number;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - abs(dot(vNormal, viewDir)), 1.6);

    // Animated horizontal energy scanlines + hex/grid ripple
    float scan = 0.5 + 0.5 * sin(vUv.y * 90.0 - uTime * 3.4);
    float band = smoothstep(0.7, 1.0, sin(vUv.y * 14.0 + uTime * 1.2));
    float fadeTop = smoothstep(1.0, 0.2, vUv.y);
    float fadeBot = smoothstep(0.0, 0.08, vUv.y);

    float alpha = (0.14 + fresnel * 0.45 + scan * 0.08 + band * 0.14) * fadeTop * fadeBot;
    vec3 col = uColor * (1.25 + band * 0.9);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
  }
`;

/**
 * Extraction-shooter animated 3D Storm Barrier wall with Fresnel glow and
 * downward energy scanlines.
 */
export const StormDome: React.FC<StormDomeProps> = ({
  mapInfo,
  visible,
  centerUv = [0.5, 0.5],
  radius = 45,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);
  const [wx, wz] = uvToWorldXZ(centerUv[0], centerUv[1], aspect);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#c084fc') },
    }),
    []
  );

  useFrame((_, delta) => {
    if (matRef.current && visible) {
      matRef.current.uniforms.uTime.value += delta;
    }
  });

  if (!visible) return null;

  return (
    <mesh position={[wx, 11, wz]}>
      <cylinderGeometry args={[radius, radius, 26, 72, 1, true]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};
