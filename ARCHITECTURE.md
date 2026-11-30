# Architecture — LILA BLACK 3D + 2D Telemetry Platform

## 1. System Overview & Stack Choice

Built as a **zero-hardcode, zero-backend static web application** backed by an invariant-driven Python preprocessing pipeline and an optional client-side Parquet parser:

* **Preprocessing ([`scripts/preprocess.py`](scripts/preprocess.py)):** Python (`pandas`, `pyarrow`, `Pillow`, `numpy`) dynamically discovers day folders (`^[A-Za-z]+_\d+$`), parses map coordinate configs directly from the dataset `README.md`, auto-discovers minimap images, resolves telemetry anomalies, projects `(x, z)` → `[0, 1]` UV and normalized elevation `yNorm`, reconstructs `256×256` terrain heightfields, and emits self-describing static JSON + WebP assets (**`6.64 MB`** total in `public/`).
* **Unified Frontend (`src/`):** React 19 + Strict TypeScript unifying a **3D PBR Terrain World** (Three.js + `@react-three/fiber` 9 + `three-custom-shader-material` + `three-mesh-bvh` + `@react-three/postprocessing`) and a **2D Orthographic Canvas Engine** (`CanvasView.tsx` + custom typed-array DSAs) beneath a single persistent **Diegetic Visor HUD** (`src/hud/`), plus browser-side raw `.nakama-0` Parquet ingestion via `hyparquet`.

---

## 2. Data Flow & Rendering Pipeline (Parquet → 3D & 2D Screen)

```text
Raw .nakama-0 Parquet + Minimaps + README.md (1,243 files · 89,104 rows · auto-discovered)
   │
   ▼  scripts/preprocess.py (zero hardcoded maps, dates, or counts)
   ├─ Decode UTF-8 `event` bytes → event vocabulary
   ├─ Infer `ts` unit (epoch seconds vs ms) → normalize `t = ts - min(ts)` per match
   ├─ Derive ISO date per folder from UTC median timestamp + statistical partial-day detection
   ├─ Flag bots (`^\d+$` on `user_id`), collapse 210 redundant Position dups, flag 1,505 D-DUP rows
   ├─ Project (x, z) → UV [0, 1] and `yNorm = (y - yMin) / scale`
   ├─ Reconstruct 256×256 terrain heightfields via anchored 8-neighbor harmonic diffusion
   ▼
Static Self-Describing Store in public/ (6.64 MB) + Browser Dropzone (`hyparquet`)
   ├─ data/index.json                  (maps + scale/origin/yBounds, days, 796 match summaries)
   ├─ data/terrain/<map_id>.json       (256×256 elevation grids for PBR displacement & BVH)
   ├─ data/matches/<match_id>.json     (lazy-loaded per-match [t, u, v, yNorm] paths & events)
   ├─ data/aggregate/<map>_<day>.json  (non-position 3D events for Explore & Zone queries)
   └─ data/heatmaps/<map>_<day>.json   (sparse 128×128 + 30s-bucketed spatial grids)
   │
   ▼  Unified Diegetic Visor HUD (2D ↔ 3D Cross-Fade, Shared State & URL Sync)
   ├─ 3D WorldCanvas (`src/scene/`)
   │    ├─ TerrainMesh + CustomShaderMaterial: 256×256 displacement, micro-relief, PBR water,
   │    │  crevice AO, A1–H8 grid, contours, Dead-Zone coverage & Split-Lens wipe (`uSplitU`)
   │    ├─ three-mesh-bvh: 120-ray 360° Sightline Isovist (`<2ms`), ballistic LOS & Laser profile
   │    ├─ VolumetricHeatmap: Faceted hexagonal InstancedMesh spires + hover/click inspection
   │    └─ CameraRig (`camera-controls`): Orbit, smoothed FPP Replay, Director Flythrough + SwarmFlow3D
   └─ 2D CanvasView (`src/components/CanvasView.tsx` + `src/dsa/`)
        ├─ bgCanvas (cached): WebP Minimap + O(W·H) 3-Pass Separable Gaussian KDE
        └─ fgCanvas (interactive): PackedHilbertRTree range/K-NN, ≥48px ClusterIndex, RDP & PiP
```

