"""Real Nepal Glacial Lake Observatory (Zenodo 17802333) GeoPackage Loader."""

import math
import os
import sqlite3
from typing import Dict, Optional

DEFAULT_GPKG = "data/glo_nepal_lakes.gpkg"
TABLE_NAME = '"s1_20172024_ntb_gloid_uniquelakes_v1.02"'

TARGET_LAKES = [
    {"lake_id": "Thame_Tarn", "lat": 27.858, "lon": 86.588, "fallback_basin": "Dudh Koshi (Nepal)", "fallback_elev": 4855},
    {"lake_id": "Tsho_Rolpa", "lat": 27.861, "lon": 86.476, "fallback_basin": "Rolwaling Valley", "fallback_elev": 4580},
    {"lake_id": "Imja_Tsho", "lat": 27.899, "lon": 86.929, "fallback_basin": "Khumbu Basin", "fallback_elev": 5004},
    {"lake_id": "South_Lhonak", "lat": 27.912, "lon": 88.194, "fallback_basin": "Teesta Basin (Sikkim)", "fallback_elev": 5200},
]


def _dist_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    return math.hypot((lat2 - lat1) * 111.0, (lon2 - lon1) * 111.0 * math.cos(math.radians(lat1)))


def load_glo_lake_records(gpkg_path: str = DEFAULT_GPKG) -> list:
    """Match target Himalayan lakes to nearest real GLO (2017-2024 S1) polygon stats."""
    rows = []
    if os.path.exists(gpkg_path):
        con = sqlite3.connect(gpkg_path)
        rows = con.execute(
            f"SELECT GLO_ID, COUNTRY, BASIN, CONNECTIVITY, LATITUDE, LONGITUDE, "
            f"ELEVATION_MEAN, AREA_DISSOLVED, EXPANSION_RATE, EXPANSION_UNCERTAINTY "
            f"FROM {TABLE_NAME} WHERE LATITUDE IS NOT NULL AND LONGITUDE IS NOT NULL"
        ).fetchall()
        con.close()

    out = []
    for t in TARGET_LAKES:
        best: Optional[tuple] = None
        best_d = 999.0
        for r in rows:
            d = _dist_km(t["lat"], t["lon"], float(r[4]), float(r[5]))
            if d < best_d:
                best_d = d
                best = r

        if best is not None and best_d <= 8.0:
            exp_rate = float(best[8] or 0.0)
            out.append({
                "lake_id": t["lake_id"],
                "glo_id": best[0],
                "basin": f"{best[2]} ({best[1]})",
                "connectivity": best[3],
                "lat": round(float(best[4]), 5),
                "lon": round(float(best[5]), 5),
                "elev_m": round(float(best[6]), 1),
                "area_km2": round(float(best[7]), 4),
                "expansion_rate_pct_yr": round(exp_rate, 3),
                "expansion_uncertainty": round(float(best[9] or 0.0), 3),
                "area_status": "WARNING" if exp_rate >= 2.0 else "NORMAL",
                "data_label": "REAL_GLO_S1_2017_2024",
                "level_status": "UNKNOWN",
            })
        else:
            out.append({
                "lake_id": t["lake_id"],
                "basin": t["fallback_basin"],
                "lat": t["lat"],
                "lon": t["lon"],
                "elev_m": t["fallback_elev"],
                "area_km2": None,
                "expansion_rate_pct_yr": None,
                "area_status": "UNKNOWN",
                "data_label": "UNKNOWN",
                "level_status": "UNKNOWN",
            })
    return out
