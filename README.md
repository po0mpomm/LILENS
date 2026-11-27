# LILA BLACK — Player Journey Visualization Tool

Browser-based telemetry and level-design visualization tool for **LILA BLACK**. Converts 5 days of production `.nakama-0` Apache Parquet gameplay telemetry (`89,104` rows across `796` matches and `3` maps) into a zero-hardcode, DSA-powered Tactical HUD built for Level Designers.

> **Live Deployment:** Deploy directly to Vercel (`npm run build` → `dist/`) via [vercel.json](vercel.json) — zero backend or environment variables required. All preprocessed static assets (`3.69 MB` total) are committed in `public/`.

---

## Tech Stack & Architecture Highlights

| Layer | Technology / Algorithm | Purpose |
|---|---|---|
| Preprocessing | Python 3.10+, `pandas`, `pyarrow`, `Pillow`, `numpy` | Dynamic folder/map/minimap discovery, timestamp/bot/duplicate handling, UV projection, WebP optimization |
| Spatial & Temporal DSA | `PackedHilbertRTree` (Flatbush), `ClusterIndex`, `GaussianKDE` (3-pass $O(W \cdot H)$), `BinaryTimeline` (RDP + binary search), `VirtualList` | $O(\log N + k)$ viewport culling, $O(\log N)$ K-NN hover, constant-time KDE blur, 60 fps playback, $O(1)$ DOM match list |
| Frontend | Vite 6, React 19, TypeScript (strict) | Lightweight SPA with zero external charting or map-library bloat |
| Rendering | Dual-Layer High-DPI HTML5 Canvas 2D | Cached `bgCanvas` (minimap + Gaussian KDE) + interactive `fgCanvas` (clusters, paths, dots, ruler, PiP) |
| Testing | `scripts/validate.py` + Vitest | Invariant validation + unit tests across R-Tree, KDE, clustering, RDP, mapping, interpolation, URL sync |

---

## Environment Variables

**None.** No API keys, database URLs, or runtime environment variables are needed.

---

## Setup & Local Development

### 1. Re-run preprocessing (optional — `public/` assets are already generated)

```bash
pip install -r scripts/requirements.txt
python scripts/preprocess.py --input player_data/player_data --output public
python scripts/validate.py
```

### 2. Run tests, dev server & production build

```bash
npm install
npm test        # Vitest suite: R-Tree, KDE, Clustering, RDP, Mapping, Interp, URL state
npm run dev     # local dev server at http://localhost:5173
npm run build   # strict TypeScript check + production bundle to dist/
```

---

## Feature Walkthrough

1. **Explore Mode (Default):**
   - **Dynamic Filters:** Map selector (with world scale readout), multi-select Date chips (auto-detecting partial days), Actor toggles (`Humans` / `Bots`), and **Match Phase Time Window** (`Full`, `0–3m`, `8m+`, or custom start/end sliders).
   - **R-Tree Culled & Clustered Markers:** 4 distinct accessible shapes — Kills (`✖` red crosshair), Deaths (`●` red circle with white outline), Storm (`⚡` magenta lightning bolt), and Loot (`◆` green diamond) — with zoom-adaptive hotspot clustering that unpacks when clicked or zoomed.
   - **O(N) Gaussian KDE Heatmaps:** `Off`, `Traffic` (Human / Bot / Both split), `Kills`, `Deaths`, `Storm`, and `Loot` with live **Alpha** and **Sigma** sliders.
   - **Click-to-Inspect:** Hover any marker or cluster for details; click any individual marker to jump straight into **Match Mode** at that timestamp.

2. **Match Mode & Tactical Replay:**
   - Virtualized, searchable Match List with quick filters (`All`, `Bots`, `0H` bot-only, `2+H` multi-human, `Storm`) and sorting (`Date`, `Duration`, `Kills`).
   - **Player Roster & Isolation:** Click any Human or Bot in the Match Roster to isolate/highlight their trajectory and check live `LIVE / KIA / STORM` status.
   - **Chronological Combat Feed:** Synced with `playback.t` via binary search; click any event row to jump straight to that moment.
   - **Playback Controls:** Play/Pause (`Space`), clickable event ticks on the scrubber, smooth linear interpolation between ~5s samples, `1×/2×/5×/10×/20×` speeds (`[` / `]`), `±5s` seek (`←` / `→`), optional **Full Route Ghost**, and automatic freezing upon death.

3. **Level Designer Utilities:**
   - **Tactical Distance Ruler (`M`):** Click any two points on the minimap to measure exact world-unit distance.
   - **Navigation & HUD:** Cursor-anchored `1×–8×` wheel zoom, drag pan, Picture-in-Picture minimap overview (`>1.35×` zoom), live `UV + World (X, Z)` coordinates, `1:1` Reset (`R`), URL state sharing, composite PNG export, and `? Caveats` modal.
