# LILA BLACK — Level Design & Gameplay Insights

All findings below were discovered using the LILA Visualizer (Explore Heatmaps + Match Playback) and verified directly against the preprocessed telemetry (`796` matches, `89,104` raw rows, duplicates excluded).

---

## Insight 1: Lockdown's Northeast Chokepoint Drives a 3.3× Higher Storm Death Rate

- **What caught our eye:** While inspecting the **Storm** heatmap and per-map stat cards in Explore mode, `Lockdown` had the exact same raw number of storm deaths (`17`) as `AmbroseValley` (`17`), despite having less than one-third as many matches. Switching to `Lockdown` revealed those deaths heavily clustered in the upper-right industrial quadrants rather than spread evenly around the perimeter.
- **Proof in the data:**
  - **Per-match storm death rate:** `Lockdown` = `17 / 171` (**9.94%** of matches) vs. `AmbroseValley` = `17 / 566` (**3.00%** of matches) — **3.31× higher** (`GrandRift` = `5 / 59`, **8.47%**, smaller sample).
  - **Spatial clustering:** **10 of 17 (58.8%)** of `Lockdown` storm deaths occur in the **Northeast quadrant** (`u ≥ 0.5, v ≥ 0.5`, e.g. `(0.549, 0.752)`, `(0.817, 0.607)`, `(0.536, 0.724)`), directly adjacent to the impassable northern coastal bay and dense shipping/highway walls visible on `Lockdown_Minimap`.
  - **Timing:** All `17` Lockdown storm deaths happen late (`t = 655s–824s`, median `761s` / `12m 41s`), showing players survive the combat phase but fail the final extraction push.
- **Actionable recommendation & affected metrics:**
  - Open a traversable escape route or add a secondary extraction point accessible from Lockdown's Northeast industrial docks, or tune late-phase storm push speed when the zone sweeps across the northern bay edge.
  - **Metrics impacted:** Lockdown extraction completion rate, late-match storm mortality rate (target: reduce from `9.94%` toward `~3–5%`), and post-loot player frustration.
- **Why a Level Designer should care:** Dying to map geometry/storm pinches after surviving 12+ minutes feels unfair compared to losing a gunfight. Fixing this single Northeast traversal bottleneck protects player retention on Lockdown without altering combat pacing.

---

## Insight 2: AmbroseValley Has an Uncontested Western "Safe Loot Farm" (`474` Loot vs. `1` Kill)

- **What caught our eye:** Toggling between the **Loot** and **Kills** heatmaps on `AmbroseValley` showed strong overall alignment across central urban and river-crossing sectors (`Pearson r = 0.682` across 16×16 sectors). However, the walled compound on the far western edge (`u ≈ 0.09, v ≈ 0.59`) lit up brightly on the Loot heatmap while remaining almost completely cold on the Kills heatmap.
- **Proof in the data:**
  - Across `AmbroseValley`, the baseline ratio is `8,988` loot pickups to `1,774` kills (**5.1 loot per kill**), with `21.2%` of all kills (`377 / 1,774`) concentrated in the central river/town corridor (`u ≈ 0.41–0.53, v ≈ 0.47–0.53`).
  - Inside the far-west compound sector (`u ∈ [0.0625, 0.125)`, `v ∈ [0.5625, 0.625)`), players visited across **87 distinct matches** and logged **474 loot pickups** (`5.45` loot/visited match; 5.3% of all AmbroseValley loot) against **only 1 `BotKill` (`0.011` kills/visited match) and 0 deaths** (`474:1` loot-to-kill ratio vs. `15.88` loot/match and `3.13` kills/match map-wide). *(Note: static container-spawn counts are not in telemetry, so the actionable anomaly is near-zero combat across `87` match visits.)*
- **Actionable recommendation & affected metrics:**
  - Place a patrolling bot squad inside or along the road exit of the western walled compound (`u ≈ 0.09, v ≈ 0.59`), or shift a portion of its container density inward toward the central river bridges where combat naturally occurs.
  - **Metrics impacted:** Risk-reward parity per POI, early-match bot engagement rate, and economy inflation from zero-risk loot runs.
- **Why a Level Designer should care:** Extraction shooters depend on tension between loot reward and combat risk. Once players learn that an outer compound offers high loot volume with zero threat, match flow hollows out away from the central map landmarks designers want players contesting.

---

## Insight 3: `97.9%` Solo-Human Telemetry Masks PvP Sightlines — While GrandRift Hyper-Concentrates in 2 POIs

- **What caught our eye:** Filtering matches by human/bot counts and comparing Explore traffic across maps revealed two structural truths: nearly every match in this 5-day dataset is a solo human instance (`0` multi-squad PvP clashes), and `GrandRift` exhibits extreme traffic/combat funneling compared to `AmbroseValley`.
- **Proof in the data:**
  - **Match composition:** Out of `796` matches, **779 (97.86%) have exactly 1 human**, `16 (2.01%)` are bot-only (`0` humans), and only **1 match (0.13%) has 2 humans**. Combat is **99.8% PvE** (`2,415 BotKill` + `700 BotKilled` vs. just `3 Kill` / `3 Killed` pairs).
  - **Spatial concentration on GrandRift (`n = 59` matches — smaller 5-day sample vs. `566` on AmbroseValley):** Only **11.6%** of GrandRift's 128×128 grid cells record human movement (vs. **30.0%** on AmbroseValley), and **42.1% of all kills** fall inside just the top 5 macro-sectors — led by minimap-labeled **Mine Pit** (`u ≈ 0.47, v ≈ 0.41`, `11.6%` of kills, `10.9%` of loot) and **Engineer's Quarters** (`u ≈ 0.84, v ≈ 0.47`, `8.4%` of kills), with zero hardcoded landmark boxes in application code. Multiple outer sectors show high loot (`17–24` pickups) with `0–2` kills.
- **Actionable recommendation & affected metrics:**
  - Separate PvE bot-kiting telemetry from PvP balance evaluations (do not tune PvP cover or sniper lanes using solo-human lobbies), and on `GrandRift`, add secondary traversal incentives / bot encounters along the northern **Burnt Zone** and **Maintenance Bay** outer arcs to pull traffic out of the Mine Pit funnel.
  - **Metrics impacted:** Map surface utilization (`active cells %`), POI encounter diversity, and playtest lobby-fill validation.
- **Why a Level Designer should care:** Balancing cover, third-party angles, and spawn spacing based on solo-PvE data leads to miscalibrated PvP sightlines, while GrandRift's outer POIs risk becoming wasted level art if 42% of action collapses into Mine Pit and Engineer's Quarters.
