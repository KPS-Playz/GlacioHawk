"""Unit tests for DS primitives and /api/v1/* endpoints + Mock SITL."""

from fastapi.testclient import TestClient

from backend.ds_primitives import (
    AlertPriorityQueue, EWMAFilter, HysteresisFSM, RingBuffer, TokenBucketRateLimiter,
)
from backend.main import create_app


def test_ring_buffer_ewma_hysteresis_pq_and_limiter():
    rb = RingBuffer(capacity=3)
    for i in range(5):
        rb.push(i)
    assert len(rb) == 3
    assert rb.to_list() == [2, 3, 4]
    assert rb.latest() == 4

    ewma = EWMAFilter(alpha=0.5)
    assert ewma.update(10.0) == 10.0
    assert ewma.update(20.0) == 15.0

    fsm = HysteresisFSM(required_frames=3, amber_thresh=0.45, red_thresh=0.75)
    assert fsm.step(0.85) == "GREEN"  # 1/3
    assert fsm.step(0.85) == "GREEN"  # 2/3
    assert fsm.step(0.85) == "RED"    # 3/3 debounced

    pq = AlertPriorityQueue()
    pq.push({"lake_id": "A", "severity": "AMBER", "confidence": 0.9, "arrival_min": 20.0})
    pq.push({"lake_id": "B", "severity": "RED", "confidence": 0.8, "arrival_min": 30.0})
    assert pq.pop()["lake_id"] == "B"

    lim = TokenBucketRateLimiter(rate_hz=10.0, burst=2.0)
    assert lim.allow(now=1.0) is True
    assert lim.allow(now=1.0) is True
    assert lim.allow(now=1.0) is False


def test_v1_endpoints_sitl_lora_and_specs():
    app = create_app(db_path=":memory:")
    client = TestClient(app)

    specs = client.get("/api/v1/drone/specs").json()
    assert specs["auw_g"] == 13000.0
    assert specs["twr_4500m_msl"] == 2.00

    sitl = client.post("/api/v1/sitl/step").json()
    assert sitl["ring_len"] == 1
    assert sitl["frame"]["label"] == "MOCK_SITL"

    lora = client.post("/api/v1/alerts/dispatch-lora", json={"severity": "RED"}).json()
    assert lora["label"] == "SIMULATED_LORA_868MHZ"
    assert len(lora["acks"]) == 3

    # Role guard on MAVLink command
    assert client.post("/api/v1/drone/command", json={"command": "RTL"}, headers={"X-Role": "villager"}).status_code == 403
    assert client.post("/api/v1/drone/command", json={"command": "RTL"}, headers={"X-Role": "operator"}).status_code == 200

    # Charging station & 1-click autonomous dispatch per lake
    st = client.get("/api/v1/drone/station?lake_id=South_Lhonak").json()
    assert st["station"]["name"] == "Lhonak Safe Terrace Pad"
    assert client.post("/api/v1/drone/dispatch", json={"lake_id": "South_Lhonak", "reason": "Test"}, headers={"X-Role": "Service"}).status_code == 403
    disp = client.post("/api/v1/drone/dispatch", json={"lake_id": "South_Lhonak", "reason": "Anomaly"}, headers={"X-Role": "Admin"}).json()
    assert disp["mission"]["lake_id"] == "South_Lhonak"
    sitl_sikkim = client.post("/api/v1/sitl/step?lake_id=South_Lhonak").json()
    assert sitl_sikkim["frame"]["lake_id"] == "South_Lhonak"
    assert sitl_sikkim["frame"]["battery_v"] > 44.0


def test_ttl_cache_and_route_rate_limiter():
    from backend.cache_and_limit import RouteRateLimiter, TTLCache

    cache = TTLCache(max_entries=2)
    cache.set("k1", {"ok": True}, ttl_sec=10)
    assert cache.get("k1") == {"ok": True}
    cache.set("k2", 2, ttl_sec=0.0)
    assert cache.get("k2") is None

    rl = RouteRateLimiter(capacity=2, refill_per_sec=0.0)
    assert rl.allow("ip1") is True
    assert rl.allow("ip1") is True
    assert rl.allow("ip1") is False


def test_realtime_ds_engine_and_endpoint():
    from backend.realtime_ds import RealTimeAnalyticsEngine

    eng = RealTimeAnalyticsEngine()
    snap = eng.step(
        {"current_temp_c": -2.5, "rain_7d_mm": 9.0, "glofas_discharge_m3s": 2.1, "forecast_48h": {"temp_c": [-1.0, 2.4, 4.8]}},
        None,
    )
    assert snap["rate_hz"] == 1
    assert snap["pdd_melt_index_48h"] == 0.3
    assert snap["sensor_status"] == "UNKNOWN"
    assert snap["data_label"] == "REAL_DS_1HZ"

    client = TestClient(create_app())
    r = client.get("/api/v1/analytics/live")
    assert r.status_code == 200
    assert r.json()["rate_hz"] == 1
