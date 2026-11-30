# LILA BLACK — Level Design & Gameplay Insights

All findings below were discovered using the LILA Visualizer and verified directly against the preprocessed telemetry (`796` matches, `89,104` raw rows, duplicates excluded) via [`scripts/insights.py`](scripts/insights.py).

---

## Insight 1: Late-Game (`t ≥ 650s`) Storm Mortality Is `2.65×` Higher on Lockdown (`45.9%`) Than AmbroseValley (`17.3%`)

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

## Insight 3: Telemetry Exports 1 Human File & Median `0` Bot Files Per Match (Blocking PvP Analysis), While Lockdown Paces Slower Than AmbroseValley

- **What caught our eye:** Filtering the Match Vault showed `779 / 796` matches (`97.86%`) with `1` human and `744 / 796` (`93.5%`, median `0`) with `0` bot trajectory files — yet aggregate events contain **`2,415` `BotKill` events**, proving bots were active in-match even when their trajectory files were absent.
- **Proof in the data:**
  - **Data-capture limitation:** `779` (`97.86%`) matches record 1 human trajectory file, `16` (`2.01%`) record 0 humans, `1` (`0.13%`) records 2 humans, and **`744` (`93.5%`, median `0`) record 0 bot files**, even though `2,415` `BotKill` and `700` `BotKilled` events occur (vs. `3` anomalous same-actor `Kill`/`Killed` pairs). Thus **this dataset reflects telemetry export scope (1 human per match + partial bot logging), not true lobby size**, so PvP sightlines cannot be evaluated here.
  - **Cross-map pacing comparison:** `Lockdown` (`n = 171`) has longer median journeys (`448s` vs `362s` on `AmbroseValley`, `n = 566`), lower loot/match (`11.06` vs `15.88`), and slightly lower kills/match (`2.43` vs `3.13`). `GrandRift` (`n = 59`, small 5-day sample) averages `3.22` kills/match and `12.76` loot/match (`42.1%` of kills in top 5 sectors, though raw cell coverage `11.6%` tracks `n = 59` sample size).
- **Actionable items:**
  - Before using this pipeline for PvP cover or third-party timing audits, enable multi-actor match export (all human + bot trajectories per match) in telemetry capture, and collect `>150` matches on `GrandRift` before finalizing POI balance changes.
- **Metrics affected (Baseline → Target):**
  - **Multi-human + full-bot match export coverage:** `0.13%` multi-human / `6.5%` bot-file matches → **`100%`** for PvP/AI sightline playtests.
  - **Cross-map loot & combat pacing parity** (`Lockdown` `11.06` loot/match vs `AmbroseValley` `15.88`).
- **Why a Level Designer should care:** Mistaking single-human telemetry capture for "solo lobbies" or comparing an `n = 59` map against an `n = 566` map leads to invalid PvP cover and spawn-spacing decisions.
