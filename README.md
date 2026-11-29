<div align="center">

<img src="docs/assets/hero-banner.svg" alt="LILA BLACK — Swiss Pit-Wall Spatial Telemetry Visualizer" width="100%" />

<br/><br/>

[![Vite](https://img.shields.io/badge/Vite-6.x-09090b?style=for-the-badge&logo=vite&logoColor=d1ff00)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19-09090b?style=for-the-badge&logo=react&logoColor=00e5ff)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-09090b?style=for-the-badge&logo=typescript&logoColor=ededec)](https://www.typescriptlang.org/)
[![Python](https://img.shields.io/badge/Python-3.10+-09090b?style=for-the-badge&logo=python&logoColor=d1ff00)](https://www.python.org/)
[![Vitest](https://img.shields.io/badge/Tests-11%2F11_Passing-09090b?style=for-the-badge&logo=vitest&logoColor=d1ff00)](#-quick-start)
[![Static Bundle](https://img.shields.io/badge/Static_Bundle-4.38_MB-09090b?style=for-the-badge&logoColor=34d399)](#-quick-start)

<br/>

**Interactive spatial telemetry & match-replay workstation for _LILA BLACK_ level designers.**  
Converts `1,243` raw `.nakama-0` Apache Parquet telemetry files (`89,104` rows across `796` matches and `3` arenas) into a **zero-hardcode, DSA-accelerated Swiss Pit-Wall Telemetry HUD**.

[Walkthrough](#-live-walkthrough) · [Capabilities](#-spatial-hud-capabilities) · [Arena Showcase](#-arena-telemetry-showcase) · [DSA Engine](#-architecture--dsa-engine) · [Insights](INSIGHTS.md) · [Architecture Doc](ARCHITECTURE.md) · [Quick Start](#-quick-start)

</div>

---

## 🎯 Visual Telemetry Grammar

<div align="center">
  <img src="docs/assets/markers-hud.svg" alt="Tactical Marker & Actor Legend" width="100%" />
</div>

> **Colorblind-Safe & Visually Distinct:** Every event category maps to a dedicated geometric glyph and high-contrast hue (`✕` Crimson Kill · `●` Orange Death · `⚡` Violet Storm · `◆` Emerald Loot), cleanly separated from Human (`Cyan`) and Bot (`Amber`) trajectories.

---

## ⚡ Spatial HUD Capabilities

- **2D Orthographic & `2.5D Isometric` Projection (`I`):** Switch seamlessly between top-down analysis and an oblique `-22°` tilted isometric plane with elevated holographic pin stems and lossless exact inverse screen-to-UV picking.
- **Interactive POI Zone Box Analyzer (`Z` or `Shift + Drag`):** Drag a bounding box over any map landmark to compute live **Kills**, **Deaths**, **Storm**, **Loot**, exact **`Loot : Kill Ratio`**, **Unique Matches**, and jump straight into the hottest match inside that zone (`Inspect Top Zone Match`). Dismiss cleanly in 1 click via **`ZONE × Clear`** or `Esc`.
- **Non-Overlapping Semantic Hotspot Capsules:** Greedy multi-pass spatial merge guarantees `≥ 48 px` minimum separation between cluster capsules while rendering the dominant glyph (`✕`, `●`, `⚡`, `◆`) + count so map landmarks remain readable at `1×` zoom.
- **512 px Semantic Gaussian KDE Heatmaps:** Dedicated per-layer color ramps (`Traffic`, `Kills`, `Deaths`, `Storm`, `Loot`), `Both | Human | Bot` traffic split, Phase Window filtering (`Full`, `0–3m`, `3m+`, custom sliders), and `O(W·H)` 3-pass sliding box blur.
- **1-Click Designer Presets & Clickable Replay:** Jump immediately into `Kill Chokes`, `Storm Traps`, `Safe Loot`, `Rare 2H`, or `Bot Swarm`; hover live player dots for `LIVE / KIA` stats; click any entry in the `Kill & Storm Feed` to seek playback directly to that timestamp.
- **Swiss Pit-Wall Workstation Chrome:** Edge-to-edge monochrome `#09090b` carbon layout paired with `#d1ff00` Acid Volt surgical focal accents, collapsible `Match Vault` and 3-tab `Telemetry Inspector` (`Layers` · `Zone & Stats` · `Match`), and panel-aware viewport centering across laptop and desktop screens.

---

## 🎬 Live Walkthrough

<div align="center">
  <img src="docs/assets/walkthrough.gif" alt="LILA BLACK Match Replay Walkthrough" width="88%" />
  <br/>
  <sub><b>Match Mode Replay:</b> Interpolated 60 fps trajectories with spawn rings &amp; directional chevrons, ghost trails, live player dot hover tooltips, clickable kill feed, and death-time freezes.</sub>
</div>

---

## 🗺️ Arena Telemetry Showcase

Real preprocessed data rendered across all three production arenas (full quantitative breakdowns in **[INSIGHTS.md](INSIGHTS.md)**):

<table>
  <tr>
    <td width="33.3%" align="center" valign="top">
      <img src="docs/assets/preview-ambrose.png" alt="AmbroseValley Kill KDE and Paths" width="100%" />
      <br/>
      <b>AmbroseValley</b> · <code>566 matches</code>
      <br/>
      <sub>Central river crossings concentrate <b>21.2%</b> of kills, while the far-west compound yields <b>474 loot vs. 1 kill</b>.</sub>
    </td>
    <td width="33.3%" align="center" valign="top">
      <img src="docs/assets/preview-lockdown.png" alt="Lockdown NE Storm Deaths" width="100%" />
      <br/>
      <b>Lockdown</b> · <code>171 matches</code>
      <br/>
      <sub><b>9.94%</b> storm death rate (<b>3.31×</b> AmbroseValley) — <b>58.8%</b> trapped inside the Northeast quadrant.</sub>
    </td>
    <td width="33.3%" align="center" valign="top">
      <img src="docs/assets/preview-grandrift.png" alt="GrandRift Multi-Match Paths" width="100%" />
      <br/>
      <b>GrandRift</b> · <code>59 matches</code>
      <br/>
      <sub><b>42.1%</b> of kills funnel into top 5 macro-sectors led by <b>Mine Pit</b> &amp; <b>Engineer's Quarters</b>.</sub>
    </td>
  </tr>
</table>

---

## 🧠 Architecture & DSA Engine

Zero external map/charting bloat. Every hot path is powered by custom typed-array algorithms in [`src/dsa/`](src/dsa):

```mermaid
flowchart LR
    RAW["Raw .nakama-0 Parquet\n1,243 files · 89,104 rows"] --> PY["scripts/preprocess.py\nZero-Hardcode Discovery"]
    PY --> JSON["Self-Describing Static Store\n4.38 MB · index + 796 matches + KDE"]
    JSON --> BG["bgCanvas (Cached)\nMinimap + 512px 3-Pass O(W·H) KDE"]
    JSON --> RT["PackedHilbertRTree\nFloat32Array · O(log N + k)"]
    RT --> CL["ClusterIndex\nNon-Overlapping Greedy Merge (≥48px)"]
    JSON --> BT["BinaryTimeline\nupperBound O(log P) + RDP"]
    CL --> FG["fgCanvas (2D / 2.5D Isometric)\nCapsules · Chevrons · Zone Box · PiP"]
    BT --> FG

    style RAW fill:#121216,stroke:#3c3c46,color:#ededec
    style PY fill:#121216,stroke:#FFA726,color:#ededec
    style JSON fill:#121216,stroke:#34d399,color:#ededec
    style BG fill:#121216,stroke:#00E5FF,color:#ededec
    style RT fill:#121216,stroke:#ededec,color:#ededec
    style CL fill:#121216,stroke:#d1ff00,color:#d1ff00
    style BT fill:#121216,stroke:#00E5FF,color:#ededec
    style FG fill:#121216,stroke:#d1ff00,color:#ededec
```

| Module | Data Structure / Algorithm | Complexity | Role |
|---|---|---|---|
| [`SpatialIndex.ts`](src/dsa/SpatialIndex.ts) | **Static Packed Hilbert R-Tree** (`Float32Array` + `Uint32Array`) + `MinHeap` | Build `O(N log N)` · Range `O(log N + k)` · K-NN `O(log N)` | Viewport culling & zero-GC hover/click picking across 15k+ markers |
| [`ClusterIndex.ts`](src/dsa/ClusterIndex.ts) | **Spatial Hash + Iterative Greedy Separation** (`≥ 48 px` radius) | `O(V)` bucket merge | Guarantees non-overlapping semantic capsules; unpacks cleanly in 2D & 2.5D |
| [`GaussianKDE.ts`](src/dsa/GaussianKDE.ts) | **3-Pass Separable Sliding-Window Box Blur** + per-layer LUTs | `O(W · H)` independent of σ | Constant-time `512 px` semantic KDE reactive to Phase Windows |
| [`BinaryTimeline.ts`](src/dsa/BinaryTimeline.ts) | `upperBound` / `lowerBound` Binary Search + **Ramer-Douglas-Peucker** | `O(log P)` seek · `O(P)` simplify | 60 fps actor interpolation, clickable Combat Feed, path decimation |
| [`VirtualList.tsx`](src/dsa/VirtualList.tsx) | Windowed Scroll Virtualizer (`ResizeObserver`) | `O(1)` DOM nodes | Constant ~14 rendered match rows regardless of catalog size |

---

## 🎛️ Interactive Control Reference

<details>
<summary><b>⚡ Keyboard Shortcuts &amp; Spatial Tools</b> (click to expand)</summary>

<br/>

| Input | Action | Context |
|---|---|---|
| `I` | Toggle **2D Orthographic / `2.5D` Isometric** projection | All Modes |
| `Z` / `Shift+Drag` | Draw **POI Zone Box** (`Loot : Kill Ratio` + 1-click Top Match jump) | All Modes |
| `V` | Switch to **Pan & Zoom** cursor | All Modes |
| `M` | Toggle **World Distance Ruler** (click 2 map points) | All Modes |
| `G` | Toggle **`A1–H8` Cartographic Sector Grid** | All Modes |
| `R` | Smooth camera fly-back to `1:1` zoom | All Modes |
| `Esc` | Dismiss active **Zone Box**, **Ruler**, or modal | All Modes |
| `Space` | Play / Pause (auto-rewinds to `00:00` if at match end) | Match Mode |
| `←` / `→` | Seek `-5s` / `+5s` | Match Mode |
| `[` / `]` | Cycle playback speed (`1×`, `2×`, `5×`, `10×`, `20×`) | Match Mode |
| `Click Feed / Dot` | Seek timeline to kill event or isolate Human/Bot trail | Match Mode |
| `Click Marker / Capsule` | Open match at timestamp `t` or unpack hotspot in `2D` & `2.5D` | Explore Mode |

</details>

<details>
<summary><b>🧪 Resolved Telemetry Nuances &amp; Data Integrity (N1–N9)</b> (click to expand)</summary>

<br/>

- **Timestamp Units:** Parquet `ts` column is typed `timestamp[ms]`, yet stored `int64` values (`1,770,681,535`–`1,771,081,300`) are **epoch seconds** (`2026-02-09`–`2026-02-14`), normalized per match (`t = ts - min(ts)`) → `13s–890s` durations (`median 382s`).
- **Bot Detection:** Classified strictly by `user_id` regex `^\d+$` (`245` humans, `94` bots). `3` numeric IDs emit `636` `Position` rows across `17` matches and remain classified as bots.
- **Duplicate Policy (D-DUP):** `1,505` exact duplicates flagged; `210` redundant position copies collapsed losslessly, while discrete copies (`Loot`, kills, deaths) are kept with `dup=1` and hidden by default (`Show Duplicates` toggle).
- **Cross-Folder Duplicate (`1,243` files vs `1,242` pairs):** `cfa03e9f..._ac049b28...nakama-0` appears identically (`88` rows) in `February_10` and `February_11`; deduplicated cleanly and assigned to majority day `2026-02-11` (`271` vs `88` rows).
- **Non-Square Minimaps:** `GrandRift` (`2160×2158` → `2048×2046`) and all map scales/origins are parsed dynamically from `README.md` into `public/data/index.json` — **zero hardcoded map constants in frontend code**.

</details>

<details>
<summary><b>📁 Project &amp; Static Asset Layout</b> (click to expand)</summary>

<br/>

```text
LILENS/
├── scripts/
│   ├── preprocess.py        # Zero-hardcode Parquet -> UV JSON + WebP pipeline
│   ├── validate.py          # Invariant & mathematical integrity verifier
│   └── requirements.txt
├── public/                  # Preprocessed static store (4.38 MB total)
│   ├── data/
│   │   ├── index.json       # Self-describing maps, days & 796 match summaries
│   │   ├── report.json      # Dynamic validation & anomaly report
│   │   ├── matches/         # 796 lazy-loaded match JSONs (<= 24.2 KB each)
│   │   ├── aggregate/       # 15 cross-match Explore event files
│   │   └── heatmaps/        # 15 sparse 128x128 + 30s timed traffic grids
│   └── maps/                # Optimized WebP minimaps (<= 2048 px)
├── src/
│   ├── dsa/                 # PackedHilbertRTree, ClusterIndex, GaussianKDE, BinaryTimeline, VirtualList
│   ├── render/              # High-DPI 2D & 2.5D Isometric Canvas renderers
│   ├── lib/                 # Dynamic UV/Iso mapping, interpolation, 512px semantic KDE LUTs, URL sync
│   ├── components/          # Command Header, Match Vault, 3-Tab Inspector, Preset Dock, Playback Bar
│   └── styles/              # Swiss Pit-Wall monochrome + Acid Volt tokens
├── tests/
│   ├── core.test.ts         # Vitest DSA, 2.5D Iso mapping, non-overlap & invariant suite (8 tests)
│   └── ui.test.tsx          # React UI DOM integration suite (3 tests)
├── docs/assets/             # Updated Pit-Wall SVG banners, arena previews & walkthrough.gif
├── ARCHITECTURE.md          # 1-page architecture, mapping & tradeoffs
├── INSIGHTS.md              # 3 data-backed Level Design insights
└── vercel.json              # Static deployment config
```

</details>

---

## ⚡ Quick Start

> **Environment Variables:** None required. Zero backend or API keys needed.

### 1. Run the Frontend & Test Suite

```bash
npm install
npm test        # Vitest suite (11 tests): DSA, 2.5D Iso mapping, semantic LUTs, React UI
npm run dev     # Start local Pit-Wall Telemetry HUD at http://localhost:5173
npm run build   # Strict TypeScript check + production bundle -> dist/
```

### 2. Re-run Telemetry Preprocessing *(optional — `public/` assets are pre-built)*

```bash
pip install -r scripts/requirements.txt
python scripts/preprocess.py --input player_data/player_data --output public
python scripts/validate.py
```

---

<div align="center">

Built for **LILA BLACK Level Design** · [Architecture Spec](ARCHITECTURE.md) · [Level Design Insights](INSIGHTS.md)

</div>
