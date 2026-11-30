import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import preprocess as pp  # noqa: E402


def _synthetic_df() -> pd.DataFrame:
    return pd.DataFrame(
        [
            # Human player in match-1 on Feb 10 (epoch seconds in ts[ms] slot)
            {
                "user_id": "human-alpha",
                "match_id": "match-1",
                "map_id": "AmbroseValley",
                "x": -301.45,
                "y": 110.0,
                "z": -355.55,
                "ts": 1770720000,
                "event": b"Position",
                "day_folder": "February_10",
                "source_file": "match-1.nakama-0",
            },
            # Exact duplicate Position row -> should be collapsed losslessly
            {
                "user_id": "human-alpha",
                "match_id": "match-1",
                "map_id": "AmbroseValley",
                "x": -301.45,
                "y": 110.0,
                "z": -355.55,
                "ts": 1770720000,
                "event": b"Position",
                "day_folder": "February_10",
                "source_file": "match-1.nakama-0",
            },
            # Bot (numeric user_id) killed by human-alpha
            {
                "user_id": "1379",
                "match_id": "match-1",
                "map_id": "AmbroseValley",
                "x": -200.0,
                "y": 118.0,
                "z": -250.0,
                "ts": 1770720045,
                "event": b"BotKilled",
                "day_folder": "February_10",
                "source_file": "match-1.nakama-0",
            },
            # Exact duplicate discrete event -> should be retained with is_dup=True
            {
                "user_id": "1379",
                "match_id": "match-1",
                "map_id": "AmbroseValley",
                "x": -200.0,
                "y": 118.0,
                "z": -250.0,
                "ts": 1770720045,
                "event": b"BotKilled",
                "day_folder": "February_10",
                "source_file": "match-1.nakama-0",
            },
            # Cross-folder duplicate match-2: 2 rows on Feb 11 vs 1 row on Feb 10
            {
                "user_id": "human-beta",
                "match_id": "match-2",
                "map_id": "AmbroseValley",
                "x": -100.0,
                "y": 120.0,
                "z": -150.0,
                "ts": 1770806400,
                "event": b"Position",
                "day_folder": "February_11",
                "source_file": "match-2.nakama-0",
            },
            {
                "user_id": "human-beta",
                "match_id": "match-2",
                "map_id": "AmbroseValley",
                "x": -90.0,
                "y": 122.0,
                "z": -140.0,
                "ts": 1770806460,
                "event": b"Loot",
                "day_folder": "February_11",
                "source_file": "match-2.nakama-0",
            },
            {
                "user_id": "human-beta",
                "match_id": "match-2",
                "map_id": "AmbroseValley",
                "x": -95.0,
                "y": 121.0,
                "z": -145.0,
                "ts": 1770720010,
                "event": b"Position",
                "day_folder": "February_10",
                "source_file": "match-2.nakama-0",
            },
        ]
    )


def test_pipeline_invariants_and_export(tmp_path: Path) -> None:
    map_cfg = {"AmbroseValley": {"scale": 900.0, "origin_x": -370.0, "origin_z": -473.0}}
    df = pp.decode_events_and_time(_synthetic_df())

    # 1. Timestamp inferred as epoch seconds (not ms)
    assert df["ts_epoch_s"].iloc[0] == 1770720000
    assert df["t"].min() == 0

    # 2. Bot regex ^\d+$ + duplicate collapse/flagging
    df_clean, flagged_dups, collapsed_pos = pp.flag_actors_and_duplicates(df)
    assert flagged_dups == 2
    assert collapsed_pos == 1
    assert len(df_clean) == 6
    assert bool(df_clean.loc[df_clean["user_id"] == "1379", "is_bot"].iloc[0]) is True
    assert bool(df_clean.loc[df_clean["user_id"] == "human-alpha", "is_bot"].iloc[0]) is False
    assert int(df_clean["is_dup"].sum()) == 1

    # 3. UV projection within [0, 1] and canonical AmbroseValley check
    df_uv, _, y_bounds = pp.project_uv(df_clean, map_cfg)
    assert df_uv["u"].between(0.0, 1.0).all()
    assert df_uv["v"].between(0.0, 1.0).all()
    first_u = float(df_uv.iloc[0]["u"])
    first_v = float(df_uv.iloc[0]["v"])
    assert abs(first_u - 0.0762) < 1e-4
    assert abs(first_v - 0.1305) < 1e-4

    # 4. Cross-folder duplicate assigned deterministically to majority day (Feb 11)
    df_final, matches_meta, days_meta = pp.build_matches_and_days(df_uv)
    m2 = next(m for m in matches_meta if m["id"] == "match-2")
    assert m2["date"] == "2026-02-11"

    # 5. Modular export helpers emit valid index, match, aggregate, and heatmap JSONs
    map_info = {
        "AmbroseValley": {
            "image": "maps/AmbroseValley.webp",
            "w": 2048,
            "h": 2048,
            "scale": 900.0,
            "originX": -370.0,
            "originZ": -473.0,
            **y_bounds["AmbroseValley"],
        }
    }
    stats = pp.export_static_assets(df_final, matches_meta, days_meta, map_info, tmp_path)
    assert stats["index_kb"] > 0
    idx = json.loads((tmp_path / "data" / "index.json").read_text(encoding="utf-8"))
    assert len(idx["matches"]) == 2
    assert (tmp_path / "data" / "matches" / "match-1.json").exists()
    assert (tmp_path / "data" / "aggregate" / "AmbroseValley_2026-02-10.json").exists()
    assert (tmp_path / "data" / "heatmaps" / "AmbroseValley_2026-02-10.json").exists()
