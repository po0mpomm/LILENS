# LILA BLACK — Level Design & Gameplay Insights

All findings below were discovered using the LILA Visualizer (Explore Heatmaps + Match Playback) and verified directly against the preprocessed telemetry (`796` matches, `89,104` raw rows, duplicates excluded).

---

## Insight 1: Lockdown Has a 3.31× Higher Late-Match Storm Death Rate Than AmbroseValley

- **What caught our eye:** In Explore mode, `Lockdown` recorded the exact same raw count of storm deaths (`17`) as `AmbroseValley` (`17`), despite having less than one-third as many matches (`171` vs `566`).
- **Proof in the data:**
  - **Per-match storm mortality:** `Lockdown` = `17 / 171` (**9.94%**) vs. `AmbroseValley` = `17 / 566` (**3.00%**, Fisher exact $p \approx 0.0005$; `GrandRift` = `5 / 59`, **8.47%**, smaller sample).
  - **Match pacing & timing:** `Lockdown` matches run **86s longer** at the median (`448s` vs `362s` on `AmbroseValley`), and all `17` Lockdown storm deaths occur late (`t = 655s–824s`, median `761s` / `12m 41s`).
  - **Spatial caveat:** `10 / 17` (**58.8%**) occur in the Northeast quadrant (`u ≥ 0.5, v ≥ 0.5`), though that quadrant also carries `~44%` of late-match human traffic ($p \approx 0.23$ vs traffic baseline), pointing to a map-wide late-circle pacing issue concentrated around the busiest NE quarter.
- **Actionable items:**
  - Soften late-phase storm closing speed or add late-match traversal shortcuts out of Lockdown's NE industrial quadrant (`u ≥ 0.5, v ≥ 0.5`).
- **Metrics affected (Baseline → Target):**
  - **Lockdown storm death rate:** `9.94%` → **`3.0–5.0%`** (parity with `AmbroseValley`).
  - **Late-match (`t > 650s`) survivability** on `Lockdown`.
- **Why a Level Designer should care:** Losing players to the zone after surviving 11–13 minutes of combat creates high-frustration deaths unrelated to gunplay skill. Tuning late-circle pacing protects retention without altering combat density.

---

## Insight 2: AmbroseValley Combines a Central Combat Corridor (`21.3%` Kills) With an Extreme `474:1` Western Safe-Loot Outlier

- **What caught our eye:** Switching between **Kill** and **Loot** heatmaps on `AmbroseValley` (`566` matches) shows strong overall macro-alignment across non-empty 16×16 sectors, yet the far-western walled compound (`u ≈ 0.09, v ≈ 0.59`) glows hot on Loot while staying virtually dead on Kills.
- **Proof in the data:**
  - **Central river/town corridor:** The top 3 adjacent central 16×16 sectors — `(6,7)`, `(6,8)`, and `(8,7)` (`u ∈ [0.375, 0.5625]`, `v ∈ [0.4375, 0.5625]`) — account for **`377 / 1,774` kills (`21.3%`)**.
  - **Far-west compound outlier:** Inside 16×16 sector `(1,9)` (`u ∈ [0.0625, 0.125)`, `v ∈ [0.5625, 0.625)`), players visited across **87 matches** and collected **474 loot pickups** (`5.45` loot/visited match) with **only 1 `BotKill` (`0.011` kills/visited match) and 0 deaths** — a **`474:1`** loot-to-kill ratio vs. the map-wide baseline of **`5.07:1`** (`8,988` loot / `1,774` kills, `15.88` loot/match and `3.13` kills/match). *(Note: other outer sectors also lean safe, e.g. `546:4` and `264:4`, and static container-spawn counts are absent from telemetry; `(1,9)` is the sharpest zero-death extreme.)*
- **Actionable items:**
  - Add a patrolling bot squad at the western compound road exit (`u ≈ 0.09, v ≈ 0.59`) or shift a fraction of its container density inward toward central river bridges.
- **Metrics affected (Baseline → Target):**
  - **Sector `(1,9)` combat engagement:** `0.011` kills/visit → **`0.3–0.5` kills/visit** (`474:1` → **`15–25:1`** loot-to-kill).
  - **Risk-reward parity** and early-match encounter rate across outer POIs.
- **Why a Level Designer should care:** Extraction shooters rely on risk-reward tension. Uncontested outer loot runs let players farm safely while bypassing the central landmarks designers built for multi-squad conflict.

---

## Insight 3: `97.9%` Solo-Human Lobbies Prevent PvP Tuning While GrandRift Funnels `42.1%` of Kills Into 5 Sectors

- **What caught our eye:** Filtering matches by human/bot counts exposed a dataset-wide structural limit: almost zero PvP encounters exist in this 5-day sample, while on `GrandRift` (`n = 59` matches) nearly half of all combat clusters into a handful of minimap-labeled POIs.
- **Proof in the data:**
  - **Solo-human lobby composition:** Out of `796` matches, **`779` (`97.86%`) have exactly 1 human**, `16` (`2.01%`) are bot-only, and only **`1` (`0.13%`) has 2 humans**. Combat is **`99.8%` PvE** (`2,415 BotKill`, `700 BotKilled`, vs. `3` anomalous same-actor `Kill`/`Killed` pairs).
  - **GrandRift POI concentration (`n = 59`, small-sample caveat):** `42.1%` of GrandRift kills (`80 / 190`, `3.22` kills/match) fall inside the top 5 macro-sectors, led by minimap-labeled **Mine Pit** (`u ≈ 0.47, v ≈ 0.41`, `11.6%` of kills, `10.9%` of loot) and **Engineer's Quarters** (`u ≈ 0.84, v ≈ 0.47`, `8.4%` of kills). *(Note: raw `11.6%` grid coverage on GrandRift vs `30.0%` on AmbroseValley tracks sample size `n = 59` vs `566` — random 59-match Ambrose samples also cover `~10.9%` — so only POI concentration and lobby composition are actionable here.)*
- **Actionable items:**
  - Exclude solo-human PvE telemetry when tuning PvP cover/sniper sightlines; run dedicated multi-squad playtests before adjusting sightline balance, and add bot/loot pull along GrandRift's northern **Burnt Zone** & **Maintenance Bay** outer arcs.
- **Metrics affected (Baseline → Target):**
  - **Multi-human lobby share in playtest telemetry:** `0.13%` → **`>50%`** for PvP balance passes.
  - **GrandRift top-5 sector kill concentration:** `42.1%` → **`<30%`** as outer POIs gain encounters.
- **Why a Level Designer should care:** Calibrating PvP cover and spawn spacing from solo-PvE bot-kiting telemetry misleads sightline design, and over-concentrating action in 2 POIs leaves outer GrandRift geometry under-contested.
