"""Multi-Lake Basin Registry for GlacioHawk (Nepal & Sikkim Himalayas)."""

from typing import Any, Dict, List

BASIN_CONFIGS: Dict[str, Dict[str, Any]] = {
    "Thame_Tarn": {
        "lat": 27.858,
        "lon": 86.588,
        "elev_m": 4855,
        "basin": "Dudh Koshi (Nepal)",
        "station": {"name": "Thame Ridge Pad", "lat": 27.835, "lon": 86.602, "elev_m": 4420, "dist_km": 2.9, "power_mode": "Solar PV 600W + LiFePO4 + Micro-Hydro Tie", "line_clearance_m": 65, "shelter_temp_c": 18.0, "soc_pct": 94},
        "edges": [
            ("Thame_Tarn", "Thame_Village"),
            ("Thame_Village", "Namche_Confluence"),
            ("Namche_Confluence", "Jorsalle"),
            ("Jorsalle", "Phakding"),
            ("Phakding", "Lukla_Valley"),
        ],
        "villages": [
            {"village": "Thame_Village", "distance_km": 7.96, "earliest_min": 3.4, "typical_min": 4.5, "elev_m": 3800},
            {"village": "Namche_Confluence", "distance_km": 17.46, "earliest_min": 9.9, "typical_min": 13.2, "elev_m": 3440},
            {"village": "Jorsalle", "distance_km": 19.72, "earliest_min": 11.4, "typical_min": 15.3, "elev_m": 2740},
            {"village": "Phakding", "distance_km": 23.43, "earliest_min": 14.0, "typical_min": 18.7, "elev_m": 2610},
            {"village": "Lukla_Valley", "distance_km": 38.58, "earliest_min": 24.9, "typical_min": 33.4, "elev_m": 2450},
        ],
    },
    "Tsho_Rolpa": {
        "lat": 27.861,
        "lon": 86.476,
        "elev_m": 4580,
        "basin": "Rolwaling / Tama Koshi (Nepal)",
        "station": {"name": "Na Gaon Upper Ridge Pad", "lat": 27.868, "lon": 86.448, "elev_m": 4240, "dist_km": 2.8, "power_mode": "Off-Grid Solar PV 600W + Heated LiFePO4", "line_clearance_m": None, "shelter_temp_c": 17.5, "soc_pct": 91},
        "edges": [
            ("Tsho_Rolpa", "Na_Gaon"),
            ("Na_Gaon", "Beding"),
            ("Beding", "Simigaon"),
            ("Simigaon", "Gongar_Khola"),
            ("Gongar_Khola", "Busti_Powerhouse"),
        ],
        "villages": [
            {"village": "Na_Gaon", "distance_km": 5.2, "earliest_min": 2.8, "typical_min": 4.0, "elev_m": 4180},
            {"village": "Beding", "distance_km": 14.5, "earliest_min": 8.5, "typical_min": 12.0, "elev_m": 3690},
            {"village": "Simigaon", "distance_km": 28.0, "earliest_min": 18.0, "typical_min": 25.0, "elev_m": 2000},
            {"village": "Gongar_Khola", "distance_km": 36.4, "earliest_min": 24.0, "typical_min": 33.0, "elev_m": 1350},
            {"village": "Busti_Powerhouse", "distance_km": 54.0, "earliest_min": 38.0, "typical_min": 52.0, "elev_m": 880},
        ],
    },
    "Imja_Tsho": {
        "lat": 27.899,
        "lon": 86.929,
        "elev_m": 5004,
        "basin": "Imja Khola / Dudh Koshi (Nepal)",
        "station": {"name": "Chhukung N Ridge Pad", "lat": 27.902, "lon": 86.885, "elev_m": 4780, "dist_km": 4.3, "power_mode": "Off-Grid Solar PV 600W + Heated LiFePO4", "line_clearance_m": None, "shelter_temp_c": 16.5, "soc_pct": 89},
        "edges": [
            ("Imja_Tsho", "Chhukung"),
            ("Chhukung", "Dingboche"),
            ("Dingboche", "Pangboche"),
            ("Pangboche", "Tengboche"),
            ("Tengboche", "Namche_Confluence"),
        ],
        "villages": [
            {"village": "Chhukung", "distance_km": 6.5, "earliest_min": 3.5, "typical_min": 5.0, "elev_m": 4730},
            {"village": "Dingboche", "distance_km": 11.2, "earliest_min": 6.8, "typical_min": 9.5, "elev_m": 4410},
            {"village": "Pangboche", "distance_km": 18.4, "earliest_min": 12.0, "typical_min": 16.5, "elev_m": 3985},
            {"village": "Tengboche", "distance_km": 23.8, "earliest_min": 16.0, "typical_min": 22.0, "elev_m": 3860},
            {"village": "Namche_Confluence", "distance_km": 32.5, "earliest_min": 23.0, "typical_min": 31.0, "elev_m": 3440},
        ],
    },
    "South_Lhonak": {
        "lat": 27.912,
        "lon": 88.194,
        "elev_m": 5200,
        "basin": "Teesta Basin (Sikkim, India)",
        "station": {"name": "Lhonak Safe Terrace Pad", "lat": 27.895, "lon": 88.225, "elev_m": 4820, "dist_km": 3.6, "power_mode": "Off-Grid Solar PV 600W + Heated LiFePO4", "line_clearance_m": None, "shelter_temp_c": 16.0, "soc_pct": 92},
        "edges": [
            ("South_Lhonak", "Lhonak_Valley"),
            ("Lhonak_Valley", "Chungthang_Dam"),
            ("Chungthang_Dam", "Mangan"),
            ("Mangan", "Dikchu"),
            ("Dikchu", "Singtam"),
        ],
        "villages": [
            {"village": "Lhonak_Valley", "distance_km": 18.0, "earliest_min": 8.0, "typical_min": 12.0, "elev_m": 4200},
            {"village": "Chungthang_Dam", "distance_km": 48.0, "earliest_min": 24.0, "typical_min": 34.0, "elev_m": 1790},
            {"village": "Mangan", "distance_km": 74.0, "earliest_min": 42.0, "typical_min": 58.0, "elev_m": 956},
            {"village": "Dikchu", "distance_km": 94.0, "earliest_min": 56.0, "typical_min": 78.0, "elev_m": 620},
            {"village": "Singtam", "distance_km": 116.0, "earliest_min": 74.0, "typical_min": 102.0, "elev_m": 410},
        ],
    },
}


def get_basin_config(lake_id: str) -> Dict[str, Any]:
    return BASIN_CONFIGS.get(lake_id, BASIN_CONFIGS["Thame_Tarn"])
