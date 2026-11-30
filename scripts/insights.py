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

    print("=== Insight 1: Overall & Conditional (active human at t >= 640s) Storm Mortality ===")
    for name in ("AmbroseValley", "Lockdown", "GrandRift"):
        ms = [m for m in matches if m["map"] == name]
        storm = sum(m["storm"] for m in ms)
        active640 = 0
        storm640 = 0
        for m in ms:
            md = json.loads((DATA_DIR / "matches" / f"{m['id']}.json").read_text(encoding="utf-8"))
            for p in md["players"]:
                if p["bot"]:
                    continue
                if any(pt[0] >= 640 for pt in p["path"]) or any(ev[0] >= 640 for ev in p["ev"]):
                    active640 += 1
                    if any(ev[3] == "S" and ev[4] == 0 and ev[0] >= 640 for ev in p["ev"]):
                        storm640 += 1
        med_dur = sorted(m["dur"] for m in ms)[len(ms) // 2]
        print(
            f"  {name} (n={len(ms)}): overall={storm}/{len(ms)} ({storm/len(ms)*100:.2f}%), "
            f"active>=640s={storm640}/{active640} ({storm640/max(1, active640)*100:.1f}%), "
            f"median_dur={med_dur}s"
        )

    print("\n=== Insight 2: AmbroseValley Top-3 Kill Sectors vs. Traffic Baseline & Sector (1,9) ===")
    av_files = [
        json.loads(Path(p).read_text(encoding="utf-8"))
        for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / "AmbroseValley_*.json")))
    ]
    av_kills = [e for fobj in av_files for e in fobj["ev"] if e[6] == 0 and e[4] in ("K", "BK")]
    top3_kills = sum(1 for e in av_kills if (int(e[2] * 16), int(e[3] * 16)) in ((8, 7), (6, 8), (6, 7)))

    av_hm = [
        json.loads(Path(p).read_text(encoding="utf-8"))
        for p in sorted(glob.glob(str(DATA_DIR / "heatmaps" / "AmbroseValley_*.json")))
    ]
    tot_ht = 0
    top3_ht = 0
    for h in av_hm:
        for cell_idx, cnt in h["traffic_human"]:
            tot_ht += cnt
            row, col = divmod(cell_idx, 128)
            sx, sy = col // 8, 15 - (row // 8)
            if (sx, sy) in ((6, 7), (6, 8), (8, 7)):
                top3_ht += cnt
    print(
        f"  Top-3 sectors (6,7),(6,8),(8,7): {top3_kills}/{len(av_kills)} kills ({top3_kills/len(av_kills)*100:.1f}%) "
        f"vs {top3_ht}/{tot_ht} human traffic ({top3_ht/max(1, tot_ht)*100:.1f}%)"
    )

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

    print("\n=== Insight 3: GrandRift Top-5 POI Concentration vs. AmbroseValley Baseline ===")
    for mname in ("GrandRift", "AmbroseValley"):
        evs = [
            e
            for p in sorted(glob.glob(str(DATA_DIR / "aggregate" / f"{mname}_*.json")))
            for e in json.loads(Path(p).read_text(encoding="utf-8"))["ev"]
            if e[6] == 0 and e[4] in ("K", "BK")
        ]
        sec = Counter((int(e[2] * 16), int(e[3] * 16)) for e in evs)
        top5 = sec.most_common(5)
        top5_sum = sum(c for _, c in top5)
        print(f"  {mname}: kills={len(evs)}, top5={top5_sum} ({top5_sum/len(evs)*100:.1f}%), sectors={top5}")

    solo_human = sum(1 for m in matches if m["humans"] == 1)
    print(f"  Dataset solo-human files: {solo_human}/{total_matches} ({solo_human/total_matches*100:.2f}%), 99.8% PvE")


if __name__ == "__main__":
    main()
