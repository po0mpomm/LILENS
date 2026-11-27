# TRD: LILA Player Journey Visualization Tool

| Field | Value |
|---|---|
| Product | Browser-based player-journey visualizer for LILA BLACK level designers |
| Doc type | Technical Requirements Document (build spec) |
| Status | Ready to implement |
| Deadline | 5 days from assignment receipt |
| Deliverable | Single GitHub repo + deployed URL + README + ARCHITECTURE.md + INSIGHTS.md |

**Conventions:** ✅ = verified against the supplied dataset. ⚠️ = inference or assumption that must be stated in ARCHITECTURE.md. Priority tags: **MUST** (assignment core), **SHOULD** (high value, build if on schedule), **COULD** (only with spare time), **WON'T** (explicitly out of scope).

---

## 1. Purpose and users

**Problem.** Level Design has raw telemetry (parquet) but no way to see where players move, fight, loot, die to the storm, or ignore parts of the map.

**Solution.** A static web app that renders player journeys, events, playback and heatmaps on top of each map's minimap.

**Primary user.** Level Designer. Not a data scientist. No SQL, no code, no install. Opens a link, picks a map, sees answers.

**Questions the tool must answer in under 30 seconds each:**
1. Where do players go on map X, and which areas are never visited?
2. Where do kills and deaths concentrate?
3. Where do storm deaths happen?
4. How does one specific match unfold over time?
5. Do humans and bots move differently?

---

## 2. Scope

### In scope
- Offline preprocessing of the supplied parquet files into static JSON
- Single-page web app rendering on HTML Canvas
- Hosting on Vercel

### Out of scope (WON'T)
- Backend server, database, authentication, user accounts
- Live/streaming telemetry ingestion
- Mobile-optimized layout (desktop-first; must not break on mobile, need not be optimized)
- Editing or annotating maps
- Elevation (`y`) visualization
- Cross-match player profiling or identity features

---

## 3. Input data specification

### 3.1 Source package ✅
| Item | Value |
|---|---|
| Files | 1,243 parquet files, extension `.nakama-0`, in `February_10` to `February_14` |
| Rows | 89,104 |
| Matches | 796 |
| Players | 245 humans, 94 bots |
| Maps | AmbroseValley (566 matches), Lockdown (171), GrandRift (59) |
| Minimaps | `AmbroseValley_Minimap.png` 4320×4320, `GrandRift_Minimap.png` 2160×2158, `Lockdown_Minimap.jpg` 9000×9000 |
| Junk | `.DS_Store` files must be skipped |
| Partial day | February 14 (37 matches) |

Per day (files / rows / matches): Feb 10 437/33,687/285 · Feb 11 293/21,235/201 · Feb 12 268/18,429/162 · Feb 13 166/11,106/112 · Feb 14 79/4,647/37.

### 3.2 Row schema
| Column | Type | Notes |
|---|---|---|
| `user_id` | string | UUID = human, digits only = bot |
| `match_id` | string | Ends with `.nakama-0` |
| `map_id` | string | `AmbroseValley` / `GrandRift` / `Lockdown` |
| `x`, `z` | float32 | World ground-plane coordinates (used) |
| `y` | float32 | Elevation (not used for 2D plotting) |
| `ts` | timestamp[ms] | See 3.4 |
| `event` | binary | Decode with UTF-8 |

No nulls ✅.

### 3.3 Event vocabulary ✅
| Event | Rows | Meaning (per README) |
|---|---|---|
| Position | 51,347 | Human position sample |
| BotPosition | 21,712 | Bot position sample |
| Loot | 12,885 | Item pickup |
| BotKill | 2,415 | Human killed a bot |
| BotKilled | 700 | Human killed by a bot |
| KilledByStorm | 39 | Death to storm |
| Kill | 3 | Human killed a human |
| Killed | 3 | Human killed by a human |

### 3.4 Timestamp specification ⚠️
- The column is typed milliseconds, but the stored integers (about 1.77 billion) decode to 1970-01-21 as ms and make every journey about 0.4 s long.
- Read as **epoch seconds** the same integers decode to 2026-02-10 and later, matching the folder dates, and yield median journey length about 306 s, max about 890 s, and a median sample gap of 5 s.
- **Decision:** treat the stored integer as epoch seconds. Per match, `t = ts − min(ts over all files of that match)`, in integer seconds.
- The README statement "time elapsed within the match" is not what the data shows. Document this in ARCHITECTURE.md.

