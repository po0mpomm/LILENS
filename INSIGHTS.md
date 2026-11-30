# LILA BLACK — Level Design & Gameplay Insights

All findings below were discovered using the LILA Visualizer and verified directly against the preprocessed telemetry (`796` matches, `89,104` raw rows, duplicates excluded) via [`scripts/insights.py`](scripts/insights.py).

---

## Insight 1: Late-Game (`t ≥ 650s`) Storm Mortality Is `2.65×` Higher on Lockdown (`45.9%`) Than AmbroseValley (`17.3%`)

- **Verify live in tool:** [Open Lockdown Storm Heatmap (`n=171`)](https://lilens.vercel.app/?map=Lockdown&layer=storm)

- **What caught our eye:** In Explore mode, `Lockdown` had the exact same raw storm death count (`17`) as `AmbroseValley` (`17`), despite having less than one-third as many matches (`171` vs `566`).
- **Proof in the data:**
  - **Overall rate:** `Lockdown` = `17 / 171` (**9.94%**) vs. `AmbroseValley` = `17 / 566` (**3.00%**, Fisher exact $p \approx 0.0005$; `GrandRift` = `5 / 59`, **8.47%**, smaller sample).
  - **Conditional late-game rate (`t ≥ 650s`):** Because all `17` Lockdown storm deaths occur at `t = 655s–824s` (median `761s`), conditioning on journeys that actually survive to `t ≥ 650s` shows **`17 / 37` (`45.9%`)** end in storm death on `Lockdown` vs. **`17 / 98` (`17.3%`)** on `AmbroseValley` — a **2.65×** higher late-game storm fatality rate, alongside longer median journey duration (`448s` vs `362s`).
  - *(Note: `10/17` storm deaths fall in the NE quadrant `u ≥ 0.5, v ≥ 0.5`, which is not statistically significant against NE's `~44%` late-match human traffic baseline, $p \approx 0.23$, pointing to map-wide late-circle pacing rather than a single corner.)*
- **Actionable items:**
  - Soften late-phase (`t ≥ 650s`) storm closing speed or increase storm-warning lead time on `Lockdown` so late-surviving players have adequate traversal margin across the longer `448s` match arc.
- **Metrics affected (Baseline → Target):**
  - **Lockdown conditional `t ≥ 650s` storm mortality:** `45.9%` (`17/37`) → **`~17–20%`** (parity with `AmbroseValley`).
  - **Overall Lockdown storm death rate:** `9.94%` → **`~3–5%`**.
- **Why a Level Designer should care:** When nearly half of players who survive past 11 minutes die to the storm rather than combat, late-match pacing feels punitive and undermines gunplay-driven tension.

---

## Insight 2: AmbroseValley Combines a Central Kill Corridor (`21.3%`) With Spawn-Adjacent Early Safe Looting (`102` Visits, `65s` Median)

- **Verify live in tool:** [Open AmbroseValley Loot vs. Kill (`n=566`)](https://lilens.vercel.app/?map=AmbroseValley&layer=loot)

- **What caught our eye:** Comparing **Kill** and **Loot** heatmaps on `AmbroseValley` (`566` matches) showed heavy combat centered on the river/town crossings while the far-west compound sector `(1,9)` (`u ∈ [0.0625, 0.125), v ∈ [0.5625, 0.625)`) showed intense loot density (`474` pickups) and almost zero kills (`1`).
- **Proof in the data:**
  - **Central river/town corridor:** The top 3 adjacent central 16×16 sectors — `(6,7)`, `(6,8)`, and `(8,7)` (`u ∈ [0.375, 0.5625]`, `v ∈ [0.4375, 0.5625]`) — hold **`377 / 1,774` kills (`21.3%`)**.
  - **Spawn-adjacent `(1,9)` loot vs. risk:** Tracking trajectories + events shows **`102` matches visited `(1,9)`** (`474` loot, `1` `BotKill`, `0` deaths). Checking first-position spawn points reveals **`71` human spawns in directly adjacent sector `(0,8)`** (a top-5 spawn), and **median loot timestamp inside `(1,9)` is `65s`** — proving `(1,9)` is primarily **spawn-adjacent early-game looting**, not deep-raid farming. *(Map-wide baseline: `8,988` loot / `1,774` kills = `5.07:1`, `15.88` loot/match and `3.13` kills/match.)*
- **Actionable items:**
  - Audit early-game (`0–90s`) bot encounter parity across all outer spawn pockets (`(0,8)` vs `(11,7)` `86` spawns / `(10,12)` `84` spawns) so `(0,8)` spawns experience comparable early PvE pressure without penalizing intended starter loot.
- **Metrics affected (Baseline → Target):**
  - **Sector `(1,9)` early-match PvE engagement:** `1/102` visits (`0.01` kills/visit) → parity with other outer spawn-adjacent sectors.
  - **Early-game (`<90s`) encounter consistency** across top-5 spawn clusters.
- **Why a Level Designer should care:** Distinguishing *intended spawn-adjacent starter loot* (`t ≈ 65s`) from true mid-raid safe farms prevents over-nerfing opening compounds, while ensuring every spawn lane delivers consistent early-game tension.

---

## Insight 3: GrandRift Concentrates `42.1%` of Kills Into 5 Sectors (`Mine Pit` & `Engineer's Quarters`) While Outer POIs Go Quiet (`n = 59`, Low-Sample Caveat)

- **Verify live in tool:** [Open GrandRift Kill Chokes (`n=59`, Low Sample)](https://lilens.vercel.app/?map=GrandRift&layer=kill)
- **What caught our eye:** Filtering to `GrandRift` (`n = 59` matches) shows nearly half of all combat clustering inside just two minimap-labeled hubs while outer loot POIs (`Burnt Zone`, `Maintenance Bay`) see almost no combat.
- **Proof in the data:**
  - **POI concentration (`n = 59`, small 5-day sample):** `42.1%` of GrandRift kills (`80 / 190`, `3.22` kills/match) fall inside the top 5 macro-sectors, led by **Mine Pit** (`u ≈ 0.47, v ≈ 0.41`, `11.6%` of kills, `10.9%` of loot) and **Engineer's Quarters** (`u ≈ 0.84, v ≈ 0.47`, `8.4%` of kills). Multiple outer sectors record `17–24` loot pickups with only `0–2` kills.
  - **Context & caveat:** Across the full corpus (`796` matches), `99.8%` of logged kills are PvE (`2,415 BotKill`, `700 BotKilled`), and `GrandRift`'s `n = 59` sample is `~10×` smaller than `AmbroseValley` (`n = 566`), so raw cell coverage (`11.6%`) tracks sample size rather than map emptiness.
- **Actionable items:**
  - Add patrolling bot squads or secondary traversal incentives along GrandRift's northern **Burnt Zone** and **Maintenance Bay** outer arcs to pull fights out of the `Mine Pit` funnel, and validate on `n > 150` matches.
- **Metrics affected (Baseline → Target):**
  - **GrandRift top-5 sector kill concentration:** `42.1%` (`80/190`) → **`<30%`** as outer POIs gain encounters.
  - **Outer-POI encounter rate** (`0–2` kills per sector → parity with mid-map sectors).
- **Why a Level Designer should care:** Over-concentrating action in 2 POIs turns outer level art into passive loot walks and creates predictable third-party funnels around `Mine Pit`.
