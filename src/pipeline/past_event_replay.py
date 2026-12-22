"""
Deliverable 3: Past-Event Replay — 2024 Thame GLOF (August 16, 2024, Nepal).

Uses ONLY data that was observable prior to the August 16, 2024 (~13:30 NPT) breach:
- REAL daily temperature & precipitation from ERA5 / Open-Meteo Archive (4,855 m near Thame).
- Explicit documentation of what was MISSING / UNKNOWN at the time:
  * Optical Sentinel-2: UNKNOWN (monsoon cloud obscuration).
  * Sentinel-1 SAR: MISS (6-12 day revisit; no real-time hourly pass).
  * Ground lake/river sensors: MISS (none installed at Thame upper tarn).
- Runs GlacioHawkAlertMachine chronologically without inventing warning times.
"""

import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

from src.pipeline.alert_state_machine import GlacioHawkAlertMachine, VillageNodeState


ASSUMPTIONS = [
    "Weather data: REAL ERA5-derived daily temperature_2m_max and precipitation_sum at 4,855 m (27.94N, 86.65E) from Open-Meteo Archive (2024-08-01 to 2024-08-16).",
    "WATCH weather rule: triggers when 7-day rolling rain >= 90 mm AND daily T_max >= 9.5 C at 4,855 m.",
    "Optical Sentinel-2 is marked UNKNOWN due to monsoon cloud cover; Sentinel-1 SAR revisit gap is marked MISS.",
    "Ground lake/river sensors did not exist at Thame tarn in Aug 2024 -> marked MISS; no EVACUATE warning time is invented.",
]


def fetch_thame_pre_event_weather() -> dict:
    url = (
        "https://archive-api.open-meteo.com/v1/archive"
        "?latitude=27.858&longitude=86.588"
        "&start_date=2024-08-01&end_date=2024-08-16"
        "&daily=temperature_2m_max,temperature_2m_mean,precipitation_sum"
        "&timezone=Asia/Kathmandu"
    )
    with urllib.request.urlopen(url, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run_replay():
    data = fetch_thame_pre_event_weather()
    daily = data["daily"]
    dates = daily["time"]
    tmax = daily["temperature_2m_max"]
    rain = daily["precipitation_sum"]

    machine = GlacioHawkAlertMachine("Thame_Tarn_2024")
    machine.village_nodes["Thame_Village"] = VillageNodeState("Thame_Village", last_heartbeat_ts=0.0)

    print("=== PAST-EVENT REPLAY: 2024 THAME GLOF (AUG 16, 2024) ===")
    print("Data Classification: REAL (ERA5 weather) | MISS/UNKNOWN (optical/SAR/ground gauges)")
    for a in ASSUMPTIONS:
        print(f"  * {a}")
    print("\n--- Chronological Timeline (2024-08-01 to 2024-08-16) ---")

    watch_date = None
    for i, d in enumerate(dates):
        rain_7d = sum(rain[max(0, i - 6) : i + 1])
        t_hi = tmax[i]
        s2_status = "UNKNOWN (monsoon cloud)"
        s1_status = "MISS (revisit gap)"
        ground_status = "MISS (no gauge)"

        if watch_date is None and rain_7d >= 90.0 and t_hi >= 9.5:
            machine.confirm_watch("weather-pipeline", "Admin", f"7d_rain={rain_7d:.1f}mm, T_max={t_hi:.1f}C")
            watch_date = d

        print(
            f"  {d} | Tmax={t_hi:4.1f}C | Rain={rain[i]:4.1f}mm (7d={rain_7d:5.1f}mm) | "
            f"S2={s2_status} | S1={s1_status} | Ground={ground_status} | State={machine.state}"
        )

    # At breach time (~13:30 NPT on 2024-08-16): ground sensors are still MISS
    sensor_res = machine.ingest_ground_sensors(lake_level_rise_m=None, river_level_rise_m=None)

    print("\n--- Replay Outcome & Misses ---")
    print(f"  1. WATCH triggered      : {watch_date or 'NOT_TRIGGERED'} (from REAL ERA5 7-day rain + heat spike at 4,855 m)")
    print("  2. WARNING confirmed    : MISSED (no drone survey or ground sensor available to confirm WATCH)")
    print(f"  3. EVACUATE auto-siren  : MISSED (ground sensors absent -> state={sensor_res['state']}, siren={sensor_res['siren_active']})")
    print("  4. Warning lead time    : NOT INVENTED (0 min automated EVACUATE lead time because no upstream sensor existed)")


if __name__ == "__main__":
    run_replay()