### 3.5 Known data nuances the pipeline must handle ✅
| # | Nuance | Required handling |
|---|---|---|
| N1 | Bot identity | `is_bot = user_id matches ^\d+$`. Never infer from event name. 3 numeric IDs emit `Position` (636 rows, 17 matches); bots also emit 115 `Loot` rows |
| N2 | Duplicates | 1,505 extra rows with identical (user, match, ts, event, x, z). Duplicated rows by event: Loot 2,364, Position 420, BotKill 75, BotKilled 6 (counts include all copies) |
| N3 | Match composition | 779 matches have 1 human, 16 have 0 humans, 1 has 2 humans; bots appear in only 52 matches (4 to 15 bots each) |
| N4 | PvP scarcity | Only 3 `Kill` and 3 `Killed`; in each pair the same `user_id` holds both events |
| N5 | Multi-day match | `ac049b28-8116-4ff1-9e60-4be0537b8cc9.nakama-0` appears in two day folders |
| N6 | Minimap size | Actual sizes differ from README's 1024×1024; GrandRift is not exactly square |
| N7 | Tiny journeys | 7 journeys have 5 rows or fewer |
| N8 | File count | 1,243 files but 1,242 unique (match_id, user_id) pairs: cause unexplained, pipeline must log which file |
| N9 | Event semantics in bot files | Bot-owned files contain `BotKill` (183) and `BotKilled` (297); README semantics are written from the human's view |

---

## 4. Coordinate mapping specification

### 4.1 Map config (from README) ✅
| Map | scale | origin_x | origin_z |
|---|---|---|---|
| AmbroseValley | 900 | -370 | -473 |
| GrandRift | 581 | -290 | -290 |
| Lockdown | 1000 | -500 | -500 |

### 4.2 Formula
```
u = (x - origin_x) / scale
v = (z - origin_z) / scale
screen_x = view_x + u * drawn_width  * zoom
screen_y = view_y + (1 - v) * drawn_height * zoom      # Y flip
```
- `y` (elevation) is never used.
- Preprocessing stores **u, v** (0 to 1), not pixels. The renderer multiplies by the drawn image size, so image resolution can change without touching data.
- Deviation note: GrandRift is 2160×2158. Use `drawn_width` and `drawn_height` from the actual loaded image; do not assume 1:1.

### 4.3 Verification ✅ (already performed, repeat in CI)
- Unit test: Ambrose `(x=-301.45, z=-355.55)` → `u=0.07617`, `v=0.13050`, pixel on a 1024 image ≈ `(78, 890)`.
- Range test: all `u, v ∈ [0, 1]` for all three maps (currently 0 out-of-bounds).
- Visual test: events overlaid on each minimap fall inside the playable area.

---

## 5. System architecture

```
RAW (read-only)                   PREPROCESS (Python, run once)                 STATIC ASSETS (public/)                  BROWSER (React + Canvas)
data/raw/player_data  ──►  read → decode → time fix → bot flag →  ──►  data/index.json                ──►  Filters ─► State ─► Data loader
(1,243 parquet)             dedupe-flag → UV map → aggregate →         data/matches/<id>.json               │                    │
minimaps (3)                export + resize images                     data/aggregate/<map>_<day>.json      ▼                    ▼
                                                                       data/heatmaps/<map>_<day>.json     Renderer (layers) ◄─ Playback clock
                                                                       maps/<map>.webp                                  │
                                                                                                                         ▼
                                                                                                          Vercel (static hosting)
```

### 5.1 Technology decisions
| Layer | Choice | Rationale |
|---|---|---|
| Preprocessing | Python 3.10+, pandas, pyarrow, Pillow | Native parquet reading; one-shot batch |
| Frontend | Vite + React + TypeScript | Fast dev loop, typed schemas shared with loader |
| Rendering | HTML Canvas 2D (no charting/map library) | 61k points on the largest map would be slow as SVG; Canvas gives full control over layers and alpha |
| State | `useReducer` + Context | Small app, no extra dependency |
| Hosting | Vercel, static build | Free, shareable URL, deploy on push |
| Backend / DB | None | Total cleaned data is a few MB; static JSON is faster and has no failure surface |

