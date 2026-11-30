<div align="center">

<img src="docs/assets/hero-banner.svg" alt="LILA BLACK — 3D + 2D Spatial Telemetry Platform" width="100%" />

<br/><br/>

[![Live Demo](https://img.shields.io/badge/Live_Demo-lilens.vercel.app-d1ff00?style=for-the-badge&logo=vercel&logoColor=09090b)](https://lilens.vercel.app)
[![Vite](https://img.shields.io/badge/Vite-6.x-09090b?style=for-the-badge&logo=vite&logoColor=d1ff00)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19-09090b?style=for-the-badge&logo=react&logoColor=2dd4bf)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js_%2B_R3F-3D_PBR-09090b?style=for-the-badge&logo=threedotjs&logoColor=d1ff00)](https://r3f.docs.pmnd.rs/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-09090b?style=for-the-badge&logo=typescript&logoColor=ededec)](https://www.typescriptlang.org/)
[![Python](https://img.shields.io/badge/Python-3.10+-09090b?style=for-the-badge&logo=python&logoColor=d1ff00)](https://www.python.org/)
[![Vitest](https://img.shields.io/badge/Tests-14%2F14_Passing-09090b?style=for-the-badge&logo=vitest&logoColor=d1ff00)](#-quick-start)
[![Static Bundle](https://img.shields.io/badge/Static_Bundle-6.64_MB-09090b?style=for-the-badge&logoColor=34d399)](#-quick-start)

<br/>

**[🚀 Open Live Tool → `https://lilens.vercel.app`](https://lilens.vercel.app)**

**Cinematic 3D + 2D spatial telemetry & match-replay workstation for _LILA BLACK_ level designers and developers.**  
Transforms `1,243` raw `.nakama-0` Apache Parquet telemetry files (`89,104` rows across `796` matches and `3` arenas) into a **telemetry-grounded 3D PBR terrain world + orthographic 2D workstation** unified under a zero-clutter **Extraction-Shooter Diegetic Visor HUD**.

[Live Demo](https://lilens.vercel.app) · [3D &amp; 2D Capabilities](#-3d--2d-spatial-capabilities) · [Arena Showcase](#-arena-telemetry-showcase) · [Architecture &amp; Shaders](#-architecture--dsa-engine) · [Controls](#-interactive-control-reference) · [Insights](INSIGHTS.md) · [Quick Start](#-quick-start)

</div>

---

## 🎯 Visual Telemetry Grammar

<div align="center">
  <img src="docs/assets/markers-hud.svg" alt="Tactical Marker & Actor Legend" width="100%" />
</div>

> **High-Contrast Tactical Grammar (Shape + Hue):** Every event category maps to a dedicated 3D crystal / 2D glyph (`×` Kill · `●` Death · `⚡` Storm · `◆` Loot) and high-contrast hue, cleanly separated from Human (`Cyan / Teal`) and Bot (`Amber`) trajectories. **PvP vs. PvE (`Kill`/`BotKill`, `Killed`/`BotKilled`)** are separated in hover/click inspection cards, `BOTS`/`0H`/`2+H` Vault filters, and the `HUM / BOT` 3D Split-Lens.

---

## ⚡ 3D + 2D Spatial Capabilities

* **Telemetry-Grounded 3D PBR Terrain (`src/scene/TerrainMesh.tsx`, `terrainShader.ts`):**
  * Reconstructs `256×256` world heightfields directly from raw Parquet `y` elevation (`AmbroseValley 100–152u`, `GrandRift 8.6–41.7u`, `Lockdown 33–63.7u`) via anchored harmonic diffusion.
  * `THREE-CustomShaderMaterial` (`MeshStandardMaterial`) adds luminance micro-relief, slope-stratified cliff rock, crevice ambient occlusion, **animated glossy PBR water**, anti-aliased topographic contours, and `A1–H8` sector grids.
* **Faceted Volumetric 3D Density Columns (`src/scene/VolumetricHeatmap.tsx`):**
  * Inspired by `deck.gl` (`ColumnLayer` / `HexagonLayer`) and `three-globe` (`hexbin`) visual patterns, implemented natively via Three.js `InstancedMesh` + `CustomShaderMaterial`: base-pivot hexagonal prisms with negative-space margins, vertical height gradients, bright architectural caps, and **hover/click inspection** (`Kills · Deaths · Loot · Matches · Click to Zoom + Inspect Match`).
* **Interactive 3D Event Diamonds &amp; BVH Kill Arcs (`src/scene/EventBeacons3D.tsx`):**
  * Hover or click any Kill, Death, Storm, or Loot diamond in 3D space to inspect timestamp/actor/match details and fly directly into its Replay.
  * Parabolic ballistic killer→victim arcs run real **`three-mesh-bvh`** terrain Line-of-Sight raycasts (`CLEAR` vs `BLOCKED`).
* **3-Mode Cinematic Camera Rig (`src/scene/CameraRig.tsx`):**
  * **ORBIT:** Smooth damped 3D orbit with bottom-right `+` / `−` / `⌖` (Reset) dock and `TOP-DOWN SNAP` in `MORE ▾`.
  * **FPP (First-Person Perspective):** Exponentially damped eye-height camera riding the player's actual `(x, y, z)` replay path across the terrain with vertical combat/storm light beams.
  * **FLYTHROUGH:** Director camera gliding between key combat &amp; storm moments (`MORE ▾` → `FLYTHROUGH CAM`).
* **Unified `2D ↔ 3D` Visor HUD (`src/App.tsx`, `src/hud/`):**
  * `3D` opens by default; switching **`2D ↔ 3D`** (`2` / `3` keys) smoothly cross-fades between the 3D World and the full 2D `CanvasView` (Cluster Hotspots, 2D Gaussian KDE, Zone Box, PiP minimap, Split-Lens) underneath the **exact same persistent Visor HUD**.
* **3D Level-Design Simulation &amp; Audit Engines (`SIGHTLINE` · `STORM SIM` · `ALL MATCHES` · `AUDIT`):**
  * **360° Terrain-Relief Sightline Explorer (`src/scene/SightlineIsovist3D.tsx`):** Fires 120 BVH rays over the `256×256` telemetry heightfield (`MACRO RELIEF ONLY · NO BUILDINGS`) to estimate open-ground exposure %, shot range, and historical kills/deaths inside terrain Line-of-Sight.
  * **Interactive `STORM SIM` Sandbox (`CIRCULAR MODEL`):** Click anywhere on the 3D arena to relocate the safe-zone cylinder &amp; tune radius (`100u–450u`) with live **Storm Lives Saved (`%` mortality reduction)**; click `STORM SIM` again or `✕` to close.
  * **40-Match `ALL MATCHES` Time-Lapse (`src/scene/SwarmFlow3D.tsx`):** Animates 40 matches simultaneously (`00:00 → 13:40`) as cyan human &amp; amber bot streams flooding across the 3D terrain.
  * **Composite Telemetry Scorecard + Client-Side `.nakama-0` Dropzone (`AUDIT`):** Computes **Heuristic (`A–D`)**, **Kill Choke Gini**, **Unvisited BBox Cells `0`-Traffic %**, **Human↔Bot Correlation `r`**, **Inferred Endpoints**, and parses dropped raw `.nakama-0` Parquet files in-browser via **`hyparquet`**.
  * **Creative Storytelling &amp; Comparison Lenses:** **Split-Screen Wipe Lens (`KILLS / TRAFFIC` · `DAY A / DAY B` · `0-3M / 3M+` · `HUM / BOT`)** in both **2D and 3D**, **Terrain Elevation Cross-Section SVG** on `MEASURE`, clickable **Chronicle** timeline beats, **`OVERCAST | GOLDEN | NIGHT OPS`** lighting, **`Ctrl+K` Command Palette**, and `EXPORT PNG` / `COPY SHARE URL` in `MORE ▾`.

---

## 🎬 Live Walkthrough

<div align="center">
  <img src="docs/assets/walkthrough.gif" alt="LILA BLACK Full-Feature Walkthrough — 3D Explore, Sightline, Storm Sim, All Matches, Audit, FPP Replay & 2D Ortho" width="88%" />
  <br/>
  <sub><b>Complete Feature Tour (Live on <a href="https://lilens.vercel.app">lilens.vercel.app</a>):</b> 3D PBR Explore &amp; Volumetric Columns → 360° Terrain Sightline → Storm Sandbox → 40-Match All-Matches Replay → Audit &amp; <code>.nakama-0</code> Dropzone → FPP Match Replay &amp; Chronicle → 2D Orthographic Canvas &amp; Split-Lens.</sub>
</div>

<br/>

| Step | Feature | How to Try It Live |
|---|---|---|
| **1** | **3D PBR Explore &amp; Volumetric Columns** | Open [`lilens.vercel.app`](https://lilens.vercel.app) → hover/click any hexagonal spire to inspect `K / D / L / M` and jump into its match; switch **Kill / Death / Storm / Loot / Dead Zones** in the bottom bar. |
| **2** | **360° Terrain Sightline (`MACRO RELIEF ONLY`)** | Click **`SIGHTLINE`** in the top bar → click any ridge to compute live 120-ray BVH terrain-relief exposure %, `Avg/Max Shot Range`, and historical kills/deaths in terrain LOS. |
| **3** | **Interactive Storm Sandbox (`CIRCULAR MODEL`)** | Click **`STORM SIM`** → click anywhere on the map and drag the radius slider (`100u–450u`) to measure live **Storm Lives Saved**; click **`STORM SIM`** again to toggle off. |
| **4** | **40-Match `ALL MATCHES` Time-Lapse** | Click **`ALL MATCHES`** in the bottom bar to animate 40 matches simultaneously (`00:00 → 13:40`) as cyan human &amp; amber bot streams across the 3D terrain. |
| **5** | **Composite Scorecard &amp; `.nakama-0` Dropzone** | Click **`AUDIT`** in the top bar to view **Heuristic (`A–D`)**, Kill Gini, Unvisited BBox Cells %, Human↔Bot `r`, toggle **Inferred Endpoints**, or drop any raw `.nakama-0` Parquet file (`hyparquet`). |
| **6** | **Match Replay, FPP &amp; `MEASURE`** | Switch to **`REPLAY`**, open **`MATCHES`** (`V`) to pick any match (drawer stays open while comparing), click **`FPP`** (or an actor cone) for eye-height playback, or measure terrain LOS with **`MEASURE`**. |
| **7** | **Unified `2D ↔ 3D` + Split-Lens (`I` / `Ctrl+K`)** | Press **`2` / `3`** to cross-fade to the 2D Orthographic engine; open **`INSPECTOR`** (`I`) for **Split-Screen Wipe Lens (`KILLS / TRAFFIC`, `DAY A / DAY B`, `0-3M/3M+`, `HUM/BOT`)** in both 2D &amp; 3D; press **`Ctrl+K`** for Command Palette. |

---

## 🗺️ Arena Telemetry Showcase

Real preprocessed data rendered across all three production arenas (full quantitative breakdowns in **[INSIGHTS.md](INSIGHTS.md)**):

<table>
  <tr>
    <td width="33.3%" align="center" valign="top">
      <img src="docs/assets/preview-ambrose.png" alt="AmbroseValley Kill KDE and Paths" width="100%" />
      <br/>
      <b>AmbroseValley</b> · <code>566 matches</code> · <code>52.2u relief</code>
      <br/>
      <sub>Central river crossings concentrate <b>21.2%</b> of kills, while the far-west compound yields <b>474 loot vs. 1 kill</b>.</sub>
    </td>
    <td width="33.3%" align="center" valign="top">
      <img src="docs/assets/preview-lockdown.png" alt="Lockdown NE Storm Deaths" width="100%" />
      <br/>
      <b>Lockdown</b> · <code>171 matches</code> · <code>30.7u relief</code>
      <br/>
      <sub><b>9.94%</b> storm death rate (<b>3.31×</b> AmbroseValley) — <b>58.8%</b> trapped inside the Northeast quadrant.</sub>
    </td>
    <td width="33.3%" align="center" valign="top">
      <img src="docs/assets/preview-grandrift.png" alt="GrandRift Multi-Match Paths" width="100%" />
      <br/>
      <b>GrandRift</b> · <code>59 matches</code> · <code>33.2u relief</code>
      <br/>
      <sub><b>42.1%</b> of kills funnel into top 5 macro-sectors led by <b>Mine Pit</b> &amp; <b>Engineer's Quarters</b>.</sub>
    </td>
  </tr>
</table>

---

## 🧠 Architecture &amp; DSA Engine

```mermaid
flowchart LR
    RAW["Raw .nakama-0 Parquet\n1,243 files · 89,104 rows"] --> PY["scripts/preprocess.py\nZero-Hardcode + 256x256 Terrain"]
    PY --> JSON["Static Store (6.64 MB)\nindex + terrain + 796 matches + KDE"]
    JSON --> HUD["Unified Diegetic Visor HUD\nTopBar · Vault · Inspector · Dev HUD"]
    JSON --> R3F["3D WorldCanvas (Default)\nPBR Terrain + BVH + Hex Columns + FPP"]
    JSON --> C2D["2D CanvasView (280ms Cross-Fade)\nPackedHilbertRTree + ClusterIndex + KDE"]
    HUD <--> R3F
    HUD <--> C2D

    style RAW fill:#121216,stroke:#3c3c46,color:#ededec
    style PY fill:#121216,stroke:#FFA726,color:#ededec
    style JSON fill:#121216,stroke:#34d399,color:#ededec
    style HUD fill:#121216,stroke:#d1ff00,color:#d1ff00
    style R3F fill:#121216,stroke:#2dd4bf,color:#ededec
    style C2D fill:#121216,stroke:#00E5FF,color:#ededec
```

<details>
<summary><b>⚙️ 3D Graphics &amp; DSA Modules</b> (click to expand)</summary>

<br/>

| Module | Technology / Algorithm | Role |
|---|---|---|
| [`TerrainMesh.tsx`](src/scene/TerrainMesh.tsx) + [`terrainShader.ts`](src/scene/terrainShader.ts) | `CustomShaderMaterial` + `three-mesh-bvh` | 256×256 telemetry heightfield, PBR water, crevice AO, contours, instant BVH picking |
| [`VolumetricHeatmap.tsx`](src/scene/VolumetricHeatmap.tsx) | `InstancedMesh` + `CustomShaderMaterial` | Faceted hexagonal density columns (`deck.gl` / `three-globe` pattern) + hover/click zoom |
| [`EventBeacons3D.tsx`](src/scene/EventBeacons3D.tsx) | `InstancedMesh` + BVH LOS Raycaster | Interactive Kill/Death/Storm/Loot diamonds + parabolic ballistic sightline arcs |
| [`CameraRig.tsx`](src/scene/CameraRig.tsx) | `camera-controls` + Exponential Damping | Orbit, Zoom `+/-`, Top-Down Snap, Director Flythrough, and jitter-free FPP Replay |
| [`SpatialIndex.ts`](src/dsa/SpatialIndex.ts) | **Static Packed Hilbert R-Tree** + `MinHeap` | `O(log N + k)` 2D viewport culling &amp; K-NN picking across 15k+ markers |
| [`GaussianKDE.ts`](src/dsa/GaussianKDE.ts) | **3-Pass Separable Box Blur** + LUTs | `O(W·H)` constant-time semantic KDE powering both 3D textures and 2D heatmaps |
| [`ClusterIndex.ts`](src/dsa/ClusterIndex.ts) | **Spatial Hash + Greedy Merge** (`≥ 48 px`) | Non-overlapping 2D semantic hotspot capsules |
| [`BinaryTimeline.ts`](src/dsa/BinaryTimeline.ts) | `upperBound` + Iterative RDP | `O(log P)` 60 fps 3D/2D trajectory interpolation &amp; path simplification |

</details>

---

## 🎛️ Interactive Control Reference

<details>
<summary><b>⚡ Keyboard Shortcuts &amp; Spatial Tools</b> (click to expand)</summary>

<br/>

| Input | Action | Context |
|---|---|---|
| `2` / `3` | Smoothly cross-fade between **2D Ortho** and **3D World** | All Modes |
| `V` | Toggle **Match Vault** drawer | All Modes |
| `I` | Toggle **Tactical Inspector** drawer | All Modes |
| `Space` | Play / Pause match replay | Replay Mode |
| `Esc` | Dismiss active **Zone Box** or **Laser LOS Ruler** | All Modes |
| `Hover / Click Pillar` | Inspect local hotspot density (`K/D/L/M`) &amp; zoom in (`INSPECT MATCH`) | 3D Explore |
| `Hover / Click Diamond` | Inspect event (`Kill/Death/Storm/Loot`), timestamp &amp; jump to Replay | 3D All Modes |
| `Click Actor Cone` | Lock **FPP** first-person camera onto that player/bot | 3D Replay |

</details>

<details>
<summary><b>🧪 Resolved Telemetry Nuances &amp; Data Integrity (N1–N9)</b> (click to expand)</summary>

<br/>

* **Timestamp Units:** Parquet `ts` column is typed `timestamp[ms]`, yet stored `int64` values (`1,770,681,535`–`1,771,081,300`) are **epoch seconds**, normalized per match (`t = ts - min(ts)`) → `13s–890s` durations (`median 382s`).
* **3D Elevation (`y`):** Raw `y` ranges (`AmbroseValley 100.0–152.2`, `GrandRift 8.6–41.7`, `Lockdown 33.0–63.7`) are normalized proportionally (`(y - yMin) / scale`) and reconstructed into `256×256` terrain heightfields.
* **Bot Detection:** Classified strictly by `user_id` regex `^\d+$` (`245` humans, `94` bots).
* **Duplicate Policy (D-DUP):** `1,505` exact duplicates flagged; `210` redundant position copies collapsed losslessly; discrete copies kept with `dup=1`.
* **Non-Square Minimaps:** `GrandRift` (`2160×2158` → `2048×2046`) and all map scales/origins are parsed dynamically from `README.md` into `public/data/index.json` — **zero hardcoded map constants in frontend code**.

</details>

<details>
<summary><b>📁 Project &amp; Static Asset Layout</b> (click to expand)</summary>

<br/>

```text
LILENS/
├── scripts/
│   ├── preprocess.py        # Zero-hardcode Parquet -> 3D terrain, UV+yNorm JSON & WebP
│   ├── validate.py          # Invariant & mathematical integrity verifier
│   └── requirements.txt
├── public/                  # Preprocessed static store (6.64 MB total)
│   ├── data/
│   │   ├── index.json       # Self-describing maps, days & 796 match summaries
│   │   ├── terrain/         # 256x256 reconstructed 3D elevation heightfields
│   │   ├── matches/         # 796 lazy-loaded 3D match JSONs
│   │   ├── aggregate/       # 15 cross-match Explore event files
│   │   └── heatmaps/        # 15 sparse 128x128 + 30s timed traffic grids
│   └── maps/                # Optimized WebP minimaps (<= 2048 px)
├── src/
│   ├── scene/               # WorldCanvas, TerrainMesh, terrainShader, VolumetricHeatmap, EventBeacons3D, Trajectories3D, CameraRig, SpatialTools3D, StormDome, PostFX
│   ├── hud/                 # Unified Diegetic Visor HUD (TacticalTopBar, RaidTimelineHUD, VisorDrawer, DevTelemetryHUD)
│   ├── dsa/                 # PackedHilbertRTree, ClusterIndex, GaussianKDE, BinaryTimeline, VirtualList
│   ├── render/              # High-DPI 2D Canvas renderers
│   ├── components/          # 2D CanvasView & supporting components
│   └── lib/                 # Dynamic UV/3D mapping, interpolation, 256-stop semantic KDE LUTs, URL sync
├── tests/
│   ├── core.test.ts         # Vitest DSA, 3D coordinate & heightfield math (12 tests)
│   ├── ui.test.tsx          # React UI, Visor HUD & WebGL fallback suite (2 tests)
│   ├── test_preprocess.py   # Pytest ETL invariants & export suite (1 test)
│   └── e2e.mjs              # Playwright headless Chromium smoke test (CI)
├── ARCHITECTURE.md          # Architecture, mapping & tradeoffs
├── INSIGHTS.md              # 3 data-backed Level Design insights
└── vercel.json              # Static deployment config
```

</details>

---

## ⚡ Quick Start

> **Environment Variables:** None required. Zero backend or API keys needed.

### 1. Run the Frontend &amp; Test Suite

```bash
npm install
npm test          # Vitest suite (14 tests): DSA, 3D terrain math, Visor & WebGL fallback
npm run test:py   # Pytest ETL suite (1 test): timestamp, bot regex, D-DUP & UV invariants
npm run insights  # Reproduce all quantitative stats cited in INSIGHTS.md
npm run dev       # Start LILA BLACK 3D + 2D Telemetry HUD at http://localhost:5173
npm run build     # Strict TypeScript check + production bundle -> dist/
```

### 2. Re-run Telemetry Preprocessing *(optional — `public/` assets are pre-built)*

```bash
pip install -r scripts/requirements.txt
python scripts/preprocess.py --output public
python scripts/validate.py
```

---

<div align="center">

Built for **LILA BLACK Level Design** · [Architecture Spec](ARCHITECTURE.md) · [Level Design Insights](INSIGHTS.md)

</div>
