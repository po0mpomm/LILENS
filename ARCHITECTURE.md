# Architecture — LILA BLACK Player Journey Visualizer

## 1. System Overview & Stack Choice

Built as a **zero-hardcode, zero-backend static web application** backed by an invariant-driven Python preprocessing pipeline:
- **Preprocessing (`scripts/preprocess.py`):** Python (`pandas`, `pyarrow`, `Pillow`, `numpy`) dynamically discovers day folders (`^[A-Za-z]+_\d+$`), parses map coordinate configs directly from `README.md`, auto-discovers minimap images, resolves telemetry anomalies, projects coordinates to `[0, 1]` UV space, and emits self-describing static JSON + WebP assets (`4.38 MB` total in `public/`).
- **Frontend (`src/`):** React 19 + TypeScript + Full-Bleed Dual-Layer HTML5 Canvas 2D (`2D Ortho` & `2.5D Isometric`) inside a floating frosted-glass Spatial HUD, powered by custom zero-allocation DSA primitives (`PackedHilbertRTree`, `ClusterIndex`, `GaussianKDE`, `BinaryTimeline`, `VirtualList`).

## 2. Data Flow & DSA Pipeline (Parquet → Screen)

```text
Raw .nakama-0 Parquet + Minimaps + README.md (auto-discovered)
   │
   ▼  scripts/preprocess.py (zero hardcoded counts/maps/dates)
   ├─ Decode UTF-8 `event` bytes → event vocabulary
   ├─ Infer `ts` unit (epoch seconds vs ms) → normalize `t = ts - min(ts)` per match
   ├─ Derive ISO date per folder from UTC median timestamp + dynamic partial-day flagging
   ├─ Flag bots (`^\d+$` on `user_id`), flag exact duplicates (D-DUP)
   ├─ Project (x, z) → UV [0, 1] (y ignored), resize minimaps to WebP (aspect preserved)
   ▼
Static Self-Describing Assets in public/ (4.38 MB)
   ├─ data/index.json                  (maps + scale/origin, dynamic days, 796 match summaries)
   ├─ data/matches/<match_id>.json     (lazy-loaded per-match trajectories & events)
   ├─ data/aggregate/<map>_<day>.json  (non-position events for Explore mode)
   └─ data/heatmaps/<map>_<day>.json   (sparse 128×128 + 30s-bucketed spatial grids)
   │
   ▼  Browser Rendering Engine (Dual-Canvas + DSA, 2D & 2.5D Isometric)
   ├─ bgCanvas (cached): Minimap + O(W·H) 3-Pass Separable Gaussian KDE Heatmap
   └─ fgCanvas (interactive):
        ├─ Explore: PackedHilbertRTree range() culling O(log N + k) → Non-Overlapping Greedy Clustering
        ├─ Match: Ramer-Douglas-Peucker path simplification + O(log N) Binary Search playback
        └─ Tools: MinHeap K-NN hover O(log N), POI Zone Box Analyzer, Distance Ruler, PiP Overview
```

## 3. Core Data Structures & Algorithms

| Component | Algorithm / Data Structure | Complexity | Why Chosen |
|---|---|---|---|
| **Spatial Index** (`PackedHilbertRTree`) | Flatbush-style Static Packed Hilbert R-Tree in contiguous `Float32Array` + `Uint32Array`, `MinHeap` branch-and-bound | Build $O(N \log N)$, Range $O(\log N + k)$, K-NN $O(\log N)$ | Zero per-frame index rebuilds and zero GC churn across 15,000+ events |
| **Explore Clustering** (`ClusterIndex`) | Spatial hash + greedy multi-pass radius merge (`>= 48px` spacing) over R-Tree culled items | $O(V)$ culling + centroid merge | Eliminates overlapping cluster circles so map POIs stay legible at `1×` zoom; unpacks cleanly on click |
| **Heatmap KDE** (`GaussianKDE`) | 3-pass separable sliding-window box blur (Kutskir Gaussian approximation) + 256-LUT | $O(W \cdot H)$ independent of $\sigma$ | Constant-time smooth density estimation (~1–2 ms) with zero gradient objects |
| **Playback & Paths** (`BinaryTimeline`) | `upperBound` / `lowerBound` binary search + iterative Ramer-Douglas-Peucker | $O(\log P)$ lookup, $O(P)$ decimation | Instant timeline scrubbing, $O(\log E)$ combat feed sync, fewer draw calls |
| **Match List** (`VirtualList`) | Windowed scroll virtualization via `ResizeObserver` | $O(1)$ DOM nodes | Constant ~14 DOM rows regardless of match catalog growth |

## 4. Coordinate Mapping & Non-Square Handling

World `(x, z)` coordinates project into `[0, 1]` UV space (`u = (x - origin_x) / scale`, `v = (z - origin_z) / scale`) during preprocessing (`y` elevation is unused). `index.json` publishes `{ w, h, scale, originX, originZ }` for every discovered map (`GrandRift` is `2048 × 2046`, preserving its non-square `2160 × 2158` ratio). At render time:

```text
screen_x = baseX + panX + u * drawnW * zoom
screen_y = baseY + panY + (1 - v) * drawnH * zoom   // Y-flip: canvas top = v=1
```

Canonical check (`AmbroseValley`, `x = -301.45, z = -355.55` on `1024×1024`): `u = 0.0762`, `v = 0.1305` → `(78, 890)` px. All `89,104` telemetry rows fall within `[0, 1]`.

## 5. Assumptions & Data Anomalies Handled

1. **Timestamp Units (Epoch Seconds vs. README):** Raw `ts` integers (`1,770,681,535`–`1,771,081,300`) decode to `1970-01-21` as ms but match `2026-02-10`–`2026-02-14` when read as **epoch seconds** (`13s–890s` matches, `median 382s`).
2. **Bot Identification (`user_id` vs. Event Name):** Classified via `^\d+$` (`245` humans, `94` bots); `3` numeric IDs (`1379`, `1402`, `1429`) emit `636` `Position` rows across `17` matches and remain bots.
3. **Duplicate Policy (D-DUP):** `1,505` exact duplicates flagged; `210` `Position`/`BotPosition` copies collapsed losslessly, discrete copies (`Loot`, kills, deaths) kept with `dup=1` and hidden by default.
4. **File Discrepancy (`1,243` vs. `1,242`) & Multi-Day Match:** `cfa03e9f..._ac049b28...nakama-0` appears identically (`88` rows) in `February_10` and `February_11`; match is assigned to majority day `2026-02-11` (`271` vs `88` rows).
5. **PvP Scarcity:** Only `3` `Kill` / `3` `Killed` pairs exist (same `user_id` holds both); `99.8%` of combat is PvE (`2,415 BotKill`, `700 BotKilled`).

## 6. Major Tradeoffs

| Decision | Chosen Approach | Alternative | Rationale |
|---|---|---|---|
| Data Serving | Self-describing static JSONs + lazy per-match fetch | FastAPI + DB / monolithic JSON | Zero backend failure points, `4.38 MB` total, Explore loads zero match files |
| Rendering | Dual-Canvas 2D + `PackedHilbertRTree` + `GaussianKDE` | Leaflet / SVG / D3 | Handles tens of thousands of points & 60 fps playback without DOM/CRS overhead |
| Coordinates | Normalized `[0, 1]` UV + `scale/origin` metadata in `index.json` | Hardcoded JS map configs / pixels | Zero front-end hardcoding; works with any map or resized WebP |
| Exploration | Zoom-adaptive clustering + phase window filter + distance ruler | Raw unculled scatter plot | Keeps `1×` overview readable while letting designers unpack or measure any POI |
