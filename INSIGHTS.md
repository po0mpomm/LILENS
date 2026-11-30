# LILA BLACK — Level Design & Gameplay Insights

All findings below were discovered using the LILA Visualizer and verified directly against the preprocessed telemetry (`796` matches, `89,104` raw rows, duplicates excluded) via [`scripts/insights.py`](scripts/insights.py).

---

## Insight 1: Late-Game (`t ≥ 640s`) Storm Mortality Is `2.86×` Higher on Lockdown (`47.2%`) Than AmbroseValley (`16.5%`)

- **Verify live in tool:** [Open Lockdown Storm Heatmap (`n=171`)](https://lilens.vercel.app/?map=Lockdown&layer=storm)
- **What caught our eye:** In Explore mode, `Lockdown` had the exact same raw storm death count (`17`) as `AmbroseValley` (`17`), despite having less than one-third as many matches (`171` vs `566`).
- **Proof in the data:**
  - **Overall rate:** `Lockdown` = `17 / 171` (**9.94%**) vs. `AmbroseValley` = `17 / 566` (**3.00%**, Fisher exact $p \approx 0.0005$; `GrandRift` = `5 / 59`, **8.47%**, smaller sample).
  - **Active-human denominator (`t ≥ 640s`):** Conditioning strictly on human players still reporting trajectories or events at `t ≥ 640s` (avoiding match-duration circularity), **`17 / 36` (`47.2%`)** on `Lockdown` die to the storm vs. **`17 / 103` (`16.5%`)** on `AmbroseValley` (`2.86×` higher), alongside longer median journeys (`448s` vs `362s`).
  - *(Note: `10/17` storm deaths fall in the NE quadrant `u ≥ 0.5, v ≥ 0.5`, which is not statistically significant against NE's `~44%` late-match human traffic baseline, $p \approx 0.23$, pointing to map-wide late-circle pacing rather than a single corner.)*
- **Actionable items:**
  - Soften late-phase (`t ≥ 640s`) storm closing speed or increase storm-warning lead time on `Lockdown` so late-surviving players have adequate traversal margin across the longer `448s` match arc.
- **Metrics affected (Baseline → Target):**
  - **Lockdown conditional `t ≥ 640s` storm mortality:** `47.2%` (`17/36`) → **`~16–20%`** (parity with `AmbroseValley`).
  - **Overall Lockdown storm death rate:** `9.94%` → **`~3–5%`**.
- **Why a Level Designer should care:** When nearly half of players still active past `10m 40s` die to the storm rather than combat, late-match pacing feels punitive and undermines gunplay-driven tension.

---

## Insight 2: AmbroseValley's Central Sectors (`21.3%` Kills on `8.1%` Traffic) Contrast With Spawn-Adjacent Early Looting (`102` Visits, `65s` Median)

- **Verify live in tool:** [Open AmbroseValley Loot vs. Kill (`n=566`)](https://lilens.vercel.app/?map=AmbroseValley&layer=loot)
- **What caught our eye:** Comparing **Kill** and **Loot** heatmaps on `AmbroseValley` (`566` matches) showed heavy combat density in three central 16×16 sectors while the far-west compound sector `(1,9)` (`u ∈ [0.0625, 0.125), v ∈ [0.5625, 0.625)`) showed intense loot (`474` pickups) and almost zero kills (`1`).
- **Proof in the data:**
  - **Central combat intensity vs. traffic baseline:** Three central 16×16 sectors — `(6,7)`, `(6,8)`, and `(8,7)` — hold **`377 / 1,774` kills (`21.3%`)** while carrying only **`2,856 / 35,429` (`8.1%`)** of human traffic (`2.6×` kill enrichment over traffic).
  - **Spawn-adjacent `(1,9)` loot vs. risk:** Tracking trajectories + events shows **`102` matches visited `(1,9)`** (`474` loot, `1` `BotKill`, `0` deaths). Adjacent sector `(0,8)` holds **`71` human spawns** (a top-5 spawn), and **median loot timestamp inside `(1,9)` is `65s`** — showing `(1,9)` is primarily **spawn-adjacent early-game looting**, not deep-raid farming.
- **Actionable items:**
  - Audit early-game (`0–90s`) bot encounter parity across all outer spawn pockets (`(0,8)` vs `(11,7)` `86` spawns / `(10,12)` `84` spawns) so `(0,8)` spawns experience comparable early PvE pressure without penalizing intended starter loot.
- **Metrics affected (Baseline → Target):**
  - **Sector `(1,9)` early-match PvE engagement:** `1/102` visits (`0.01` kills/visit) → parity with other outer spawn-adjacent sectors.
  - **Early-game (`<90s`) encounter consistency** across top-5 spawn clusters.
- **Why a Level Designer should care:** Distinguishing *intended spawn-adjacent starter loot* (`t ≈ 65s`) from true mid-raid safe farms prevents over-nerfing opening compounds, while normalizing kills by traffic (`21.3%` on `8.1%` traffic) pinpoints genuine combat funnels.

---

## Insight 3: GrandRift Combines Two Named Combat Hubs (`20.0%` Kills) With Quiet Outer POIs (`n = 59`, Low-Sample Caveat)

- **Verify live in tool:** [Open GrandRift Kill Chokes (`n=59`, Low Sample)](https://lilens.vercel.app/?map=GrandRift&layer=kill)
- **What caught our eye:** Filtering to `GrandRift` (`n = 59` matches) highlights two minimap-labeled hubs — **Mine Pit** and **Engineer's Quarters** — alongside outer POIs (`Burnt Zone`, `Maintenance Bay`) that log loot with almost no combat.
- **Proof in the data:**
  - **POI concentration (`n = 59`, small 5-day sample):** Together, **Mine Pit** (`(7,6)`, `22 / 190` = `11.6%`) and **Engineer's Quarters** (`(13,7)`, `16 / 190` = `8.4%`) account for **`38 / 190` (`20.0%`)** of GrandRift kills, while the top 5 16×16 sectors hold **`80 / 190` (`42.1%`)**. Multiple outer sectors record `17–24` loot pickups with only `0–2` kills.
  - **Baseline & caveat:** On `AmbroseValley`, the full-sample top-5 share is **`546 / 1,774` (`30.8%`)**, and 59-match subsamples fluctuate (`~29–43%`), so GrandRift's `42.1%` requires a larger sample (`n > 150`) before major layout changes. *(Also note `99.8%` of logged kills across the corpus are PvE.)*
- **Actionable items:**
  - Add patrolling bot squads or secondary traversal incentives along GrandRift's northern **Burnt Zone** and **Maintenance Bay** outer arcs to test whether outer-POI engagement rises, and validate on `n > 150` matches.
- **Metrics affected (Baseline → Target):**
  - **GrandRift top-5 sector kill concentration:** `42.1%` (`80/190`, `n=59`) → convergence toward `AmbroseValley` baseline (`~30–32%`) as sample grows.
  - **Outer-POI encounter rate** (`0–2` kills per sector → parity with mid-map sectors).
- **Why a Level Designer should care:** Checking whether outer POIs remain passive loot walks once sample size grows ensures level art across the map contributes to active combat pacing rather than only two hubs.