---

## 3. Core Algorithms & Data Structures

| Module | Data Structure / Algorithm | Complexity | Purpose |
|---|---|---|---|
| **3D Terrain Shader & BVH** ([`TerrainMesh.tsx`](src/scene/TerrainMesh.tsx), [`terrainShader.ts`](src/scene/terrainShader.ts)) | `CustomShaderMaterial` (`MeshStandardMaterial`) + `three-mesh-bvh` `MeshBVH` | Build `O(V log V)` · Raycast `O(log V)` | Enables 120-ray 360° Sightline Isovists, terrain elevation cross-sections, PBR water & Split Lens in `<2ms` |
| **Volumetric Hex Columns** ([`VolumetricHeatmap.tsx`](src/scene/VolumetricHeatmap.tsx)) | Base-pivot faceted `InstancedMesh` prisms + height-gradient `CustomShaderMaterial` | `1` draw call for up to `1,400` bars | Crisp architectural pillars (`deck.gl`/`three-globe` pattern) with grounded bases, HDR caps & raycast picking |
| **Spatial Index** ([`SpatialIndex.ts`](src/dsa/SpatialIndex.ts)) | Flatbush-style Static Packed Hilbert R-Tree (`Float32Array` + `Uint32Array`) + `MinHeap` | Build `O(N log N)` · Range `O(log N + k)` · K-NN `O(log N)` | Zero-GC viewport culling & hover picking across 15,000+ events in 2D |
| **Explore Clustering** ([`ClusterIndex.ts`](src/dsa/ClusterIndex.ts)) | Spatial hash + greedy iterative radius merge (`≥ 48 px` separation) | `O(V)` bucket merge | Prevents overlapping POI capsules at `1×` zoom; unpacks smoothly on click |
| **Heatmap KDE** ([`GaussianKDE.ts`](src/dsa/GaussianKDE.ts)) | 3-pass separable sliding-window box blur (Kutskir Gaussian) + `256-LUT` | `O(W · H)` independent of $\sigma$ | Constant-time GPU `DataTexture` (3D) and `bgCanvas` (2D) density maps reactive to Phase Windows |
| **Playback & Paths** ([`BinaryTimeline.ts`](src/dsa/BinaryTimeline.ts)) | `upperBound` / `lowerBound` binary search + iterative Ramer-Douglas-Peucker | `O(log P)` seek · `O(P)` decimate | 60 fps 3D/2D interpolation, 40-match `SwarmFlow3D`, FPP eye-height tracking |
| **Match Vault** ([`VirtualList.tsx`](src/dsa/VirtualList.tsx)) | Windowed scroll virtualizer via `ResizeObserver` | `O(1)` DOM nodes | Constant ~14 DOM rows regardless of 796-match catalog growth |

---

## 4. Coordinate & Elevation Mapping (World ↔ UV ↔ 3D / 2D)

Every world-space `(x, y, z)` sample maps cleanly without hardcoded constants via `index.json` (`{ w, h, scale, originX, originZ, yMin, yMax }`):

```text
u     = (x - originX) / scale            // [0, 1] West -> East
v     = (z - originZ) / scale            // [0, 1] South -> North
yNorm = (y - yMin) / scale               // proportional world elevation above arena minimum
```

