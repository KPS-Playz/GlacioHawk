"""Automated Pytest suite for GlacioHawk FastAPI backend, DSA, and role rules."""

import time
from fastapi.testclient import TestClient

from backend.main import create_app
from backend.scheduler import EscalationMinHeap, RiverBasinDAG


def test_dsa_dag_and_min_heap():
    dag = RiverBasinDAG([("Lake", "V1"), ("V1", "V2"), ("V2", "V3")])
    assert dag.topological_order() == ["Lake", "V1", "V2", "V3"]

    heap = EscalationMinHeap()
    heap.schedule(100.0, "warning_ack", "Thame")
    heap.schedule(50.0, "heartbeat", "V1")
    assert heap.pop_due(60.0) == [("heartbeat", "V1")]
    assert heap.pop_due(120.0) == [("warning_ack", "Thame")]


def test_role_permissions_hold_2s_and_audit_log():
    app = create_app(db_path=":memory:")
    client = TestClient(app)

    # User cannot confirm WATCH or modify thresholds or trigger evacuate
    r = client.post("/api/alerts/watch", json={"actor": "u1", "reason": "test"}, headers={"X-Role": "User"})
    assert r.status_code == 403
    assert client.post("/api/alerts/evacuate", json={"actor": "u1", "hold_confirmed": True}, headers={"X-Role": "User"}).status_code == 403

    r = client.post("/api/alerts/thresholds", json={"actor": "s1", "lake_level_evacuate_m": 1.5}, headers={"X-Role": "Service"})
    assert r.status_code == 403

    # Service CAN trigger manual Hold-2s EVACUATE
    svc_evac = client.post("/api/alerts/evacuate", json={"actor": "svc-1", "villages": ["Thame_Village"], "hold_confirmed": True}, headers={"X-Role": "Service"})
    assert svc_evac.status_code == 200
    assert svc_evac.json()["siren_active"] is True

    # Admin confirms WATCH -> WARNING -> Hold-2s EVACUATE
    assert client.post("/api/alerts/watch", json={"actor": "a1", "reason": "S1 anomaly"}, headers={"X-Role": "Admin"}).status_code == 200
    assert client.post("/api/alerts/warning", json={"actor": "a1", "source": "drone"}, headers={"X-Role": "Admin"}).status_code == 200

    # Hold-2s must be confirmed
    bad_evac = client.post("/api/alerts/evacuate", json={"actor": "a1", "hold_confirmed": False}, headers={"X-Role": "Admin"})
    assert bad_evac.status_code == 400

    ok_evac = client.post("/api/alerts/evacuate", json={"actor": "a1", "villages": ["Thame_Village"], "hold_confirmed": True}, headers={"X-Role": "Admin"})
    assert ok_evac.status_code == 200
    assert ok_evac.json()["siren_active"] is True

    audit = client.get("/api/audit").json()["audit"]
    assert len(audit) >= 3


def test_service_escalation_heartbeat_unknown_and_auto_siren():
    app = create_app(db_path=":memory:")
    client = TestClient(app)

    # Admin issues WARNING
    client.post("/api/alerts/warning", json={"actor": "a1", "source": "sensor"}, headers={"X-Role": "Admin"})

    # Simulate 6 minutes later -> Service escalates & village nodes fault (UNKNOWN)
    future_ts = time.time() + 360.0
    tick = client.post(f"/api/service/tick?simulated_now_ts={future_ts}").json()
    assert tick["escalated"] is True
    assert len(tick["faulted_nodes"]) == 5

    # Cloud/radar gap returns UNKNOWN, never safe
    gap = client.post("/api/lakes/evaluate", json={
        "lake_id": "Thame_Tarn", "timestamp": "2026-08-01", "month": 8,
        "source": "S2", "area_km2": None, "valid_coverage_pct": 15.0
    }).json()
    assert gap["status"] == "UNKNOWN"

    # Villager submits field report
    rep = client.post("/api/reports", json={"user_id": "villager1", "village": "Thame_Village", "observation": "Muddy water rising"}, headers={"X-Role": "User"})
    assert rep.status_code == 200

    # Extreme sensor reading fires EVACUATE automatically without human approval
    sens = client.post("/api/sensors/ingest", json={"lake_level_rise_m": 4.5, "river_level_rise_m": None}).json()
    assert sens["state"] == "EVACUATE"
    assert sens["siren_active"] is True


def test_cancel_alert_and_glo_lakes():
    client = TestClient(create_app())
    # Admin can cancel an active EVACUATE alert; Service/User are forbidden (403)
    client.post("/api/alerts/manual-evacuate", json={"actor": "admin-1", "target_villages": []}, headers={"X-Role": "Admin"})
    for role in ("User", "Service"):
        r_forbid = client.post("/api/alerts/cancel", json={"actor": role.lower()}, headers={"X-Role": role})
        assert r_forbid.status_code == 403
    r_ok = client.post("/api/alerts/cancel", json={"actor": "admin-1"}, headers={"X-Role": "Admin"})
    assert r_ok.status_code == 200
    assert r_ok.json()["state"] == "NORMAL"
    assert r_ok.json()["siren_active"] is False

    # /api/v1/lakes returns real GLO S1 2017-2024 areas for Nepal lakes
    lakes = client.get("/api/v1/lakes").json()
    thame = next(item for item in lakes["items"] if item["lake_id"] == "Thame_Tarn")
    assert thame["data_label"] == "REAL_GLO_S1_2017_2024"
    assert thame["area_km2"] is not None


def test_multi_lake_isolation_and_downstream_paths():
    client = TestClient(create_app())
    sikkim = client.get("/api/overview?lake_id=South_Lhonak").json()
    assert sikkim["lake_id"] == "South_Lhonak"
    assert sikkim["basin_order"][0] == "South_Lhonak"
    assert "Chungthang_Dam" in sikkim["basin_order"]

    rolpa = client.get("/api/overview?lake_id=Tsho_Rolpa").json()
    assert "Na_Gaon" in rolpa["basin_order"]

    # Triggering EVACUATE on South_Lhonak must leave Thame_Tarn NORMAL
    r_evac = client.post(
        "/api/alerts/evacuate?lake_id=South_Lhonak",
        json={"actor": "admin-1", "villages": ["Chungthang_Dam"], "hold_confirmed": True},
        headers={"X-Role": "Admin"},
    )
    assert r_evac.status_code == 200
    assert client.get("/api/overview?lake_id=South_Lhonak").json()["state"] == "EVACUATE"
    assert client.get("/api/overview?lake_id=Thame_Tarn").json()["state"] == "NORMAL"

