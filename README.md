<div align="center">

<img src="docs/assets/hero-banner.svg" alt="LILA BLACK — Tactical Telemetry & Player Journey Visualizer" width="100%" />

<br/><br/>

[![Vite](https://img.shields.io/badge/Vite-6.x-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19-00D8FF?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Python](https://img.shields.io/badge/Python-3.10+-FFD43B?style=for-the-badge&logo=python&logoColor=black)](https://www.python.org/)
[![HTML5 Canvas](https://img.shields.io/badge/Canvas_2D-Dual_Layer-00E5FF?style=for-the-badge&logo=html5&logoColor=black)](#-architecture--dsa-engine)
[![Zero Backend](https://img.shields.io/badge/Static_Bundle-4.38_MB-69F0AE?style=for-the-badge)](#-quick-start)

<br/>

**Interactive browser-based spatial telemetry & match replay HUD for _LILA BLACK_ level designers.**  
Transforms `1,243` raw `.nakama-0` Apache Parquet telemetry files (`89,104` events across `796` matches) into a **zero-hardcode, DSA-accelerated Tactical Command Center**.

[Walkthrough](#-live-walkthrough) · [Arena Showcase](#-arena-telemetry-showcase) · [DSA Engine](#-architecture--dsa-engine) · [Insights](INSIGHTS.md) · [Architecture Doc](ARCHITECTURE.md) · [Quick Start](#-quick-start)

</div>

---

## 🎯 Visual Telemetry Grammar

<div align="center">
  <img src="docs/assets/markers-hud.svg" alt="Tactical Marker & Actor Legend" width="100%" />
</div>

> **Colorblind-Safe & Shape-Distinct:** Every combat, storm, and loot event uses both a **unique geometric glyph** and high-contrast tactical palette over dark-mode minimaps (`AmbroseValley`, `Lockdown`, `GrandRift`).

---

## 🎬 Live Walkthrough

<div align="center">
  <img src="docs/assets/walkthrough.gif" alt="LILA BLACK Match Replay Walkthrough" width="88%" />
  <br/>
  <sub><b>Match Mode Tactical Replay:</b> Interpolated 60 fps trajectories, ghost routes, live Roster status (<code>LIVE / KIA / STORM</code>), chronological combat feed, and clickable scrubber ticks.</sub>
</div>

---

## 🗺️ Arena Telemetry Showcase

Real preprocessed data rendered across all three production arenas (see full quantitative analysis in **[INSIGHTS.md](INSIGHTS.md)**):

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
    JSON --> BG["bgCanvas (Cached)\nMinimap + 3-Pass O(W·H) Gaussian KDE"]
    JSON --> RT["PackedHilbertRTree\nFloat32Array · O(log N + k)"]
    RT --> CL["ClusterIndex\nZoom-Adaptive Grid · O(V)"]
    JSON --> BT["BinaryTimeline\nupperBound O(log P) + RDP"]
    CL --> FG["fgCanvas (60 fps Interactive)\nMarkers · Paths · Ruler · PiP"]
    BT --> FG

    style RAW fill:#101624,stroke:#64748B,color:#F1F5F9
    style PY fill:#101624,stroke:#FFA726,color:#F1F5F9
    style JSON fill:#101624,stroke:#69F0AE,color:#F1F5F9
    style BG fill:#0d1a2d,stroke:#00E5FF,color:#00E5FF
    style RT fill:#0d1a2d,stroke:#00E5FF,color:#F1F5F9
    style CL fill:#0d1a2d,stroke:#E040FB,color:#F1F5F9
    style BT fill:#0d1a2d,stroke:#00E5FF,color:#F1F5F9
    style FG fill:#081624,stroke:#00E5FF,color:#00E5FF
```

| Module | Data Structure / Algorithm | Complexity | Role |
|---|---|---|---|
| [`SpatialIndex.ts`](src/dsa/SpatialIndex.ts) | **Static Packed Hilbert R-Tree** (`Float32Array` + `Uint32Array`) + `MinHeap` | Build `O(N log N)` · Range `O(log N + k)` · K-NN `O(log N)` | Viewport culling & zero-GC hover/click detection across 15k+ markers |
| [`ClusterIndex.ts`](src/dsa/ClusterIndex.ts) | **Zoom-Adaptive Spatial Grid Clustering** | `O(V)` visible items | Packs dense `1×` hotspots into badges; unpacks on click or `≥ 4.5×` zoom |
| [`GaussianKDE.ts`](src/dsa/GaussianKDE.ts) | **3-Pass Separable Sliding-Window Box Blur** + 256-LUT | `O(W · H)` independent of σ | Constant-time thermal KDE reactive to Phase Windows (`0–3m`, `8m+`) |
| [`BinaryTimeline.ts`](src/dsa/BinaryTimeline.ts) | `upperBound` / `lowerBound` Binary Search + **Ramer-Douglas-Peucker** | `O(log P)` seek · `O(P)` simplify | Smooth 60 fps interpolation, synced Combat Feed, zoom-adaptive path decimation |
| [`VirtualList.tsx`](src/dsa/VirtualList.tsx) | Windowed Scroll Virtualizer (`ResizeObserver`) | `O(1)` DOM nodes | Constant ~14 rendered match rows regardless of catalog size |

---

## 🎛️ Interactive Control Reference

<details>
<summary><b>⚡ Keyboard Shortcuts &amp; Tactical HUD Tools</b> (click to expand)</summary>

<br/>

| Input | Action | Context |
|---|---|---|
| `Space` | Play / Pause (auto-rewinds to `00:00` if at match end) | Match Mode |
| `←` / `→` | Seek `-5s` / `+5s` | Match Mode |
| `[` / `]` | Cycle playback speed (`1×`, `2×`, `5×`, `10×`, `20×`) | Match Mode |
| `M` | Toggle **Tactical World Distance Ruler** (click 2 map points) | All Modes |
| `G` | Toggle **`A1–H8` Tactical Sector Grid** | All Modes |
| `R` | Smooth camera fly-back to `1:1` zoom | All Modes |
| `Wheel` / `Drag` | Cursor-anchored `1×–8×` zoom &amp; clamped pan + interactive **PiP** (`>1.35×`) | All Modes |
| `Click Marker` | Open that exact match in **Match Mode** jumped to timestamp `t` | Explore Mode |
| `Click Cluster` | Smooth animated fly-to &amp; unpack cluster | Explore Mode |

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
│   ├── render/              # 5-layer high-DPI Canvas renderers
│   ├── lib/                 # Mapping, interpolation, KDE colorizer, URL sync, deduped loader
│   ├── components/          # Tactical HUD components
│   └── styles/              # Design tokens & dark glassmorphism theme
├── tests/core.test.ts       # Vitest DSA & core invariant suite
├── docs/assets/             # SVG banners, real map previews & walkthrough.gif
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
npm test        # Vitest suite: R-Tree, Gaussian KDE, Clustering, RDP, Mapping, URL state
npm run dev     # Start local Tactical HUD at http://localhost:5173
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
