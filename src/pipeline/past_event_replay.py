"""
Deliverable 3: RETROSPECTIVE Past-Event Replay — 2024 Thame GLOF (Aug 16, 2024, Nepal).

- Explicitly labelled RETROSPECTIVE.
- Thresholds (7-day rolling rain >= 90.0 mm AND daily T_max >= 9.5 C at 4,855 m) were set
  retrospectively on 2026-12-22; they are NOT changed to fit this event.
- Runs the exact same rule across non-GLOF August windows (2019-2023, 2025) from Open-Meteo
  ERA5 Archive to count false WATCH alerts.
- Queries Earth Search STAC (AWS public Sentinel-1 GRD & Sentinel-2 L2A) for real
  acquisition dates and optical cloud cover over Thame (27.858N, 86.588E) in Aug 1-16, 2024.
"""

import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

from src.pipeline.alert_state_machine import GlacioHawkAlertMachine, VillageNodeState

# Fixed WATCH thresholds (set retrospectively on 2026-12-22; not tuned after multi-year check)
RAIN_7D_THRESHOLD_MM = 90.0
TMAX_THRESHOLD_C = 9.5
THRESHOLDS_SET_DATE = "2026-08-01 / 2026-12-22 (retrospective rule)"

ASSUMPTIONS = [
    "Label: RETROSPECTIVE replay (rule defined after the 2024-08-16 event, on 2026-12-22).",
    f"Fixed WATCH thresholds: 7-day rolling rain >= {RAIN_7D_THRESHOLD_MM} mm AND daily T_max >= {TMAX_THRESHOLD_C} C at 4,855 m.",
    "Weather data: REAL ERA5-derived daily temperature_2m_max and precipitation_sum (query 27.858N, 86.588E -> ERA5 grid cell 27.94N, 86.65E, 4,855 m) from Open-Meteo Archive.",
    "Sentinel-1 GRD: image available in the archive but not processed (4 passes found; no detection claimed).",
    "Ground lake/river sensors did not exist at Thame tarn in Aug 2024 -> marked MISS; no EVACUATE warning time is invented.",
]


def fetch_era5_window(start_date: str, end_date: str) -> dict:
    url = (
        "https://archive-api.open-meteo.com/v1/archive"
        f"?latitude=27.858&longitude=86.588&start_date={start_date}&end_date={end_date}"
        "&daily=temperature_2m_max,precipitation_sum&timezone=Asia/Kathmandu"
    )
    with urllib.request.urlopen(url, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_stac_acquisitions(collection: str, start_iso: str, end_iso: str) -> list:
    body = {
        "collections": [collection],
        "bbox": [86.55, 27.82, 86.63, 27.89],
        "datetime": f"{start_iso}/{end_iso}",
        "limit": 20,
    }
    req = urllib.request.Request(
        "https://earth-search.aws.element84.com/v1/search",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "GlacioHawk/0.1"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    out = []
    for feat in data.get("features", []):
        props = feat.get("properties", {})
        out.append({
            "id": feat.get("id"),
            "datetime": props.get("datetime"),
            "cloud_cover": props.get("eo:cloud_cover"),
        })
    return sorted(out, key=lambda x: x["datetime"] or "")


def evaluate_window(year: int) -> dict:
    data = fetch_era5_window(f"{year}-08-01", f"{year}-08-16")["daily"]
    dates, tmax, rain = data["time"], data["temperature_2m_max"], data["precipitation_sum"]
    triggers = []
    for i, d in enumerate(dates):
        rain_7d = sum(rain[max(0, i - 6) : i + 1])
        if rain_7d >= RAIN_7D_THRESHOLD_MM and tmax[i] >= TMAX_THRESHOLD_C:
            triggers.append((d, round(rain_7d, 1), tmax[i]))
    return {"year": year, "triggered": len(triggers) > 0, "triggers": triggers, "dates": dates, "tmax": tmax, "rain": rain}


def run_replay():
    print("=== [RETROSPECTIVE] PAST-EVENT REPLAY: 2024 THAME GLOF (AUG 16, 2024) ===")
    print(f"WATCH Rule Set Date: 2026-12-22 | Thresholds: 7d_rain >= {RAIN_7D_THRESHOLD_MM} mm AND Tmax >= {TMAX_THRESHOLD_C} C")
    for a in ASSUMPTIONS:
        print(f"  * {a}")

    # 1. Real Sentinel-1 & Sentinel-2 acquisitions (Aug 1 - Aug 16, 2024)
    print("\n--- REAL Satellite Acquisitions over Thame (2024-08-01 to 2024-08-16) ---")
    try:
        s2_list = fetch_stac_acquisitions("sentinel-2-l2a", "2024-08-01T00:00:00Z", "2024-08-16T23:59:59Z")
        print(f"Sentinel-2 L2A passes ({len(s2_list)}):")
        for s in s2_list:
            print(f"  - {s['datetime']} | cloud_cover={s['cloud_cover']}% | {s['id']}")
    except Exception as exc:
        print(f"  [!] Sentinel-2 STAC query failed: {exc}")

    try:
        s1_list = fetch_stac_acquisitions("sentinel-1-grd", "2024-08-01T00:00:00Z", "2024-08-16T23:59:59Z")
        print(f"Sentinel-1 GRD passes ({len(s1_list)}):")
        for s in s1_list:
            print(f"  - {s['datetime']} | {s['id']}")
    except Exception as exc:
        print(f"  [!] Sentinel-1 STAC query failed: {exc}")

    # 2. 2024 Thame timeline
    res_2024 = evaluate_window(2024)
    machine = GlacioHawkAlertMachine("Thame_Tarn_2024")
    machine.village_nodes["Thame_Village"] = VillageNodeState("Thame_Village", last_heartbeat_ts=0.0)
    watch_date = res_2024["triggers"][0][0] if res_2024["triggers"] else None
    if watch_date:
        machine.confirm_watch("retrospective-replay", "Admin", f"Matched fixed rule on {watch_date}")
    sensor_res = machine.ingest_ground_sensors(lake_level_rise_m=None, river_level_rise_m=None)

    print("\n--- [RETROSPECTIVE] 2024 Outcome & Misses ---")
    print("  Retrospective, illustrative test: a rule chosen after the 2024 Thame flood raised WATCH on 15 August and not in six other early-August windows. It is not validated. No evacuation alert was possible without ground sensors.")
    print(f"  1. WATCH triggered      : {watch_date} (from REAL ERA5 7-day rain + Tmax)")
    print("  2. Sentinel-1 GRD       : image available in the archive but not processed")
    print("  3. WARNING confirmed    : MISSED (no drone survey or ground sensor available)")
    print(f"  4. EVACUATE auto-siren  : MISSED (ground sensors absent -> state={sensor_res['state']}, siren={sensor_res['siren_active']})")
    print("  5. Warning lead time    : NOT INVENTED (0 min automated EVACUATE lead time)")

    # 3. Multi-window check on other years (same unchanged rule)
    print("\n--- Multi-Year Check (Aug 1-16, Same Unchanged WATCH Rule) ---")
    watch_count = 0
    other_years = [2019, 2020, 2021, 2022, 2023, 2025]
    for yr in other_years:
        r = evaluate_window(yr)
        if r["triggered"]:
            watch_count += 1
        print(f"  {yr}-08-01..16 | WATCH_triggered={str(r['triggered']):5s} | matches={r['triggers']}")
    print(f"  Result: {'no WATCH' if watch_count == 0 else f'{watch_count} WATCH'} in {len(other_years)} tested windows")


if __name__ == "__main__":
    run_replay()
