# Architecture — LILA BLACK 3D + 2D Telemetry Platform

## 1. Stack & Rationale
- **Offline ETL ([`scripts/preprocess.py`](scripts/preprocess.py)):** Python (`pandas`, `pyarrow`, `Pillow`, `numpy`) auto-discovers day folders (`^[A-Za-z]+_\d+$`), parses map configs from the dataset `README.md`, resolves telemetry anomalies, projects coordinates, and emits **`6.64 MB`** of self-describing JSON + WebP assets in `public/` (verified by [`scripts/validate.py`](scripts/validate.py)).
- **Unified Frontend (`src/`):** React 19 + Strict TypeScript unifying a **3D PBR Terrain World** (`Three.js`, `@react-three/fiber`, `three-custom-shader-material`, `three-mesh-bvh`, with a `WebGLErrorBoundary` 2D fallback) and a **2D Orthographic Canvas** (`CanvasView.tsx`) under a persistent **Diegetic Visor HUD**, plus browser-side `.nakama-0` Parquet ingestion via `hyparquet`.

## 2. Data Flow (Parquet → Screen)
```text
Raw .nakama-0 Parquet (1,243 files · 89,104 rows) ──▶ scripts/preprocess.py
  ├─ index.json        (maps + scale/origin/yBounds, days, 796 match summaries)
  ├─ terrain/<map>     (256×256 elevation grids via anchored harmonic diffusion)
  ├─ matches/<id>      (lazy-loaded [t, u, v, yNorm] paths & events, ≤24 KB)
  ├─ aggregate/        (non-position 3D/2D events for Explore & Zone queries)
  └─ heatmaps/         (sparse 128×128 + 30s-bucketed spatial grids)
         │
         ▼  Unified Visor HUD (2D ↔ 3D) + Browser Dropzone (hyparquet)
  ├─ 3D WorldCanvas: 256×256 TerrainMesh + InstancedMesh Hex Columns + BVH Sightline
  └─ 2D CanvasView:  WebP Minimap + O(W·H) Separable KDE + PackedHilbertRTree
```

## 3. Coordinate & Elevation Mapping
Every `(x, y, z)` sample maps dynamically from `index.json` (`{ w, h, scale, originX, originZ, yMin, yMax }`) with zero hardcoded constants:
- `u = (x - originX) / scale` (`[0, 1]` West → East), `v = (z - originZ) / scale` (`[0, 1]` South → North)
- `yNorm = (y - yMin) / scale` (`AmbroseValley 100.0–152.2u`, `GrandRift 8.6–41.7u`, `Lockdown 33.0–63.7u`)
- **3D ([`coord3D.ts`](src/scene/coord3D.ts)):** `[u, v]` maps to `[-halfW, +halfW] × [+halfH, -halfH]` preserving `GrandRift`'s `2048×2046` aspect; vertices displace by `height * 100 * verticalExag`.
- **2D ([`mapping.ts`](src/lib/mapping.ts)):** `sx = baseX + panX + u * drawnW * zoom`, `sy = baseY + panY + (1 - v) * drawnH * zoom` (canonical `AmbroseValley` `(-301.45, -355.55)` at `1024×1024` → `(78, 890)` px).

## 4. Assumptions & Data Anomalies Handled
1. **Timestamps:** `ts` is typed `timestamp[ms]`, yet stored integers (`1,770,681,535`–`1,771,081,300`) are **epoch seconds** (5-unit position cadence → 5s, not 5ms). Auto-detected via `median < 1e11` (`13s–890s`, median `382s`).
2. **Bots:** Classified via `user_id` regex `^\d+$` (`245` humans, `94` bots); `3` numeric IDs (`1379`, `1402`, `1429`) emitting `636` `Position` rows remain bots.
3. **Duplicates (`D-DUP`):** `1,505` exact duplicates flagged; `210` redundant position copies collapsed losslessly; discrete copies retained with `dup=1` and hidden by default.
4. **Cross-Folder Duplicate:** `cfa03e9f...nakama-0` appears identically (`88` rows) in `February_10` and `February_11`; assigned deterministically to majority day `2026-02-11` (`271` vs `88` rows).
5. **Terrain Approximation:** `256×256` heightfields are reconstructed from player `y` telemetry (macro terrain relief only; unmodeled buildings/walls are excluded from BVH Sightline/LOS).

## 5. Major Tradeoffs
| Decision | Chosen Approach | Alternative | Rationale |
|---|---|---|---|
| **Data Serving** | Static CDN store (`6.64 MB`) + `hyparquet` dropzone | FastAPI + Postgres | Zero server cost/cold starts for 796 matches while supporting live raw `.nakama-0` inspection |
| **3D Terrain** | Telemetry `256×256` harmonic heightfield + PBR shader | Flat minimap OR external DEM | Reconstructs real macro-elevation relief directly from telemetry with zero unbundled 3D assets |
| **3D Columns** | Native `InstancedMesh` hex prisms + `CustomShaderMaterial` | `deck.gl` / additive boxes | Avoids neon over-brightening and heavy GIS dependencies; 1 draw call for `1,400` pickable bars |
| **Spatial & UI DSAs** | `PackedHilbertRTree` + `O(W·H)` KDE + `VirtualList` | Linear scan / `react-window` | Unifies `O(log N + k)` range/K-NN across 15k+ 2D markers and 3D hover/zone/LOS queries with zero extra deps |
| **Dual View** | Persistent Visor HUD cross-fading `3D` ↔ `2D` (`frameloop` pause) | 2D-only OR separate pages | Extraction shooters depend on vertical relief & ridge occlusion hidden on flat minimaps; `2D` preserves flat pixel accuracy and `WebGLErrorBoundary` prevents GPU lock-out |
