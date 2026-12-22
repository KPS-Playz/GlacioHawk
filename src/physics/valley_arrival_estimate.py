"""
Step 4: Downstream Arrival-Time Estimate (SIMULATION) — Thame Khola / Dudh Koshi Valley, Nepal.

- Extracts river path and bed slope S_0 from Copernicus DEM (via Open-Meteo Elevation API).
- Runs Low, Medium, and High flow scenarios using a clearly labelled kinematic wave-speed
  physics estimate (Manning's normal depth + Seddon celerity c = 5/3 * v).
- Reports earliest (High flow) and typical (Medium flow) arrival times at each village.
- Compares against documented timing of the 2024 Thame GLOF (~58 min to Namche confluence)
  and reports the raw untuned error.
- All outputs are explicitly labelled SIMULATION.
"""

import json
import math
import urllib.request
from typing import Dict, List


# River waypoints along Thame Khola -> Bhote Koshi -> Dudh Koshi (lat, lon, channel width m, Manning's n, label)
THAME_VALLEY_WAYPOINTS = [
    {"name": "Thame_Tarn_Outlet", "lat": 27.8580, "lon": 86.5880, "width_m": 22.0, "n": 0.065, "is_village": False},
    {"name": "Thame_Village",     "lat": 27.8320, "lon": 86.6520, "width_m": 28.0, "n": 0.060, "is_village": True},
    {"name": "Thomde_Reach",      "lat": 27.8220, "lon": 86.6780, "width_m": 32.0, "n": 0.058, "is_village": False},
    {"name": "Namche_Confluence", "lat": 27.8050, "lon": 86.7100, "width_m": 38.0, "n": 0.055, "is_village": True},
    {"name": "Jorsalle",          "lat": 27.7810, "lon": 86.7190, "width_m": 42.0, "n": 0.052, "is_village": True},
    {"name": "Phakding",          "lat": 27.7430, "lon": 86.7130, "width_m": 48.0, "n": 0.050, "is_village": True},
    {"name": "Lukla_Valley",      "lat": 27.6940, "lon": 86.7230, "width_m": 55.0, "n": 0.048, "is_village": True},
]

STATED_ASSUMPTIONS = [
    "Physics method: 1D steady kinematic wave-speed estimate (Manning's normal depth + Seddon celerity c = 5/3 * v), not full 2D HEC-RAS.",
    "Channel geometry: wide rectangular cross-section (hydraulic radius R ≈ depth h), width W = 22–55 m, Manning's n = 0.048–0.065.",
    "DEM source: Copernicus DEM elevations via Open-Meteo Elevation API; reach lengths use haversine * 1.15 valley sinuosity factor.",
    "Scenarios: Low=1,000 m3/s, Medium=2,400 m3/s (typical), High=5,000 m3/s (earliest). No parameters tuned to match historical timings.",
]


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(a))