### 5.2 Rejected alternatives
| Option | Why rejected |
|---|---|
| FastAPI + database | Extra hosting and failure points for 89k rows |
| Leaflet / MapLibre | Built for geo tiles and lat/lng; custom CRS adds friction for a flat image |
| SVG / D3 rendering | Too slow for dense paths and heatmaps |
| Streamlit | Weaker playback and canvas interactivity; harder to make Level-Designer-grade UX |
| One monolithic JSON | Forces the browser to load all matches for any view |

---

## 6. Preprocessing specification (`scripts/preprocess.py`)

### 6.1 Pipeline stages (strict order)
| # | Stage | Detail | Assertion |
|---|---|---|---|
| P1 | Discover | Walk `February_*`, skip non-parquet and `.DS_Store` | 1,243 files |
| P2 | Read | `pyarrow.parquet.read_table(...).to_pandas()`; add `day` (folder) and `source_file` | 89,104 rows, 0 read errors |
| P3 | Decode | `event` bytes → UTF-8 string | exactly 8 distinct values |
| P4 | Time | Cast `ts` to int64, treat as epoch seconds; `t = ts − min(ts)` per `match_id` across all files | max match span about 15 min; no negative `t` |
| P5 | Actor | `is_bot` by regex on `user_id` | 245 humans, 94 bots |
| P6 | Dedupe flag | `is_dup = duplicated([user_id, match_id, ts, event, x, z])` | 1,505 flagged |
| P7 | Map | Compute `u, v` per Section 4; keep `y` out of outputs | all u, v ∈ [0,1] |
| P8 | Match meta | Per match: map, date, duration, human/bot counts, kill/death/loot/storm counts; date = folder holding most of its rows | 796 records |
| P9 | Export | Write the JSON assets in Section 7 | files exist, sizes logged |
| P10 | Images | Resize minimaps to max 2048 px on the long side, WebP, keep aspect ratio | no distortion |
| P11 | Report | Print validation summary and write `data/report.json` | see 6.3 |

### 6.2 Duplicate policy (decision D-DUP)
- **Discrete events** (Loot, kills, deaths, storm): never deleted. Exported with `dup=1` flag; the UI hides them by default and offers a toggle.
- **Position / BotPosition** exact duplicates: collapsed losslessly (identical time and coordinates carry no information).
- Reason: identical-timestamp loot pickups may be legitimate, and this cannot be proven from the data.

### 6.3 Validation report (must print and persist)
Total rows read, files read, matches, unique humans and bots, rows per event type, number flagged duplicate, min/max of `u` and `v` per map, match duration distribution, count of matches with 0/1/2+ humans, the multi-day match handling, and the file that explains the 1,243 vs 1,242 discrepancy (N8).

### 6.4 Determinism
Script is idempotent: same input produces byte-identical output. Raw data is never modified.

---

## 7. Output data contracts

All coordinates rounded to 4 decimals (at most about 0.1 world unit error). All times are integer seconds from match start.

### 7.1 `data/index.json`: match list
```json
{
  "generated": "2026-..",
  "maps": { "AmbroseValley": { "image": "maps/AmbroseValley.webp", "w": 2048, "h": 2048 } },
  "matches": [
    { "id": "…nakama-0", "map": "AmbroseValley", "date": "2026-02-10",
      "dur": 412, "humans": 1, "bots": 7,
      "kills": 3, "deaths": 1, "storm": 0, "loot": 14 }
  ]
}
```

### 7.2 `data/matches/<match_id>.json`: one match, loaded on demand
```json
{
  "id": "…", "map": "AmbroseValley", "date": "2026-02-10", "dur": 412,
  "players": [
    { "uid": "f4e072fa-…", "bot": false,
      "path": [[t, u, v], ...],
      "ev":   [[t, u, v, "BK", dup], ...] }
  ]
}
```
Event codes:

| Code | Source event | Class |
|---|---|---|
| `K` | Kill | kill |
| `BK` | BotKill | kill |
| `D` | Killed | death |
| `BD` | BotKilled | death |
| `S` | KilledByStorm | death (storm) |
| `L` | Loot | loot |

