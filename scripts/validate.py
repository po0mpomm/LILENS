"""
Invariant-driven validation script verifying static assets in public/.
Zero hardcoded dataset counts: verifies mathematical consistency across index, matches, heatmaps, and images.
"""

from __future__ import annotations

import json
from pathlib import Path
from PIL import Image


def validate(public_dir: Path = Path("public")) -> None:
    data_dir = public_dir / "data"
    index = json.loads((data_dir / "index.json").read_text(encoding="utf-8"))
    report = json.loads((data_dir / "report.json").read_text(encoding="utf-8"))

    assert len(index["matches"]) == report["matches"] > 0
    assert len(index["days"]) > 0
    assert len(index["maps"]) > 0
    assert sum(d["matches"] for d in index["days"]) == len(index["matches"])

    # Verify minimap files exist and match index metadata dimensions
    for map_id, info in index["maps"].items():
        img_path = public_dir / info["image"]
        assert img_path.exists(), f"Missing minimap {img_path}"
        assert img_path.stat().st_size < 3 * 1024 * 1024
        with Image.open(img_path) as im:
            assert im.size == (info["w"], info["h"]), f"{map_id} dimension mismatch"
        assert max(info["w"], info["h"]) <= 2048
        assert info["scale"] > 0
        assert info["yMax"] >= info["yMin"]

        t_path = data_dir / "terrain" / f"{map_id}.json"
        assert t_path.exists(), f"Missing terrain heightfield {t_path}"
        t_data = json.loads(t_path.read_text(encoding="utf-8"))
        assert t_data["gridSize"] == 256
        assert len(t_data["heights"]) == 256 * 256
        assert all(isinstance(v, (int, float)) and v >= 0.0 for v in t_data["heights"])

    # Verify per-match JSON integrity against index.json
    for m in index["matches"]:
        safe_id = m["id"].replace("/", "_")
        m_path = data_dir / "matches" / f"{safe_id}.json"
        assert m_path.exists(), f"Missing match file {m_path}"
        m_data = json.loads(m_path.read_text(encoding="utf-8"))
        assert m_data["dur"] == m["dur"]
        assert m_data["map"] == m["map"]
        assert m_data["date"] == m["date"]

        kills = deaths = storm = loot = 0
        for p in m_data["players"]:
            for pt in p["path"]:
                assert len(pt) == 4
                assert 0 <= pt[0] <= m_data["dur"]
                assert 0.0 <= pt[1] <= 1.0 and 0.0 <= pt[2] <= 1.0
                assert pt[3] >= 0.0
            for ev in p["ev"]:
                t, u, v, code, dup, yn = ev
                assert 0 <= t <= m_data["dur"]
                assert 0.0 <= u <= 1.0 and 0.0 <= v <= 1.0
                assert yn >= 0.0
                if dup == 0:
                    if code in ("K", "BK"):
                        kills += 1
                    elif code in ("D", "BD"):
                        deaths += 1
                    elif code == "S":
                        storm += 1
                        deaths += 1
                    elif code == "L":
                        loot += 1
        assert kills == m["kills"]
        assert deaths == m["deaths"]
        assert storm == m["storm"]
        assert loot == m["loot"]

    # Verify aggregate and heatmap files match unique (map, date) pairs and event sums
    expected_pairs = {(m["map"], m["date"]) for m in index["matches"]}
    agg_files = list((data_dir / "aggregate").glob("*.json"))
    heat_files = list((data_dir / "heatmaps").glob("*.json"))
    assert len(agg_files) == len(expected_pairs)
    assert len(heat_files) == len(expected_pairs)

    total_kills = total_deaths = total_storm = total_loot = 0
    for hf in heat_files:
        h = json.loads(hf.read_text(encoding="utf-8"))
        total_kills += sum(c for _, c in h["kill"])
        total_deaths += sum(c for _, c in h["death"])
        total_storm += sum(c for _, c in h["storm"])
        total_loot += sum(c for _, c in h["loot"])
        for layer in ["traffic_human", "traffic_bot", "kill", "death", "storm", "loot"]:
            for idx, cnt in h[layer]:
                assert 0 <= idx < 128 * 128 and cnt > 0
        # Verify timed traffic buckets sum exactly to untimed traffic grids
        assert sum(c for _, _, c in h["traffic_human_t"]) == sum(c for _, c in h["traffic_human"])
        assert sum(c for _, _, c in h["traffic_bot_t"]) == sum(c for _, c in h["traffic_bot"])

    assert total_kills == sum(m["kills"] for m in index["matches"])
    assert total_deaths == sum(m["deaths"] for m in index["matches"])
    assert total_storm == sum(m["storm"] for m in index["matches"])
    assert total_loot == sum(m["loot"] for m in index["matches"])

    total_mb = sum(f.stat().st_size for f in public_dir.rglob("*") if f.is_file()) / (1024 * 1024)
    print(f"INVARIANT VALIDATION PASSED ({len(index['matches'])} matches, {total_mb:.2f} MB)")


if __name__ == "__main__":
    validate()
