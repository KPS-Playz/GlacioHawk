"""
GitHub Actions Satellite & Weather Sync Script.

Fetches REAL 7-day weather telemetry (Open-Meteo) and flags missing/cloudy
satellite passes as UNKNOWN (never safe). Forwards the payload to:
1. Hugging Face Gradio Space (if HF_SPACE_URL is set)
2. GlacioHawk FastAPI backend -> UI WebSocket (if GLACIOHAWK_API_URL is set)
"""

import json
import os
import urllib.request
from datetime import datetime, timezone


def fetch_weather(lat: float = 27.858, lon: float = 86.588) -> dict:
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
        "&daily=temperature_2m_max,precipitation_sum&past_days=7&forecast_days=1"
        "&timezone=Asia/Kathmandu"
    )
    with urllib.request.urlopen(url, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_payload(weather_data: dict, lake_id: str = "Thame_Tarn") -> dict:
    daily = weather_data.get("daily", {})
    rains = [float(x or 0.0) for x in daily.get("precipitation_sum", [])]
    temps = [float(x) for x in daily.get("temperature_2m_max", []) if x is not None]
    rain_7d = round(sum(rains[-7:]), 2) if rains else 0.0
    tmax = round(temps[-1], 2) if temps else None
    anomaly = tmax is not None and rain_7d >= 90.0 and tmax >= 9.5
    return {
        "ts": datetime.now(timezone.utc).isoformat(),
        "lake_id": lake_id,
        "data_label": "REAL",
        "rain_7d_mm": rain_7d,
        "tmax_c": tmax,
        "weather_anomaly": anomaly,
        "satellite_status": "UNKNOWN",  # Explicit until S1/S2 scene is ingested
    }


def post_json(url: str, payload: dict, headers: dict = None) -> int:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", **(headers or {})},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.status


def main() -> None:
    payload = build_payload(fetch_weather())
    print("[+] Satellite/Weather Sync Payload:", json.dumps(payload))

    hf_url = os.environ.get("HF_SPACE_URL", "").strip()
    if hf_url:
        hf_token = os.environ.get("HF_TOKEN", "").strip()
        hdrs = {"Authorization": f"Bearer {hf_token}"} if hf_token else {}
        status = post_json(f"{hf_url.rstrip('/')}/api/predict", {"data": [json.dumps(payload)]}, hdrs)
        print(f"[+] Forwarded to HF Gradio Space: HTTP {status}")

    api_url = os.environ.get("GLACIOHAWK_API_URL", "").strip()
    if api_url:
        status = post_json(f"{api_url.rstrip('/')}/api/automation/run", {}, {"X-Role": "Service"})
        print(f"[+] Triggered GlacioHawk UI Backend: HTTP {status}")


if __name__ == "__main__":
    main()
