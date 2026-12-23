"""Pytest suite for Phase D Satellite & Weather Automation Worker."""

from fastapi.testclient import TestClient

from backend.automation import SatelliteAutomationWorker
from backend.main import create_app
from scripts.gh_satellite_sync import build_payload
from src.pipeline.alert_state_machine import GlacioHawkAlertMachine
from src.pipeline.change_detection import LakeChangeDetector, LakeObservation


def test_automation_worker_unknown_sat_and_weather_watch():
    detector = LakeChangeDetector()
    machine = GlacioHawkAlertMachine("Thame_Tarn")
    logs = []

    def fake_weather(_lat, _lon):
        return {
            "daily": {
                "precipitation_sum": [15.0, 20.0, 18.0, 22.0, 12.0, 10.0, 5.0],  # 102 mm
                "temperature_2m_max": [7.5, 8.0, 8.2, 8.9, 9.1, 9.4, 10.2],      # >= 9.5 C
            }
        }

    worker = SatelliteAutomationWorker(
        "Thame_Tarn",
        detector,
        machine,
        lambda actor, role, action, details: logs.append((action, details)),
        weather_fetcher=fake_weather,
    )
    res = worker.run_once(satellite_obs=None)
    assert res["data_label"] == "REAL"
    assert res["rain_7d_mm"] == 102.0
    assert res["weather_anomaly"] is True
    assert res["satellite"]["status"] == "UNKNOWN"
    assert res["machine_state"] == "WATCH"


def test_automation_api_permissions_and_status():
    app = create_app(db_path=":memory:")
    client = TestClient(app)

    r_user = client.post("/api/automation/run", headers={"X-Role": "User"})
    assert r_user.status_code == 403

    r_status = client.get("/api/automation/status?auto_fetch=false")
    assert r_status.status_code == 200
    assert r_status.json()["last_run"] is None


def test_gh_satellite_sync_payload():
    payload = build_payload({
        "daily": {
            "precipitation_sum": [20.0, 20.0, 20.0, 20.0, 20.0, 0.0, 0.0],
            "temperature_2m_max": [8.0, 8.5, 9.0, 9.2, 9.5, 9.8, 10.0],
        }
    })
    assert payload["data_label"] == "REAL"
    assert payload["rain_7d_mm"] == 100.0
    assert payload["weather_anomaly"] is True
    assert payload["satellite_status"] == "UNKNOWN"