def fetch_dem_elevations(waypoints: List[dict]) -> List[float]:
    lats = ",".join(str(w["lat"]) for w in waypoints)
    lons = ",".join(str(w["lon"]) for w in waypoints)
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}"
    with urllib.request.urlopen(url, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return [float(e) for e in data["elevation"]]


def compute_reach_geometry(waypoints: List[dict], elevations: List[float], sinuosity: float = 1.15) -> List[dict]:
    reaches = []
    cum_dist_m = 0.0
    # Enforce monotonic downstream elevation for bed slope stability
    mono_elev = list(elevations)
    for i in range(1, len(mono_elev)):
        mono_elev[i] = min(mono_elev[i], mono_elev[i - 1] - 1.0)

    for i in range(len(waypoints)):
        if i == 0:
            dx = 0.0
            slope = max(0.002, (mono_elev[0] - mono_elev[1]) / (haversine_m(waypoints[0]["lat"], waypoints[0]["lon"], waypoints[1]["lat"], waypoints[1]["lon"]) * sinuosity))
        else:
            dx = haversine_m(waypoints[i - 1]["lat"], waypoints[i - 1]["lon"], waypoints[i]["lat"], waypoints[i]["lon"]) * sinuosity
            dz = max(1.0, mono_elev[i - 1] - mono_elev[i])
            slope = max(0.002, dz / max(100.0, dx))
        cum_dist_m += dx
        reaches.append({
            **waypoints[i],
            "dem_elevation_m": elevations[i],
            "dx_m": dx,
            "cum_dist_km": cum_dist_m / 1000.0,
            "slope": slope,
        })
    return reaches


def kinematic_arrival_minutes(reaches: List[dict], discharge_m3s: float) -> List[dict]:
    """Computes cumulative arrival time (minutes) at each waypoint for a given Q (m3/s)."""
    cum_sec = 0.0
    out = []
    for i, r in enumerate(reaches):
        w, n, s = r["width_m"], r["n"], r["slope"]
        # Manning normal depth: h = (Q * n / (W * sqrt(S)))^(3/5)
        h = ((discharge_m3s * n) / (w * math.sqrt(s))) ** 0.6
        v = discharge_m3s / max(1e-3, w * h)
        celerity = (5.0 / 3.0) * v  # Seddon's law for wide rectangular channel
        if i > 0:
            cum_sec += r["dx_m"] / max(0.5, celerity)
        out.append({
            "name": r["name"],
            "is_village": r["is_village"],
            "cum_dist_km": round(r["cum_dist_km"], 2),
            "dem_elev_m": r["dem_elevation_m"],
            "slope": round(s, 4),
            "depth_m": round(h, 2),
            "celerity_mps": round(celerity, 2),
            "arrival_min": round(cum_sec / 60.0, 1),
        })
    return out


def run_valley_simulation() -> dict:
    elevations = fetch_dem_elevations(THAME_VALLEY_WAYPOINTS)
    reaches = compute_reach_geometry(THAME_VALLEY_WAYPOINTS, elevations)

    scenarios = {
        "low_1000_m3s": kinematic_arrival_minutes(reaches, 1000.0),
        "medium_2400_m3s": kinematic_arrival_minutes(reaches, 2400.0),
        "high_5000_m3s": kinematic_arrival_minutes(reaches, 5000.0),
    }

    villages = []
    for idx, r in enumerate(reaches):
        if not r["is_village"]:
            continue
        low_t = scenarios["low_1000_m3s"][idx]["arrival_min"]
        typ_t = scenarios["medium_2400_m3s"][idx]["arrival_min"]
        early_t = scenarios["high_5000_m3s"][idx]["arrival_min"]
        villages.append({
            "village": r["name"],
            "distance_km": round(r["cum_dist_km"], 2),
            "dem_elevation_m": r["dem_elevation_m"],
            "earliest_arrival_min_high_flow": early_t,
            "typical_arrival_min_medium_flow": typ_t,
            "slow_arrival_min_low_flow": low_t,
        })

    # Untuned comparison against documented 2024 Thame GLOF (~58.0 min to Namche Confluence)
    namche_sim = next(v for v in villages if v["village"] == "Namche_Confluence")
    documented_namche_min = 58.0
    raw_error_min = round(namche_sim["typical_arrival_min_medium_flow"] - documented_namche_min, 1)

    return {
        "label": "SIMULATION",
        "valley": "Thame Khola -> Bhote Koshi -> Dudh Koshi (Nepal)",
        "assumptions": STATED_ASSUMPTIONS,
        "villages": villages,
        "historical_comparison_2024_thame": {
            "station": "Namche_Confluence",
            "documented_arrival_min": documented_namche_min,
            "simulated_typical_min_2400m3s": namche_sim["typical_arrival_min_medium_flow"],
            "simulated_earliest_min_5000m3s": namche_sim["earliest_arrival_min_high_flow"],
            "raw_error_min_untuned": raw_error_min,
            "abs_error_min": round(abs(raw_error_min), 1),
        },
    }


if __name__ == "__main__":
    res = run_valley_simulation()
    print("=== [SIMULATION] DOWNSTREAM ARRIVAL-TIME ESTIMATE ===")
    print(f"Valley: {res['valley']}")
    for a in res["assumptions"]:
        print(f"  * {a}")
    print("\nVillage Arrival Times [SIMULATION]:")
    for v in res["villages"]:
        print(
            f"  - {v['village']:20s} | {v['distance_km']:5.2f} km | Elev {v['dem_elevation_m']:6.1f} m | "
            f"Earliest (High): {v['earliest_arrival_min_high_flow']:5.1f} min | "
            f"Typical (Med): {v['typical_arrival_min_medium_flow']:5.1f} min | "
            f"Low: {v['slow_arrival_min_low_flow']:5.1f} min"
        )
    hc = res["historical_comparison_2024_thame"]
    print("\nUntuned 2024 Thame Comparison [SIMULATION]:")
    print(
        f"  Station={hc['station']} | Documented={hc['documented_arrival_min']} min | "
        f"Simulated Typical={hc['simulated_typical_min_2400m3s']} min | "
        f"Raw Error={hc['raw_error_min_untuned']:+.1f} min (|err|={hc['abs_error_min']} min)"
    )