### 7.3 `data/aggregate/<map>_<day>.json`: discrete events for cross-match view
```json
{ "map": "AmbroseValley", "day": "2026-02-10",
  "ev": [[matchIdx, t, u, v, "L", botOwner, dup], ...],
  "matches": ["…id0…", "…id1…"] }
```
All non-position events of that map and day (about 16k events in total across the whole dataset). Enables aggregate markers and click-to-open-match without loading hundreds of match files.

### 7.4 `data/heatmaps/<map>_<day>.json`: precomputed density grids
- Grid 128×128 over u,v ∈ [0,1]; sparse list of `[cellIndex, count]`.
- Layers: `traffic_human`, `traffic_bot`, `kill`, `death`, `storm`, `loot`.
- Traffic unit: position samples (sampling is roughly uniform at 5 s).
- The client sums grids for the selected days. For a single selected match, the client builds the grid itself from that match's JSON.

### 7.5 Size budget (estimates, verify after build)
Per-match JSON under 50 KB typical; aggregate+heatmap total under 3 MB; each WebP minimap under 3 MB; total `public/` target under 20 MB.

---

## 8. Functional requirements

Each requirement has an ID, priority and acceptance criterion (AC).

### 8.1 Data and map
| ID | Pri | Requirement | AC |
|---|---|---|---|
| FR-01 | MUST | Load `index.json` at startup and populate filters | Match list visible within 2 s on broadband |
| FR-02 | MUST | Render the correct minimap for the selected map | Map switches with filter; correct image per map |
| FR-03 | MUST | Plot player paths using the mapping in Section 4 | Paths lie on roads/open areas; none outside the map; unit tests from 4.3 pass |

### 8.2 Players and events
| ID | Pri | Requirement | AC |
|---|---|---|---|
| FR-04 | MUST | Visually distinguish humans from bots | Different color **and** line weight/style; legend present; classification by `user_id` only |
| FR-05 | MUST | Distinct markers for kill, death, loot, storm death | Four visually distinct shapes (not color alone); per-type toggle; legend |
| FR-06 | MUST | Duplicate discrete events hidden by default | Toggle "Show duplicates"; default off |
| FR-07 | SHOULD | Hover tooltip on markers | Shows event, player type, match time, match id |

### 8.3 Filtering
| ID | Pri | Requirement | AC |
|---|---|---|---|
| FR-08 | MUST | Filter by map | Selecting a map resets date/match to valid values |
| FR-09 | MUST | Filter by date (multi-select, Feb 10 to 14, plus All) | Match list and aggregates respect the date set |
| FR-10 | MUST | Filter by match; dropdown rows show duration, humans, bots, kills | Choosing a match loads and draws it; sort by date/duration/kills |
| FR-11 | MUST | Empty states | Zero matches shows "No matches for this filter", no crash |
| FR-12 | SHOULD | Filter chips for Humans / Bots | Toggle independently hides each actor type |

### 8.4 Playback
| ID | Pri | Requirement | AC |
|---|---|---|---|
| FR-13 | MUST | Play/pause, scrubber from 0 to match duration, speeds 1×, 2×, 5×, 10×, 20× (default 5×) | Scrub updates the frame immediately |
| FR-14 | MUST | At time `t`, draw only path segments and events with time ≤ `t` | Verified on a match with known events |
| FR-15 | MUST | Interpolate positions linearly between samples | Dots move smoothly at 5 s sampling |
| FR-16 | MUST | After a player's death event, stop their path; keep the death marker | No movement past death time |
| FR-17 | SHOULD | Show faint full path ahead of the cursor ("ghost") with traveled part highlighted | Toggle "Show full route" |
| FR-18 | SHOULD | Event ticks on the scrubber | Clicking a tick jumps to that time |

### 8.5 Heatmaps
| ID | Pri | Requirement | AC |
|---|---|---|---|
| FR-19 | MUST | Heatmap layer selector: Off, Traffic, Kills, Deaths, Loot (Storm deaths available under Deaths subtype or its own layer) | Switching is instant (under 200 ms) |
| FR-20 | MUST | Heatmap aggregates over the filtered set (map + selected dates), or a single match if one is chosen | Numbers change when filters change |
| FR-21 | MUST | Semi-transparent overlay with legend (low to high) so the map stays readable | Underlying minimap visible at all intensities |
| FR-22 | SHOULD | Opacity and blur radius sliders | Real-time adjustment |
| FR-23 | SHOULD | Human/bot split for Traffic heatmap | Selectable |

