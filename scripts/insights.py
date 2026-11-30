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

    solo_human = sum(1 for m in matches if m["humans"] == 1)
    bot_only = sum(1 for m in matches if m["humans"] == 0)
    multi_human = sum(1 for m in matches if m["humans"] >= 2)

    print("=== Insight 1: Lockdown Storm Mortality ===")
    for name in ("AmbroseValley", "Lockdown", "GrandRift"):
        ms = [m for m in matches if m["map"] == name]
        storm = sum(m["storm"] for m in ms)
        med_dur = sorted(m["dur"] for m in ms)[len(ms) // 2]
        print(f"  {name}: {storm}/{len(ms)} ({storm/len(ms)*100:.2f}%), median dur={med_dur}s")

    ld_evs = [
        ev
        for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / "Lockdown_*.json")))
        for ev in json.loads(Path(p).read_text(encoding="utf-8"))["ev"]
        if ev[6] == 0
    ]
    ld_storm = [e for e in ld_evs if e[4] == "S"]
    ne_storm = [e for e in ld_storm if e[2] >= 0.5 and e[3] >= 0.5]
    print(f"  Lockdown NE storm cluster: {len(ne_storm)}/{len(ld_storm)} ({len(ne_storm)/len(ld_storm)*100:.1f}%)")

    print("\n=== Insight 2: AmbroseValley Corridor & Sector (1,9) ===")
    av_evs = [
        ev
        for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / "AmbroseValley_*.json")))
        for ev in json.loads(Path(p).read_text(encoding="utf-8"))["ev"]
        if ev[6] == 0
    ]
    av_files = [json.loads(Path(p).read_text(encoding="utf-8")) for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / "AmbroseValley_*.json")))]
    av_kills = [e for e in av_evs if e[4] in ("K", "BK")]
    top3_kills = sum(1 for e in av_kills if (int(e[2] * 16), int(e[3] * 16)) in ((8, 7), (6, 8), (6, 7)))
    print(f"  Top 3 central sectors (6,7),(6,8),(8,7): {top3_kills}/{len(av_kills)} ({top3_kills/len(av_kills)*100:.1f}%)")

    w_loot = 0
    w_kills = 0
    w_deaths = 0
    w_matches: set[str] = set()
    for fobj in av_files:
        for e in fobj["ev"]:
            if e[6] != 0:
                continue
            if int(e[2] * 16) == 1 and int(e[3] * 16) == 9:
                w_matches.add(fobj["matches"][e[0]])
                if e[4] == "L":
                    w_loot += 1
                elif e[4] in ("K", "BK"):
                    w_kills += 1
                elif e[4] in ("D", "BD", "S"):
                    w_deaths += 1
    print(f"  Sector (1,9): {len(w_matches)} matches, {w_loot} loot ({w_loot/len(w_matches):.2f}/visit), {w_kills} kills ({w_kills/len(w_matches):.3f}/visit), {w_deaths} deaths")

    print("\n=== Insight 3: Solo-Human Lobbies & GrandRift Concentration ===")
    print(f"  Total matches={total_matches}: 1H={solo_human} ({solo_human/total_matches*100:.2f}%), 0H={bot_only} ({bot_only/total_matches*100:.2f}%), 2+H={multi_human} ({multi_human/total_matches*100:.2f}%)")
    gr_evs = [
        ev
        for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / "GrandRift_*.json")))
        for ev in json.loads(Path(p).read_text(encoding="utf-8"))["ev"]
        if ev[6] == 0
    ]
    gr_kills = [e for e in gr_evs if e[4] in ("K", "BK")]
    gr_sec = Counter((int(e[2] * 16), int(e[3] * 16)) for e in gr_kills)
    top5_sum = sum(c for _, c in gr_sec.most_common(5))
    print(f"  GrandRift top-5 sector kills: {top5_sum}/{len(gr_kills)} ({top5_sum/len(gr_kills)*100:.1f}%)")


if __name__ == "__main__":
    main()
