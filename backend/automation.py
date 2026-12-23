"""
Phase D: Satellite & Weather Automation Worker.

Periodically (or on-demand) fetches REAL weather telemetry from Open-Meteo
(ERA5/forecast) and checks satellite observation availability through
LakeChangeDetector. Missing/cloudy satellite passes are explicitly flagged
UNKNOWN — never treated as safe.
"""

import json
import urllib.request
from datetime import datetime, timezone
from typing import Callable, Optional

from src.pipeline.alert_state_machine import GlacioHawkAlertMachine
from src.pipeline.change_detection import LakeChangeDetector, LakeObservation


def fetch_recent_weather(lat: float = 27.858, lon: float = 86.588) -> dict:
    """Fetch current Nepal climate + 48h hourly forecast + past 7 days daily from Open-Meteo."""
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
        "&current=temperature_2m,precipitation,wind_speed_10m"
        "&hourly=temperature_2m,precipitation"
        "&daily=temperature_2m_max,precipitation_sum&past_days=7&forecast_days=2"
        "&timezone=Asia/Kathmandu"
    )
    with urllib.request.urlopen(url, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_glofas_discharge(lat: float = 27.805, lon: float = 86.710) -> Optional[float]:
    """Fetch daily modeled river_discharge (m3/s) from Open-Meteo GloFAS Flood API."""
    url = (
        f"https://flood-api.open-meteo.com/v1/flood?latitude={lat}&longitude={lon}"
        "&daily=river_discharge&past_days=1&forecast_days=1"
    )
    with urllib.request.urlopen(url, timeout=10) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    vals = [v for v in data.get("daily", {}).get("river_discharge", []) if v is not None]
    return round(float(vals[-1]), 2) if vals else None


class SatelliteAutomationWorker:
    """Coordinates periodic weather + satellite checks against LakeChangeDetector."""

    def __init__(
        self,
        lake_id: str,
        detector: LakeChangeDetector,
        machine: GlacioHawkAlertMachine,
        audit_fn: Callable[[str, str, str, str], None],
        weather_fetcher: Callable[[float, float], dict] = fetch_recent_weather,
    ):
        self.lake_id = lake_id
        self.detector = detector
        self.machine = machine
        self.audit_fn = audit_fn
        self.weather_fetcher = weather_fetcher
        self.last_run: Optional[dict] = None

    def run_once(
        self,
        satellite_obs: Optional[LakeObservation] = None,
        lat: float = 27.858,
        lon: float = 86.588,
    ) -> dict:
        ts = datetime.now(timezone.utc).isoformat()
        weather_error = None
        rain_7d = None
        tmax_latest = None
        weather_anomaly = False

        try:
            w = self.weather_fetcher(lat, lon)
            current = w.get("current", {})
            daily = w.get("daily", {})
            rains = [float(x or 0.0) for x in daily.get("precipitation_sum", [])]
            temps = [float(x) for x in daily.get("temperature_2m_max", []) if x is not None]
            rain_7d = round(sum(rains[-7:]), 2) if rains else 0.0
            tmax_latest = round(temps[-1], 2) if temps else None
            if tmax_latest is not None and rain_7d >= 90.0 and tmax_latest >= 9.5:
                weather_anomaly = True
            current_temp = current.get("temperature_2m")
            current_precip = current.get("precipitation")
            current_wind = current.get("wind_speed_10m")
            observed_at = current.get("time")
            hourly = w.get("hourly", {})
            forecast_48h = {
                "times": hourly.get("time", [])[-48:],
                "temp_c": hourly.get("temperature_2m", [])[-48:],
                "precip_mm": hourly.get("precipitation", [])[-48:],
            }
        except Exception as exc:
            weather_error = str(exc)
            current_temp = current_precip = current_wind = observed_at = None
            forecast_48h = None

        try:
            glofas_m3s = fetch_glofas_discharge()
        except Exception:
            glofas_m3s = None

        # Evaluate satellite observation; missing pass -> explicit UNKNOWN (never safe)
        if satellite_obs is None:
            sat_res = {
                "lake_id": self.lake_id,
                "status": "UNKNOWN",
                "reason": "No new S1/S2 scene ingested in this cycle",
                "raise_alert": False,
            }
        else:
            sat_res = self.detector.evaluate(satellite_obs)

        if weather_anomaly or sat_res.get("raise_alert"):
            reason = f"Automation trigger: 7d_rain={rain_7d}mm, Tmax={tmax_latest}C, sat={sat_res['status']}"
            if self.machine.state in ("NORMAL", "UNKNOWN"):
                self.machine.confirm_watch("automation-worker", "Admin", reason)
            self.audit_fn("automation-worker", "System", "AUTO_WATCH_CHECK", reason)
        else:
            self.audit_fn(
                "automation-worker",
                "System",
                "AUTO_POLL",
                f"rain_7d={rain_7d}mm, Tmax={tmax_latest}C, sat={sat_res['status']}, err={weather_error}",
            )

        self.last_run = {
            "ts": ts,
            "data_label": "REAL" if weather_error is None else "UNKNOWN",
            "lake_id": self.lake_id,
            "observed_at": observed_at,
            "current_temp_c": current_temp,
            "current_precip_mm": current_precip,
            "current_wind_kmh": current_wind,
            "rain_7d_mm": rain_7d,
            "tmax_c": tmax_latest,
            "glofas_discharge_m3s": glofas_m3s,
            "forecast_48h": forecast_48h,
            "weather_anomaly": weather_anomaly,
            "weather_error": weather_error,
            "satellite": sat_res,
            "machine_state": self.machine.state,
        }
        return self.last_run