### 8.6 Product UX
| ID | Pri | Requirement | AC |
|---|---|---|---|
| FR-24 | MUST | Two modes: **Match mode** (one match, playback) and **Explore mode** (aggregate heatmaps and markers over the filter) | Mode clear in UI; default Explore on first load |
| FR-25 | SHOULD | Zoom and pan | Wheel zoom around cursor, drag pan, reset button |
| FR-26 | SHOULD | Stat cards for current selection (matches, kills, deaths, storm deaths, loot, avg duration) | Values equal those computed in the preprocessing report |
| FR-27 | SHOULD | URL state (`?map=&dates=&match=&t=&layer=`) | Opening a copied URL reproduces the view |
| FR-28 | SHOULD | Click an aggregate marker to open its match at that time | Jumps to Match mode at that `t` |
| FR-29 | COULD | Export current canvas as PNG | Downloads image of current view |
| FR-30 | COULD | In-app help panel explaining markers and caveats (Section 12 data warnings) | Collapsible |

### 8.7 Rendering order (bottom to top)
1. Minimap image 2. Heatmap overlay 3. Path trails (bot below human) 4. Event markers 5. Current-position dots and labels.

---

## 9. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Initial interactive load ≤ 3 s on a typical broadband connection; filter change ≤ 200 ms for cached data |
| NFR-02 | Performance | Playback renders at ≥ 30 fps on a mid-range laptop with up to ~16 players on screen |
| NFR-03 | Performance | Single match JSON fetch ≤ 500 ms; fetched matches cached in memory |
| NFR-04 | Memory | Never hold all 796 match files at once; Explore mode uses aggregate + heatmap files only |
| NFR-05 | Compatibility | Latest Chrome, Edge, Firefox, Safari (desktop) |
| NFR-06 | Accessibility | Event types distinguishable by shape, not only color; palette color-blind-safe; contrast adequate on dark minimaps |
| NFR-07 | Robustness | Handles missing match file, empty filter, bot-only match, 1-human match, journey with ≤5 rows |
| NFR-08 | Correctness | Rendering equals preprocessing counts (per-match kill/death/loot counts shown in UI match the report) |
| NFR-09 | Reproducibility | `python scripts/preprocess.py` regenerates all assets from raw data; no manual steps |
| NFR-10 | Security/Privacy | No secrets, no env vars; UUIDs displayed only truncated (first 8 characters) |
| NFR-11 | Maintainability | Typed data contracts; pure functions for mapping, interpolation and gridding; no logic inside components that can be a util |

---

## 10. Frontend design

### 10.1 Layout
```
┌──────────────────────────────────────────────────────────────┐
│ Header: title · mode toggle (Explore | Match) · help          │
├────────────┬─────────────────────────────────────┬───────────┤
│ Sidebar    │            Canvas viewport           │ Right     │
│ Map        │  (minimap + layers, zoom/pan)        │ panel     │
│ Dates      │                                      │ Legend    │
│ Match list │                                      │ Layer     │
│ Actor      │                                      │ toggles   │
│ chips      │                                      │ Stats     │
├────────────┴─────────────────────────────────────┴───────────┤
│ Playback bar: ▶/⏸ · scrubber with event ticks · speed · time  │
└──────────────────────────────────────────────────────────────┘
```
The playback bar is active in Match mode only.

### 10.2 Visual language
| Element | Style |
|---|---|
| Human path | Bright cyan, 2.5 px, opaque |
| Bot path | Amber, 1.2 px, 55% opacity |
| Kill (K, BK) | Red crosshair / X |
| Death (D, BD) | Red filled circle with outline (skull glyph optional) |
| Storm death (S) | Purple/magenta lightning bolt |
| Loot (L) | Small green diamond |
| Heatmap | Perceptually uniform ramp (transparent → yellow → red), alpha ≤ 0.65 |

Exact hex values to be fixed in one theme file; the shapes above are the contract.

