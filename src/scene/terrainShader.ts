import * as THREE from 'three';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';

export interface TerrainShaderUniforms {
  uMinimapTex: { value: THREE.Texture | null };
  uHeatmapTex: { value: THREE.Texture | null };
  uHeatmapTexB: { value: THREE.Texture | null };
  uHeatmapOpacity: { value: number };
  uSplitEnabled: { value: number };
  uSplitU: { value: number };
  uNightMode: { value: number };
  uMapDim: { value: number };
  uShowContours: { value: number };
  uShowGrid: { value: number };
  uCoverageMode: { value: number };
  uContourStep: { value: number };
  uTime: { value: number };
}

const VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uMinimapTex;
  varying vec2 vTerrainUv;
  varying float vWorldY;
  varying float vSlope;

  void main() {
    vTerrainUv = uv;
    // Subtle micro-relief from minimap luminance so buildings/ridges/roads catch real 3D shadows
    vec4 mTex = texture2D(uMinimapTex, uv);
    float lum = dot(mTex.rgb, vec3(0.299, 0.587, 0.114));
    float isPlayable = smoothstep(0.02, 0.09, lum);
    float microLift = isPlayable * (lum - 0.18) * 0.95;

    vec3 displaced = position + vec3(0.0, microLift, 0.0);
    csm_Position = displaced;

    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldY = wp.y;
    vSlope = 1.0 - clamp(abs(normal.y), 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMinimapTex;
  uniform sampler2D uHeatmapTex;
  uniform sampler2D uHeatmapTexB;
  uniform float uHeatmapOpacity;
  uniform float uSplitEnabled;
  uniform float uSplitU;
  uniform float uNightMode;
  uniform float uMapDim;
  uniform float uShowContours;
  uniform float uShowGrid;
  uniform float uCoverageMode;
  uniform float uContourStep;
  uniform float uTime;

  varying vec2 vTerrainUv;
  varying float vWorldY;
  varying float vSlope;

  void main() {
    vec4 mapCol = texture2D(uMinimapTex, vTerrainUv);
    float lum = dot(mapCol.rgb, vec3(0.299, 0.587, 0.114));

    // Detect water pixels (blue/teal dominance, e.g. Lockdown bay & Ambrose river)
    float blueDom = mapCol.b - max(mapCol.r, mapCol.g * 0.92);
    float isWater = smoothstep(0.03, 0.12, blueDom) * smoothstep(0.12, 0.35, mapCol.b);
    float isVoid = 1.0 - smoothstep(0.015, 0.06, lum);

    // Richer, contrast-graded terrain albedo
    vec3 baseCol = pow(max(mapCol.rgb, vec3(0.0)), vec3(0.94)) * (1.08 - uMapDim * 0.72);

    // Slope-based cliff/rock stratification + subtle crevice ambient occlusion
    vec3 cliffRock = vec3(0.15, 0.16, 0.19);
    float rockMask = smoothstep(0.14, 0.55, vSlope) * (1.0 - isWater);
    baseCol = mix(baseCol, cliffRock, rockMask * 0.58);
    float ao = 1.0 - smoothstep(0.22, 0.72, vSlope) * 0.24 * (1.0 - isWater);
    baseCol *= ao;

    // Procedural animated water surface with ripples & deep-water tint
    if (isWater > 0.05) {
      float wave1 = sin(vTerrainUv.x * 160.0 + uTime * 1.4) * cos(vTerrainUv.y * 140.0 - uTime * 1.1);
      float wave2 = sin((vTerrainUv.x + vTerrainUv.y) * 240.0 - uTime * 2.1);
      float ripple = (wave1 + wave2 * 0.5) * 0.04;
      vec3 deepWater = vec3(0.04, 0.16, 0.22) + vec3(0.02, 0.05, 0.07) * ripple * 8.0;
      baseCol = mix(baseCol, deepWater, isWater * 0.65);
    }

    // Clean void matte black outside playable map border (prevents grey slab reflection)
    baseCol = mix(baseCol, vec3(0.008, 0.01, 0.015), isVoid);
    if (uNightMode > 0.5) {
      float nLum = dot(baseCol, vec3(0.299, 0.587, 0.114));
      baseCol = mix(baseCol * 0.42, vec3(nLum * 0.28, nLum * 0.52, nLum * 0.48), 0.65);
    }

    // Topographic contour lines (anti-aliased via fwidth) — skip water & void
    if (uShowContours > 0.5) {
      float h = vWorldY / max(0.05, uContourStep);
      float fw = max(fwidth(h), 0.001);
      float line = 1.0 - smoothstep(0.0, fw * 1.35, abs(fract(h - 0.5) - 0.5));
      float major = 1.0 - smoothstep(0.0, fw * 1.75, abs(fract(h * 0.2 - 0.5) - 0.5));
      float landMask = (1.0 - isWater * 0.85) * (1.0 - isVoid);
      baseCol = mix(baseCol, vec3(0.18, 0.83, 0.75), (line * 0.16 + major * 0.28) * landMask);
    }

    // 8x8 Tactical Sector Grid (A1-H8)
    if (uShowGrid > 0.5) {
      vec2 gUv = vTerrainUv * 8.0;
      vec2 gf = fwidth(gUv);
      vec2 grid = 1.0 - smoothstep(vec2(0.0), gf * 1.35, abs(fract(gUv - 0.5) - 0.5));
      float gLine = max(grid.x, grid.y);
      baseCol = mix(baseCol, vec3(0.88, 0.91, 0.94), gLine * 0.16);
    }

    // Ground-projected KDE heatmap, Split-Screen Comparison Lens, or Coverage
    vec4 heatA = texture2D(uHeatmapTex, vTerrainUv);
    vec4 heatB = texture2D(uHeatmapTexB, vTerrainUv);
    vec4 heat = uSplitEnabled > 0.5 && vTerrainUv.x >= uSplitU ? heatB : heatA;
    vec3 emissiveAdd = vec3(0.0);

    if (uCoverageMode > 0.5) {
      float visited = smoothstep(0.01, 0.08, heat.a);
      vec3 deadZoneCol = vec3(0.11, 0.45, 0.52);
      baseCol = mix(mix(baseCol, deadZoneCol, 0.48 * (1.0 - isVoid)), baseCol * 0.75, visited);
    } else if (uHeatmapOpacity > 0.001 && heat.a > 0.001) {
      float a = clamp(heat.a * uHeatmapOpacity, 0.0, 0.78);
      baseCol = mix(baseCol, heat.rgb, a * 0.72);
      emissiveAdd = heat.rgb * a * 0.35;
    }

    // Glowing Acid Volt Split-Lens laser seam across the 3D terrain
    if (uSplitEnabled > 0.5) {
      float seam = 1.0 - smoothstep(0.0, 0.0038, abs(vTerrainUv.x - uSplitU));
      baseCol = mix(baseCol, vec3(0.82, 1.0, 0.0), seam);
      emissiveAdd += vec3(0.82, 1.0, 0.0) * seam * 1.4;
    }

    csm_DiffuseColor = vec4(baseCol, 1.0);
    csm_Emissive = emissiveAdd * (1.0 - isVoid);
    csm_Roughness = mix(mix(mix(0.76, 0.94, smoothstep(0.15, 0.6, vSlope)), 0.08, isWater), 1.0, isVoid);
    csm_Metalness = mix(mix(0.06, 0.38, isWater), 0.0, isVoid);
  }
`;

export function createTerrainMaterial(
  normalMap: THREE.Texture,
  roughnessMap: THREE.Texture,
  uniforms: TerrainShaderUniforms
): CustomShaderMaterial {
  return new CustomShaderMaterial({
    baseMaterial: THREE.MeshStandardMaterial,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap,
    metalness: 0.08,
    roughness: 0.82,
  });
}