* **Observed Elevation Relief:** `AmbroseValley` (`100.00–152.21u`), `GrandRift` (`8.57–41.74u`), `Lockdown` (`33.03–63.74u`).
* **3D World Projection ([`coord3D.ts`](src/scene/coord3D.ts)):** `[u, v]` maps onto `[-halfW, +halfW] × [+halfH, -halfH]` (preserving `GrandRift`'s non-square `2048 × 2046` aspect ratio); terrain vertices displace by `height * 100 * verticalExag`.
* **2D Screen Projection ([`mapping.ts`](src/lib/mapping.ts)):** `screen_x = baseX + panX + u * drawnW * zoom`, `screen_y = baseY + panY + (1 - v) * drawnH * zoom` (exact canonical check on `AmbroseValley` `(-301.45, -355.55)` at `1024×1024` → `(78, 890)` px). All `89,104` rows pass `[0, 1]` UV assertions in [`scripts/validate.py`](scripts/validate.py).

---

## 5. Assumptions & Data Anomalies Handled

1. **Timestamp Units (Epoch Seconds vs. Type Metadata):** Parquet `ts` is typed `timestamp[ms]`, yet stored `int64` values (`1,770,681,535`–`1,771,081,300`) are **epoch seconds** (`2026-02-09`–`2026-02-14`). `preprocess.py` and `parquetDrop.ts` both auto-detect via `median < 1e11` (`13s–890s` matches, `median 382s`).
2. **Bot Identification:** Classified strictly by `user_id` regex `^\d+$` (`245` humans, `94` bots); `3` numeric IDs (`1379`, `1402`, `1429`) emitting `636` `Position` rows remain bots.
3. **Duplicate Policy (D-DUP):** `1,505` exact duplicates flagged; `210` redundant position copies collapsed losslessly; discrete events kept with `dup=1` and hidden by default.
4. **Cross-Folder Duplicate Match (`1,243` files vs `1,242` pairs):** `cfa03e9f...nakama-0` appears identically (`88` rows) in `February_10` and `February_11`; assigned deterministically to majority day `2026-02-11` (`271` vs `88` rows).
5. **PvP Scarcity:** Only `3` `Kill` / `3` `Killed` pairs exist (all same-actor anomalies); `99.8%` of combat is PvE (`2,415 BotKill`, `700 BotKilled`), making human/bot separation critical for valid sightline analysis.

---

## 6. Major Architectural Tradeoffs

| Decision | Chosen Approach | Alternative | Rationale |
|---|---|---|---|
| **Data Serving + Live Drop** | Static CDN store (`6.64 MB`) + browser `hyparquet` `.nakama-0` dropzone | FastAPI + Postgres backend | Zero server failure points or cold starts for the 796-match corpus, while still supporting instant live Parquet inspection in-browser |
| **3D Terrain Source** | Anchored harmonic diffusion `256×256` heightfield from real `y` + `CustomShaderMaterial` micro-relief | Flat minimap plane OR external DEM/mesh assets | Reconstructs genuine 3D valleys/cliffs directly from telemetry with zero unbundled 3D model files |
| **3D Columns** | Faceted hexagonal `InstancedMesh` prisms with normal depth-tested vertical gradients | Additive glowing boxes OR `deck.gl` full map engine | Prevents neon white-out over roads while rendering 1,400 interactive hover/click bars in 1 draw call |
| **LOS & Cover Analysis** | Precomputed `three-mesh-bvh` over displaced terrain (`<2ms` for 120 rays) | Unaccelerated brute-force triangle checks OR 2D flat distance | Makes interactive 360° Sniper Sightline Isovists and terrain cross-section charts responsive at 60 fps |
| **Dual View Architecture** | Unified persistent Visor HUD cross-fading `WorldCanvas` (3D) ↔ `CanvasView` (2D) | Separate pages OR 3D-only / 2D-only | Preserves active match, zone, filters, and timeline across perspectives without UI layout jumps |
| **Spatial Index &amp; Virtualizer** | Custom `PackedHilbertRTree` + `VirtualList` | Linear scan / `react-window` | Unifies `O(log N + k)` range &amp; `O(log N)` K-NN across both 15k+ 2D markers and 3D `zoneStats`/`pillarHover`/`Sightline` queries with zero dependencies or per-frame GC; `VirtualList` avoids adding `react-window` for one 46 px-row drawer |
