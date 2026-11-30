"""
Dynamic, zero-hardcode preprocessing pipeline for LILA BLACK telemetry.

Auto-discovers:
  - Day folders matching ^[A-Za-z]+_\\d+$ and derives ISO dates from UTC telemetry median
  - Map coordinate configs (scale, origin_x, origin_z) parsed from input README.md (or map_config.json)
  - Minimap images in <input>/minimaps/ (<MapId>_Minimap.*)
  - Event vocabulary & actor classification (user_id regex ^\\d+$ = bot)

Exports into <output>/:
  - data/index.json                  (maps metadata + days summary + match summaries)
  - data/matches/<match_id>.json     (lazy-loaded per-match 3D trajectories & events)
  - data/aggregate/<map>_<day>.json  (non-position 3D events for Explore mode)
  - data/heatmaps/<map>_<day>.json   (128x128 sparse spatial grids)
  - data/terrain/<map_id>.json       (256x256 reconstructed 3D elevation heightfields)
  - data/report.json                 (dynamic validation & anomaly report)
  - maps/<map>.webp                  (aspect-preserved <= 2048px WebP minimaps)
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq
from PIL import Image

EVENT_CODE_RULES = {
    "Kill": "K",
    "BotKill": "BK",
    "Killed": "D",
    "BotKilled": "BD",
    "KilledByStorm": "S",
    "Loot": "L",
}
POSITION_EVENTS = {"Position", "BotPosition"}
KILL_EVENTS = {"Kill", "BotKill"}
DEATH_EVENTS = {"Killed", "BotKilled", "KilledByStorm"}
GRID_SIZE = 128
TERRAIN_GRID = 256
MINIMAP_MAX_PX = 2048


def resolve_input_dir(requested: str | None) -> Path:
    if requested:
        p = Path(requested)
        if p.exists():
            return p
        raise FileNotFoundError(f"Input directory not found: {p}")

    for candidate in [
        Path("data/raw/player_data"),
        Path("data/raw"),
        Path("player_data/player_data"),
    ]:
        if candidate.exists() and (candidate / "minimaps").exists():
            return candidate
    raise FileNotFoundError("Could not locate player_data input directory.")


def parse_map_config(raw_dir: Path) -> dict[str, dict[str, float]]:
    """Parse Map Configuration markdown table from README.md (or fallback to map_config.json)."""
    config: dict[str, dict[str, float]] = {}
    readme_path = raw_dir / "README.md"
    if readme_path.exists():
        text = readme_path.read_text(encoding="utf-8", errors="ignore")
        table_row_re = re.compile(
            r"^\|\s*([A-Za-z0-9_-]+)\s*\|\s*(-?\d+(?:\.\d+)?)\s*\|\s*(-?\d+(?:\.\d+)?)\s*\|\s*(-?\d+(?:\.\d+)?)\s*\|",
            re.MULTILINE,
        )
        for match in table_row_re.finditer(text):
            map_id, scale, ox, oz = match.groups()
            if map_id.lower() in ("map", "metric"):
                continue
            config[map_id] = {
                "scale": float(scale),
                "origin_x": float(ox),
                "origin_z": float(oz),
            }

    if not config:
        cfg_file = Path("scripts/map_config.json")
        if cfg_file.exists():
            config = json.loads(cfg_file.read_text(encoding="utf-8"))

    if not config:
        raise ValueError("Could not discover map coordinate configuration from README.md or scripts/map_config.json")
    return config


def discover_minimaps(raw_dir: Path, map_ids: list[str]) -> dict[str, Path]:
    minimaps_dir = raw_dir / "minimaps"
    if not minimaps_dir.exists():
        raise FileNotFoundError(f"Minimaps folder missing: {minimaps_dir}")

    found: dict[str, Path] = {}
    all_imgs = [p for p in sorted(minimaps_dir.iterdir()) if p.is_file() and not p.name.startswith(".")]
    for map_id in map_ids:
        matches = [p for p in all_imgs if p.name.lower().startswith(map_id.lower())]
        if not matches:
            raise FileNotFoundError(f"No minimap image found for map '{map_id}' in {minimaps_dir}")
        found[map_id] = matches[0]
    return found


def discover_parquet_files(raw_dir: Path) -> list[dict[str, str]]:
    folder_re = re.compile(r"^[A-Za-z]+_\d+$")
    files: list[dict[str, str]] = []
    for entry in sorted(os.listdir(raw_dir)):
        day_dir = raw_dir / entry
        if not day_dir.is_dir() or not folder_re.match(entry):
            continue
        for fname in sorted(os.listdir(day_dir)):
            if fname.startswith(".") or fname.lower() == "readme.md":
                continue
            fpath = day_dir / fname
            if fpath.is_file():
                files.append({"path": str(fpath), "day_folder": entry, "filename": fname})
    if not files:
        raise FileNotFoundError(f"No data files discovered under {raw_dir}")
    return files


def read_all_tables(files: list[dict[str, str]]) -> pd.DataFrame:
    frames = []
    errors = []
    for item in files:
        try:
            tbl = pq.read_table(item["path"])
            part = tbl.to_pandas()
            part["day_folder"] = item["day_folder"]
            part["source_file"] = item["filename"]
            frames.append(part)
        except Exception as exc:
            errors.append({"file": item["path"], "error": str(exc)})
    if errors:
        raise RuntimeError(f"Failed reading {len(errors)} files: {errors[:3]}")
    df = pd.concat(frames, ignore_index=True)
    if df.isna().sum().sum() > 0:
        raise ValueError("Unexpected null values encountered in telemetry")
    return df


def decode_events_and_time(df: pd.DataFrame) -> pd.DataFrame:
    df["event_str"] = df["event"].apply(
        lambda x: x.decode("utf-8") if isinstance(x, bytes) else str(x)
    )
    # Infer timestamp unit safely: if raw int64 is ~1e9 it's epoch seconds stored in ts[ms] slot;
    # if ~1e12 it's true epoch milliseconds.
    ts_raw = df["ts"].astype("int64")
    median_raw = float(ts_raw.median())
    if median_raw > 1e11:
        df["ts_epoch_s"] = (ts_raw // 1000).astype("int64")
    else:
        df["ts_epoch_s"] = ts_raw

    match_t0 = df.groupby("match_id")["ts_epoch_s"].transform("min")
    df["t"] = (df["ts_epoch_s"] - match_t0).astype("int64")
    assert (df["t"] >= 0).all(), "Negative relative match timestamps detected"

    # Derive canonical ISO date per folder from median UTC timestamp inside that folder
    folder_iso: dict[str, str] = {}
    for folder, grp in df.groupby("day_folder"):
        med_ts = int(grp["ts_epoch_s"].median())
        iso = datetime.datetime.fromtimestamp(med_ts, datetime.UTC).strftime("%Y-%m-%d")
        folder_iso[str(folder)] = iso
    df["day_iso"] = df["day_folder"].map(folder_iso)
    return df


def flag_actors_and_duplicates(df: pd.DataFrame) -> tuple[pd.DataFrame, int, int]:
    # Bot classification strictly by user_id (digits only)
    df["is_bot"] = df["user_id"].astype(str).str.match(r"^\d+$")
    df["is_dup"] = df.duplicated(
        subset=["user_id", "match_id", "ts_epoch_s", "event_str", "x", "z"],
        keep="first",
    )
    flagged_dups = int(df["is_dup"].sum())
    pos_mask = df["event_str"].isin(POSITION_EVENTS)
    collapsed_pos = int((pos_mask & df["is_dup"]).sum())
    df_clean = df[~(pos_mask & df["is_dup"])].reset_index(drop=True)
    return df_clean, flagged_dups, collapsed_pos


def project_uv(
    df: pd.DataFrame, map_config: dict[str, dict[str, float]]
) -> tuple[pd.DataFrame, dict[str, dict[str, list[float]]], dict[str, dict[str, float]]]:
    uv_ranges: dict[str, dict[str, list[float]]] = {}
    y_bounds: dict[str, dict[str, float]] = {}
    unknown_maps = set(df["map_id"].unique()) - set(map_config.keys())
    if unknown_maps:
        raise ValueError(f"Maps in data missing from config: {unknown_maps}")

    for map_name, cfg in map_config.items():
        mask = df["map_id"] == map_name
        if not mask.any():
            continue
        u = ((df.loc[mask, "x"].astype("float64") - cfg["origin_x"]) / cfg["scale"]).round(4)
        v = ((df.loc[mask, "z"].astype("float64") - cfg["origin_z"]) / cfg["scale"]).round(4)
        y_vals = df.loc[mask, "y"].astype("float64")
        y_min = float(y_vals.min())
        y_max = float(y_vals.max())
        y_norm = ((y_vals - y_min) / cfg["scale"]).round(5)
        assert u.between(0.0, 1.0).all(), f"{map_name} u out of [0,1]"
        assert v.between(0.0, 1.0).all(), f"{map_name} v out of [0,1]"
        df.loc[mask, "u"] = u
        df.loc[mask, "v"] = v
        df.loc[mask, "y_norm"] = y_norm
        uv_ranges[map_name] = {
            "u": [float(u.min()), float(u.max())],
            "v": [float(v.min()), float(v.max())],
        }
        y_bounds[map_name] = {"yMin": round(y_min, 3), "yMax": round(y_max, 3)}
    return df, uv_ranges, y_bounds


def build_matches_and_days(df: pd.DataFrame) -> tuple[pd.DataFrame, list[dict], list[dict]]:
    day_counts = (
        df.groupby(["match_id", "day_iso"])
        .size()
        .reset_index(name="n")
        .sort_values(["match_id", "n", "day_iso"], ascending=[True, False, True])
    )
    primary = (
        day_counts.groupby("match_id", as_index=False)
        .first()[["match_id", "day_iso"]]
        .rename(columns={"day_iso": "primary_date"})
    )
    df = df.merge(primary, on="match_id", how="left")

    matches_meta: list[dict] = []
    for match_id, grp in df.groupby("match_id", sort=True):
        humans = int(grp[~grp["is_bot"]]["user_id"].nunique())
        bots = int(grp[grp["is_bot"]]["user_id"].nunique())
        dur = int(grp["t"].max())
        non_dup = ~grp["is_dup"]
        kills = int((grp["event_str"].isin(KILL_EVENTS) & non_dup).sum())
        deaths = int((grp["event_str"].isin(DEATH_EVENTS) & non_dup).sum())
        storm = int(((grp["event_str"] == "KilledByStorm") & non_dup).sum())
        loot = int(((grp["event_str"] == "Loot") & non_dup).sum())
        matches_meta.append(
            {
                "id": str(match_id),
                "map": str(grp["map_id"].iloc[0]),
                "date": str(grp["primary_date"].iloc[0]),
                "dur": dur,
                "humans": humans,
                "bots": bots,
                "kills": kills,
                "deaths": deaths,
                "storm": storm,
                "loot": loot,
            }
        )

    matches_meta.sort(key=lambda m: (m["date"], m["dur"], m["id"]), reverse=True)

    # Dynamic day metadata + statistical partial-day detection
    day_match_counts: dict[str, int] = {}
    for m in matches_meta:
        day_match_counts[m["date"]] = day_match_counts.get(m["date"], 0) + 1

    median_daily = float(np.median(list(day_match_counts.values()))) if day_match_counts else 0.0
    days_meta: list[dict] = []
    for iso in sorted(day_match_counts.keys()):
        dt = datetime.date.fromisoformat(iso)
        cnt = day_match_counts[iso]
        days_meta.append(
            {
                "iso": iso,
                "label": dt.strftime("%b %d").replace(" 0", " "),
                "matches": cnt,
                "partial": bool(median_daily > 0 and cnt < 0.4 * median_daily),
            }
        )

    return df, matches_meta, days_meta


def resize_minimaps(
    minimap_paths: dict[str, Path],
    map_config: dict[str, dict[str, float]],
    y_bounds: dict[str, dict[str, float]],
    out_dir: Path,
) -> dict[str, dict]:
    maps_out = out_dir / "maps"
    maps_out.mkdir(parents=True, exist_ok=True)
    map_info: dict[str, dict] = {}

    for map_name, src_path in sorted(minimap_paths.items()):
        with Image.open(src_path) as img:
            orig_w, orig_h = img.size
            scale = MINIMAP_MAX_PX / max(orig_w, orig_h)
            new_w = round(orig_w * scale)
            new_h = round(orig_h * scale)
            resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
            out_path = maps_out / f"{map_name}.webp"
            resized.save(out_path, "WEBP", quality=90, method=6)
        cfg = map_config[map_name]
        yb = y_bounds.get(map_name, {"yMin": 0.0, "yMax": 0.0})
        map_info[map_name] = {
            "image": f"maps/{map_name}.webp",
            "w": int(new_w),
            "h": int(new_h),
            "scale": float(cfg["scale"]),
            "originX": float(cfg["origin_x"]),
            "originZ": float(cfg["origin_z"]),
            "yMin": float(yb["yMin"]),
            "yMax": float(yb["yMax"]),
        }
    return map_info


def export_terrain_heightfields(
    df: pd.DataFrame,
    map_info: dict[str, dict],
    out_dir: Path,
) -> None:
    """Reconstruct 256x256 telemetry-grounded heightfields per map via anchored harmonic diffusion."""
    terrain_dir = out_dir / "data" / "terrain"
    terrain_dir.mkdir(parents=True, exist_ok=True)
    g = TERRAIN_GRID

    for map_id, info in map_info.items():
        m_df = df[df["map_id"] == map_id]
        sum_grid = np.zeros((g, g), dtype=np.float64)
        cnt_grid = np.zeros((g, g), dtype=np.int32)

        cols = np.clip((m_df["u"].to_numpy() * g).astype(np.int32), 0, g - 1)
        rows = np.clip(((1.0 - m_df["v"].to_numpy()) * g).astype(np.int32), 0, g - 1)
        yn = m_df["y_norm"].to_numpy(dtype=np.float64)

        np.add.at(sum_grid, (rows, cols), yn)
        np.add.at(cnt_grid, (rows, cols), 1)

        observed = cnt_grid > 0
        mean_val = float(yn.mean()) if len(yn) else 0.0
        height = np.full((g, g), mean_val, dtype=np.float64)
        height[observed] = sum_grid[observed] / cnt_grid[observed]

        # Multi-pass 8-neighbor diffusion keeping observed telemetry cells anchored
        for _ in range(180):
            padded = np.pad(height, 1, mode="edge")
            neighbors = (
                padded[:-2, 1:-1] + padded[2:, 1:-1] + padded[1:-1, :-2] + padded[1:-1, 2:]
                + 0.7071 * (padded[:-2, :-2] + padded[:-2, 2:] + padded[2:, :-2] + padded[2:, 2:])
            ) / (4.0 + 4.0 * 0.7071)
            height[~observed] = neighbors[~observed]

        # Gentle 2-pass 3x3 smoothing to remove discrete grid stair-stepping
        for _ in range(2):
            p = np.pad(height, 1, mode="edge")
            height = (
                4.0 * p[1:-1, 1:-1]
                + 2.0 * (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:])
                + (p[:-2, :-2] + p[:-2, 2:] + p[2:, :-2] + p[2:, 2:])
            ) / 16.0

        flat = [round(float(val), 5) for val in height.ravel()]
        payload = {
            "map": map_id,
            "gridSize": g,
            "yMin": info["yMin"],
            "yMax": info["yMax"],
            "scale": info["scale"],
            "heights": flat,
        }
        (terrain_dir / f"{map_id}.json").write_text(
            json.dumps(payload, separators=(",", ":")), encoding="utf-8"
        )


def write_index(
    df: pd.DataFrame,
    matches_meta: list[dict],
    days_meta: list[dict],
    map_info: dict[str, dict],
    data_dir: Path,
) -> float:
    """Write index.json containing arena configs, days, and match catalog."""
    max_ts = int(df["ts_epoch_s"].max())
    gen_iso = datetime.datetime.fromtimestamp(max_ts, datetime.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    max_dur = max((m["dur"] for m in matches_meta), default=0)
    index_payload = {
        "generated": gen_iso,
        "maxDur": max_dur,
        "days": days_meta,
        "maps": map_info,
        "matches": matches_meta,
    }
    index_path = data_dir / "index.json"
    index_path.write_text(json.dumps(index_payload, separators=(",", ":")), encoding="utf-8")
    return round(index_path.stat().st_size / 1024.0, 2)


def write_match_files(df: pd.DataFrame, matches_dir: Path) -> float:
    """Write lazy-loaded per-match JSONs with [t, u, v, y_norm] trajectories and events."""
    max_match_kb = 0.0
    for match_id, match_df in df.groupby("match_id", sort=True):
        players = []
        player_groups = sorted(
            match_df.groupby("user_id"),
            key=lambda kv: (bool(kv[1]["is_bot"].iloc[0]), str(kv[0])),
        )
        for uid, p_df in player_groups:
            p_df = p_df.sort_values(["t", "event_str", "u", "v"])
            is_bot = bool(p_df["is_bot"].iloc[0])

            pos_rows = p_df[p_df["event_str"].isin(POSITION_EVENTS)]
            path_list = [
                [int(t), float(u), float(v), float(yn)]
                for t, u, v, yn in zip(pos_rows["t"], pos_rows["u"], pos_rows["v"], pos_rows["y_norm"])
            ]

            ev_rows = p_df[~p_df["event_str"].isin(POSITION_EVENTS)]
            ev_list = [
                [int(t), float(u), float(v), EVENT_CODE_RULES[ev_s], 1 if dup else 0, float(yn)]
                for t, u, v, ev_s, dup, yn in zip(
                    ev_rows["t"],
                    ev_rows["u"],
                    ev_rows["v"],
                    ev_rows["event_str"],
                    ev_rows["is_dup"],
                    ev_rows["y_norm"],
                )
                if ev_s in EVENT_CODE_RULES
            ]

            players.append({"uid": str(uid), "bot": is_bot, "path": path_list, "ev": ev_list})

        match_payload = {
            "id": str(match_id),
            "map": str(match_df["map_id"].iloc[0]),
            "date": str(match_df["primary_date"].iloc[0]),
            "dur": int(match_df["t"].max()),
            "players": players,
        }
        safe_name = str(match_id).replace("/", "_")
        m_path = matches_dir / f"{safe_name}.json"
        m_path.write_text(json.dumps(match_payload, separators=(",", ":")), encoding="utf-8")
        max_match_kb = max(max_match_kb, m_path.stat().st_size / 1024.0)
    return round(max_match_kb, 2)


def write_aggregates(grp_sorted: pd.DataFrame, map_id: str, day_iso: str, agg_dir: Path) -> None:
    """Write Explore-mode aggregate event JSON for a single (map, day) slice."""
    match_ids = sorted(grp_sorted["match_id"].unique().tolist())
    match_idx_map = {mid: i for i, mid in enumerate(match_ids)}
    ev_grp = grp_sorted[~grp_sorted["event_str"].isin(POSITION_EVENTS)]
    agg_ev = [
        [
            match_idx_map[mid],
            int(t),
            float(u),
            float(v),
            EVENT_CODE_RULES[ev_s],
            1 if bot else 0,
            1 if dup else 0,
            float(yn),
        ]
        for mid, t, u, v, ev_s, bot, dup, yn in zip(
            ev_grp["match_id"],
            ev_grp["t"],
            ev_grp["u"],
            ev_grp["v"],
            ev_grp["event_str"],
            ev_grp["is_bot"],
            ev_grp["is_dup"],
            ev_grp["y_norm"],
        )
        if ev_s in EVENT_CODE_RULES
    ]
    (agg_dir / f"{map_id}_{day_iso}.json").write_text(
        json.dumps(
            {"map": str(map_id), "day": str(day_iso), "matches": match_ids, "ev": agg_ev},
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )


def write_heatmaps(grp_sorted: pd.DataFrame, map_id: str, day_iso: str, heat_dir: Path) -> None:
    """Write sparse 128x128 spatial grids and 30s-bucketed traffic grids for a (map, day)."""
    grids = {
        "traffic_human": np.zeros(GRID_SIZE * GRID_SIZE, dtype=np.int32),
        "traffic_bot": np.zeros(GRID_SIZE * GRID_SIZE, dtype=np.int32),
        "kill": np.zeros(GRID_SIZE * GRID_SIZE, dtype=np.int32),
        "death": np.zeros(GRID_SIZE * GRID_SIZE, dtype=np.int32),
        "storm": np.zeros(GRID_SIZE * GRID_SIZE, dtype=np.int32),
        "loot": np.zeros(GRID_SIZE * GRID_SIZE, dtype=np.int32),
    }
    traffic_human_timed: dict[tuple[int, int], int] = {}
    traffic_bot_timed: dict[tuple[int, int], int] = {}

    for t_sec, u, v, ev_s, bot, dup in zip(
        grp_sorted["t"],
        grp_sorted["u"],
        grp_sorted["v"],
        grp_sorted["event_str"],
        grp_sorted["is_bot"],
        grp_sorted["is_dup"],
    ):
        col = min(max(int(u * GRID_SIZE), 0), GRID_SIZE - 1)
        row = min(max(int((1.0 - v) * GRID_SIZE), 0), GRID_SIZE - 1)
        idx = row * GRID_SIZE + col

        if ev_s in POSITION_EVENTS:
            t_bucket = (int(t_sec) // 30) * 30
            if bot:
                grids["traffic_bot"][idx] += 1
                traffic_bot_timed[(t_bucket, idx)] = traffic_bot_timed.get((t_bucket, idx), 0) + 1
            else:
                grids["traffic_human"][idx] += 1
                traffic_human_timed[(t_bucket, idx)] = traffic_human_timed.get((t_bucket, idx), 0) + 1
        elif not dup:
            if ev_s in KILL_EVENTS:
                grids["kill"][idx] += 1
            elif ev_s in ("Killed", "BotKilled"):
                grids["death"][idx] += 1
            elif ev_s == "KilledByStorm":
                grids["storm"][idx] += 1
                grids["death"][idx] += 1
            elif ev_s == "Loot":
                grids["loot"][idx] += 1

    heat_payload: dict = {"map": str(map_id), "day": str(day_iso)}
    for layer, arr in grids.items():
        nz = np.nonzero(arr)[0]
        heat_payload[layer] = [[int(i), int(arr[i])] for i in nz]

    heat_payload["traffic_human_t"] = [
        [tb, idx, cnt] for (tb, idx), cnt in sorted(traffic_human_timed.items())
    ]
    heat_payload["traffic_bot_t"] = [
        [tb, idx, cnt] for (tb, idx), cnt in sorted(traffic_bot_timed.items())
    ]

    (heat_dir / f"{map_id}_{day_iso}.json").write_text(
        json.dumps(heat_payload, separators=(",", ":")), encoding="utf-8"
    )


def export_static_assets(
    df: pd.DataFrame,
    matches_meta: list[dict],
    days_meta: list[dict],
    map_info: dict[str, dict],
    out_dir: Path,
) -> dict[str, float]:
    data_dir = out_dir / "data"
    matches_dir = data_dir / "matches"
    agg_dir = data_dir / "aggregate"
    heat_dir = data_dir / "heatmaps"
    for d in [matches_dir, agg_dir, heat_dir]:
        d.mkdir(parents=True, exist_ok=True)

    index_kb = write_index(df, matches_meta, days_meta, map_info, data_dir)
    max_match_kb = write_match_files(df, matches_dir)

    for (map_id, day_iso), grp in df.groupby(["map_id", "primary_date"], sort=True):
        grp_sorted = grp.sort_values(["match_id", "t", "event_str", "u", "v"])
        write_aggregates(grp_sorted, str(map_id), str(day_iso), agg_dir)
        write_heatmaps(grp_sorted, str(map_id), str(day_iso), heat_dir)

    return {"index_kb": index_kb, "max_match_kb": max_match_kb}


def write_report(
    raw_df: pd.DataFrame,
    df: pd.DataFrame,
    matches_meta: list[dict],
    days_meta: list[dict],
    flagged_dups: int,
    collapsed_pos: int,
    uv_ranges: dict,
    map_info: dict,
    size_stats: dict,
    files_count: int,
    out_dir: Path,
) -> None:
    durs = [m["dur"] for m in matches_meta]
    ev_counts = {k: int(v) for k, v in raw_df["event_str"].value_counts().items()}
    human_buckets = {"0": 0, "1": 0, "2+": 0}
    for m in matches_meta:
        bucket = "0" if m["humans"] == 0 else ("1" if m["humans"] == 1 else "2+")
        human_buckets[bucket] += 1

    sf_days = raw_df.groupby("source_file")["day_folder"].unique()
    dup_files = {k: v.tolist() for k, v in sf_days[sf_days.apply(len) > 1].items()}

    match_days = raw_df.groupby("match_id")["day_folder"].nunique()
    multi_breakdown = {
        mid: {str(d): int(c) for d, c in raw_df[raw_df["match_id"] == mid].groupby("day_folder").size().items()}
        for mid in match_days[match_days > 1].index.tolist()
    }

    num_pos = raw_df[raw_df["is_bot"] & (raw_df["event_str"] == "Position")]
    tiny = raw_df.groupby(["match_id", "user_id"]).size()
    tiny_list = [
        {"match_id": str(mid), "user_id": str(uid), "rows": int(cnt)}
        for (mid, uid), cnt in tiny[tiny <= 5].items()
    ]

    report = {
        "files_read": files_count,
        "rows_read": int(len(raw_df)),
        "rows_after_pos_dedupe": int(len(df)),
        "matches": len(matches_meta),
        "unique_humans": int(raw_df[~raw_df["is_bot"]]["user_id"].nunique()),
        "unique_bots": int(raw_df[raw_df["is_bot"]]["user_id"].nunique()),
        "days": days_meta,
        "event_counts": ev_counts,
        "flagged_duplicates": flagged_dups,
        "collapsed_position_duplicates": collapsed_pos,
        "uv_ranges": uv_ranges,
        "maps": map_info,
        "match_duration_s": {
            "min": int(min(durs)) if durs else 0,
            "median": float(np.median(durs)) if durs else 0.0,
            "max": int(max(durs)) if durs else 0,
        },
        "matches_by_human_count": human_buckets,
        "n1_numeric_ids_with_position": {
            "ids": sorted(num_pos["user_id"].unique().tolist()),
            "rows": int(len(num_pos)),
            "matches": int(num_pos["match_id"].nunique()),
        },
        "n5_multi_day_matches": multi_breakdown,
        "n8_duplicate_file_across_folders": dup_files,
        "n7_tiny_journeys_le_5_rows": tiny_list,
        "size_stats": size_stats,
    }
    report_path = out_dir / "data" / "report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Preprocessed {files_count} files -> {len(matches_meta)} matches ({len(days_meta)} days, {len(map_info)} maps)")
    print(f"Report written to {report_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Preprocess LILA BLACK telemetry")
    parser.add_argument("--input", default=None, help="Path to player_data directory")
    parser.add_argument("--output", default="public", help="Output static directory")
    args = parser.parse_args()

    raw_dir = resolve_input_dir(args.input)
    out_dir = Path(args.output)

    map_config = parse_map_config(raw_dir)
    files = discover_parquet_files(raw_dir)
    raw_df = read_all_tables(files)
    raw_df = decode_events_and_time(raw_df)
    df, flagged_dups, collapsed_pos = flag_actors_and_duplicates(raw_df)
    df, uv_ranges, y_bounds = project_uv(df, map_config)
    df, matches_meta, days_meta = build_matches_and_days(df)

    active_maps = sorted(df["map_id"].unique().tolist())
    minimap_paths = discover_minimaps(raw_dir, active_maps)
    map_info = resize_minimaps(minimap_paths, map_config, y_bounds, out_dir)
    export_terrain_heightfields(df, map_info, out_dir)
    size_stats = export_static_assets(df, matches_meta, days_meta, map_info, out_dir)
    write_report(
        raw_df,
        df,
        matches_meta,
        days_meta,
        flagged_dups,
        collapsed_pos,
        uv_ranges,
        map_info,
        size_stats,
        len(files),
        out_dir,
    )


if __name__ == "__main__":
    main()
