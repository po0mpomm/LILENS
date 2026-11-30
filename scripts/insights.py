"""
Reproduces every quantitative figure cited in INSIGHTS.md directly from public/data/.
Run: python scripts/insights.py
"""
from __future__ import annotations

import glob
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "public" / "data"


def main() -> None:
    index = json.loads((DATA_DIR / "index.json").read_text(encoding="utf-8"))
    matches = index["matches"]
    total_matches = len(matches)

    print("=== Insight 1: Overall & Conditional (t >= 650s) Storm Mortality ===")
    for name in ("AmbroseValley", "Lockdown", "GrandRift"):
        ms = [m for m in matches if m["map"] == name]
        storm = sum(m["storm"] for m in ms)
        ge650 = [m for m in ms if m["dur"] >= 650]
        st650 = sum(m["storm"] for m in ge650)
        med_dur = sorted(m["dur"] for m in ms)[len(ms) // 2]
        print(
            f"  {name} (n={len(ms)}): overall={storm}/{len(ms)} ({storm/len(ms)*100:.2f}%), "
            f"t>=650s={st650}/{len(ge650)} ({st650/max(1, len(ge650))*100:.1f}%), "
            f"median_dur={med_dur}s, kills/m={sum(m['kills'] for m in ms)/len(ms):.2f}, "
            f"loot/m={sum(m['loot'] for m in ms)/len(ms):.2f}"
        )

    print("\n=== Insight 2: AmbroseValley Corridor, Sector (1,9) Visits & (0,8) Spawns ===")
    av_files = [
        json.loads(Path(p).read_text(encoding="utf-8"))
        for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / "AmbroseValley_*.json")))
    ]
    av_kills = [e for fobj in av_files for e in fobj["ev"] if e[6] == 0 and e[4] in ("K", "BK")]
    top3_kills = sum(1 for e in av_kills if (int(e[2] * 16), int(e[3] * 16)) in ((8, 7), (6, 8), (6, 7)))
    print(f"  Top 3 central sectors (6,7),(6,8),(8,7): {top3_kills}/{len(av_kills)} ({top3_kills/len(av_kills)*100:.1f}%)")

    av_matches = [m["id"] for m in matches if m["map"] == "AmbroseValley"]
    visits_19 = 0
    loot_19 = 0
    kills_19 = 0
    deaths_19 = 0
    loot_t_19: list[int] = []
    spawn_sec: Counter[tuple[int, int]] = Counter()
    for mid in av_matches:
        md = json.loads((DATA_DIR / "matches" / f"{mid}.json").read_text(encoding="utf-8"))
        visited = False
        for p in md["players"]:
            if not p["bot"] and p["path"]:
                spawn_sec[(int(p["path"][0][1] * 16), int(p["path"][0][2] * 16))] += 1
            for pt in p["path"]:
                if int(pt[1] * 16) == 1 and int(pt[2] * 16) == 9:
                    visited = True
            for ev in p["ev"]:
                if ev[4] == 0 and int(ev[1] * 16) == 1 and int(ev[2] * 16) == 9:
                    visited = True
                    if ev[3] == "L":
                        loot_19 += 1
                        loot_t_19.append(ev[0])
                    elif ev[3] in ("K", "BK"):
                        kills_19 += 1
                    elif ev[3] in ("D", "BD", "S"):
                        deaths_19 += 1
        if visited:
            visits_19 += 1
    loot_t_19.sort()
    print(
        f"  Sector (1,9): {visits_19} visited matches, {loot_19} loot, "
        f"{kills_19} kills, {deaths_19} deaths, median_loot_t={loot_t_19[len(loot_t_19)//2]}s"
    )
    print(f"  Top 5 human spawn sectors: {spawn_sec.most_common(5)}")

    print("\n=== Insight 3: Telemetry Capture Scope (1-Human / Median 0 Bot Files) ===")
    solo_human = sum(1 for m in matches if m["humans"] == 1)
    bot_only = sum(1 for m in matches if m["humans"] == 0)
    multi_human = sum(1 for m in matches if m["humans"] >= 2)
    zero_bot_files = sum(1 for m in matches if m["bots"] == 0)
    bot_counts = sorted(m["bots"] for m in matches)
    print(
        f"  Matches={total_matches}: 1H={solo_human} ({solo_human/total_matches*100:.2f}%), "
        f"0H={bot_only} ({bot_only/total_matches*100:.2f}%), 2+H={multi_human} ({multi_human/total_matches*100:.2f}%)"
    )
    print(
        f"  Bot trajectory files: median={bot_counts[total_matches//2]}, "
        f"zero-bot-file matches={zero_bot_files}/{total_matches} ({zero_bot_files/total_matches*100:.1f}%)"
    )


if __name__ == "__main__":
    main()
