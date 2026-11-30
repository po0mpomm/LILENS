import React, { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { PostFX } from './PostFX';

export type LightingPreset = 'overcast' | 'golden' | 'night';

const SkyDome: React.FC<{ preset: LightingPreset }> = ({ preset }) => {
  const uniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color('#06090e') },
      uHorizonColor: { value: new THREE.Color('#131c28') },
      uBottomColor: { value: new THREE.Color('#05070a') },
    }),
    []
  );

  React.useEffect(() => {
    if (preset === 'golden') {
      uniforms.uTopColor.value.set('#0a0c16');
      uniforms.uHorizonColor.value.set('#2a1a1f');
      uniforms.uBottomColor.value.set('#080608');
    } else if (preset === 'night') {
      uniforms.uTopColor.value.set('#020408');
      uniforms.uHorizonColor.value.set('#07131a');
      uniforms.uBottomColor.value.set('#010204');
    } else {
      uniforms.uTopColor.value.set('#06090e');
      uniforms.uHorizonColor.value.set('#131c28');
      uniforms.uBottomColor.value.set('#05070a');
    }
  }, [preset, uniforms]);

  return (
    <mesh scale={[-1, 1, 1]}>
      <sphereGeometry args={[280, 32, 24]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `}
        fragmentShader={`
          uniform vec3 uTopColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uBottomColor;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col = h >= 0.0
              ? mix(uHorizonColor, uTopColor, pow(h, 0.55))
              : mix(uHorizonColor, uBottomColor, pow(-h, 0.65));
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};

interface WorldCanvasProps {
  lightingMode?: LightingPreset;
  active?: boolean;
  children?: React.ReactNode;
  onPointerMissed?: () => void;
  onFallback2D?: () => void;
}

export class WebGLErrorBoundary extends React.Component<
  { children: React.ReactNode; onFallback2D?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            background: '#07090c',
            color: '#e2e8f0',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            zIndex: 5,
          }}
        >
          <div style={{ color: '#f59e0b', fontWeight: 700 }}>
            3D WEBGL UNAVAILABLE ON THIS DEVICE
          </div>
          {this.props.onFallback2D && (
            <button type="button" className="visor-btn active" onClick={this.props.onFallback2D}>
              SWITCH TO 2D ORTHOGRAPHIC →
            </button>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Full-bleed 100vw x 100vh R3F 3D viewport with ACES Filmic tone mapping,
 * directional sun shadows, procedural overcast tactical HDR environment,
 * and selective HDR Bloom post-processing.
 */
export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  lightingMode = 'overcast',
  active = true,
  children,
  onPointerMissed,
  onFallback2D,
}) => {
  const isGolden = lightingMode === 'golden';
  const isNight = lightingMode === 'night';
  const sunPos: [number, number, number] = isGolden
    ? [92, 26, -54]
    : isNight
      ? [-40, 80, 45]
      : [70, 88, 40];
  const sunColor = isGolden ? '#ffb36b' : isNight ? '#7dd3fc' : '#fff1db';
  const sunIntensity = isGolden ? 2.85 : isNight ? 0.95 : 2.45;
  const bgHex = isGolden ? '#120d12' : isNight ? '#03060a' : '#080c12';
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        background: '#07090c',
        overflow: 'hidden',
      }}
    >
      <WebGLErrorBoundary onFallback2D={onFallback2D}>
        <Canvas
          frameloop={active ? 'always' : 'never'}
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 68, 72], fov: 45, near: 0.25, far: 600 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onPointerMissed={onPointerMissed}
      >
        <color attach="background" args={[bgHex]} />
        <fogExp2 attach="fog" args={[bgHex, isNight ? 0.003 : 0.0022]} />
        <SkyDome preset={lightingMode} />

        {/* Dynamic Atmospheric Lighting */}
        <hemisphereLight
          args={[
            isNight ? '#38bdf8' : isGolden ? '#ffd1a9' : '#b8d0eb',
            '#141820',
            isNight ? 0.35 : 0.65,
          ]}
        />
        <directionalLight
          castShadow
          position={sunPos}
          intensity={sunIntensity}
          color={sunColor}
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={10}
          shadow-camera-far={260}
          shadow-camera-left={-70}
          shadow-camera-right={70}
          shadow-camera-top={70}
          shadow-camera-bottom={-70}
          shadow-bias={-0.0005}
        />
        <directionalLight
          position={[-60, 40, -60]}
          intensity={0.45}
          color="#5eead4"
        />

        {/* Procedural HDR reflections — zero external network dependency */}
        <Environment resolution={256}>
          <group rotation={[-Math.PI / 3, 0, 1]}>
            <Lightformer
              form="rect"
              intensity={2.2}
              color="#e2e8f0"
              scale={[40, 20, 1]}
              position={[0, 30, -15]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.1}
              color="#2dd4bf"
              scale={[30, 10, 1]}
              position={[-25, 10, 15]}
              target={[0, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={0.8}
              color="#f59e0b"
              scale={[25, 10, 1]}
              position={[25, 8, 15]}
              target={[0, 0, 0]}
            />
          </group>
        </Environment>

        <Suspense fallback={null}>{children}</Suspense>

        <PostFX />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
};