### 10.3 State model
```ts
type AppState = {
  mode: 'explore' | 'match';
  map: MapId;
  dates: string[];               // ISO dates; empty = all
  matchId: string | null;
  actors: { humans: boolean; bots: boolean };
  eventToggles: { K: boolean; D: boolean; S: boolean; L: boolean };
  showDuplicates: boolean;
  heatmap: 'off' | 'traffic' | 'kill' | 'death' | 'storm' | 'loot';
  heatmapOpts: { opacity: number; radius: number; actorSplit?: 'human' | 'bot' | 'both' };
  view: { zoom: number; panX: number; panY: number };
  playback: { t: number; playing: boolean; speed: number };
};
```

### 10.4 Core modules
| Module | Responsibility | Purity |
|---|---|---|
| `lib/mapping.ts` | `uvToScreen`, `screenToUv`, map config | pure |
| `lib/interp.ts` | Position at time `t` from a path (binary search + lerp) | pure |
| `lib/heat.ts` | Sum sparse grids, render grid to offscreen canvas with blur/ramp | pure + canvas |
| `lib/dataLoader.ts` | Fetch + cache index, match, aggregate, heatmap files | I/O |
| `lib/url.ts` | Serialize/parse state to query string | pure |
| `render/*` | One function per layer, takes ctx + state + data | canvas |
| `components/*` | Sidebar, PlaybackBar, Legend, StatCards, CanvasView | UI |

### 10.5 Playback algorithm
- A single `requestAnimationFrame` loop advances `t += dtReal * speed` while playing; clamps at `dur` and stops.
- For each player: find segment `[i, i+1]` with `path[i].t ≤ t < path[i+1].t` (binary search), lerp `u,v`.
- If a terminal death event exists at `tD ≤ t`, freeze the position at the death location and mark the player as dead.
- Draw trail up to `t`; draw events with `time ≤ t`.
- Scrubbing sets `t` directly and triggers one redraw.

### 10.6 Heatmap algorithm
1. Aggregate counts for the selected layer into a 128×128 `Float32Array` (sum of precomputed day grids, or built from one match).
2. Render each non-zero cell as a radial gradient (radius from slider) into an offscreen canvas, additive alpha.
3. Normalize by a robust max (e.g. 98th percentile) to prevent single hotspots washing out the map.
4. Colorize via ramp, draw over the minimap with `globalAlpha`.
5. Cache the offscreen result keyed by (layer, filters, opts); invalidate on change.

### 10.7 Interaction details
- Hit-testing markers: nearest marker within 8 px using a simple grid index.
- Wheel zoom clamped to 1× to 8×; pan clamped to keep the map in view.
- Keyboard: Space = play/pause, ←/→ = ±5 s, [ ] = speed.

---

## 11. Repository, build and deployment

### 11.1 Repo layout
```
lila-tool/
├── README.md
├── ARCHITECTURE.md
├── INSIGHTS.md
├── TRD.md
├── scripts/
│   ├── preprocess.py
│   ├── validate.py
│   └── requirements.txt
├── data/raw/               # NOT committed (.gitignore); instructions in README
├── public/
│   ├── data/               # generated, committed so the deploy needs no raw data
│   └── maps/               # resized WebP
├── src/
│   ├── lib/  render/  components/  types.ts  main.tsx
├── tests/                  # unit tests (mapping, interp, grid, url)
├── package.json
└── vite.config.ts
```

### 11.2 Setup commands (go into README)
```
pip install -r scripts/requirements.txt
python scripts/preprocess.py --input data/raw/player_data --output public
python scripts/validate.py
npm install
npm run dev        # local
npm run build      # production build to dist/
```
Environment variables: **none.**

### 11.3 Deployment
- Push to GitHub; import the repo in Vercel; framework preset Vite; build `npm run build`; output `dist`.
- Generated `public/data` and `public/maps` are committed so Vercel builds without raw data.
- **Deploy a minimal build on Day 2**, then redeploy on every push.
- The final submission is the GitHub repo link only; the deployed URL is stated at the top of README.

---

## 12. Data caveats the UI must disclose (FR-30)

1. Playback timestamps are interpreted as epoch seconds, normalized per match (⚠️).
2. Most matches contain a single human; bots appear in only 52 of 796 matches (✅).
3. Human-vs-human combat is nearly absent (3 events each for Kill/Killed), so Kill and Death heatmaps largely reflect human-vs-bot combat (✅).
4. GrandRift has only 59 matches; Feb 14 is a partial day (✅).
5. Duplicate discrete events are hidden by default (D-DUP).
6. Event semantics inside bot-owned files are ambiguous (N9); markers are drawn at the file owner's position at event time.

---

## 13. Testing and acceptance

### 13.1 Automated
| Test | Expectation |
|---|---|
| Mapping unit | Ambrose worked example gives u≈0.0762, v≈0.1305 |
| Range | All exported u, v ∈ [0,1] |
| Counts | After preprocessing: 1,243 files, 89,104 source rows, 796 matches, 245 humans, 94 bots, 1,505 flagged duplicates |
| Event vocabulary | Exactly the 8 known events |
| Time | No negative `t`; every match `dur` between 1 and ~15 minutes |
| Interp | Position at sample times equals sample; midpoint equals average |
| Heat | Sum of grid cells for a layer equals filtered event count |
| URL | State round-trips through query string |

### 13.2 Manual acceptance (maps to assignment checklist)
- [ ] Live URL opens in an incognito window without help
- [ ] Paths render correctly on all three minimaps
- [ ] Human vs bot visibly different
- [ ] Kill, death, loot, storm markers distinct and toggleable
- [ ] Map, date, match filters work and combine
- [ ] Playback shows match progression and respects death times
- [ ] Heatmaps for traffic, kills, deaths work and respond to filters
- [ ] Edge cases: bot-only match, 1-human match, 2-human match, multi-day match, GrandRift, empty filter
- [ ] ARCHITECTURE.md covers mapping, assumptions, tradeoffs
- [ ] INSIGHTS.md has 3 insights with evidence, actionability and designer relevance
- [ ] README has stack, setup, env vars (none), and a walkthrough (screenshots, GIF or video link)

---

## 14. Delivery plan

| Day | Output | Gate |
|---|---|---|
| 1 | Environment, `preprocess.py`, validation report, resized maps | Counts in 13.1 match |
| 2 | Canvas view of one match on the minimap; **first Vercel deploy** | Live URL; path looks correct |
| 3 | Human/bot, markers, filters, playback, heatmaps | FR MUSTs complete |
| 4 | Edge cases, polish (SHOULDs), then **insight analysis** | 3 insights backed by numbers |
| 5 | README, ARCHITECTURE.md, INSIGHTS.md, final QA, submit | Section 13.2 all ticked |

Scope rule: finish and verify each MUST before starting the next; SHOULDs only after all MUSTs pass; protect Day 4 for insights.

---

## 15. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Timestamp interpretation wrong | Playback unusable | Evidence-based decision (3.4), show duration sanity in report, document as ⚠️ |
| Lockdown 9000 px / 11.8 MB image slows load | Bad first impression | Resize to ≤2048 px WebP at build time |
| Heatmap over many matches slow | Laggy filters | Precomputed per (map, day) grids; summed client-side |
| Sparse human-vs-human data | Empty "kill zone" view | Define kills/deaths from bot combat too; disclose in UI and INSIGHTS |
| Single-player matches limit multi-player playback | Weaker "match unfolds" story | Show bots with the human when present; make Explore mode the default |
| Over-building | Unfinished MUSTs | Strict priority tiers; one feature at a time |
| Insights get no time | Lower evaluation on product thinking | Day 4 reserved; insights drafted from tool plus pandas stats |
| Deployment failure late | No live link | Deploy on Day 2; redeploy each push |
| Unexplained 1,243 vs 1,242 | Hidden data bug | Log and resolve in P11 before frontend work |

---

## 16. Open items to resolve during implementation
1. Identify the file behind the 1,243 vs 1,242 discrepancy (N8).
2. Confirm event semantics in bot-owned files (N9) and decide final labels.
3. Decide how to show the 3 PvP pairs, where one `user_id` holds both `Kill` and `Killed` (N4).
4. Confirm whether the 3 numeric IDs that emit `Position` are genuinely bots (N1).
5. Decide the walkthrough format (README GIFs recommended).

---

## 17. Glossary
| Term | Meaning |
|---|---|
| UV | Normalized map coordinates, 0 to 1 on each axis |
| Journey | One player's events in one match (one file) |
| Match mode / Explore mode | Single-match playback vs aggregate heatmap/marker view |
| Sample | One Position/BotPosition row, about every 5 s |
| Flagged duplicate | Row identical to another on user, match, ts, event, x, z |
