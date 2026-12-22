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
    assert specs["auw_g"] == 4354.8
    assert specs["twr_4500m_msl"] == 1.96

    sitl = client.post("/api/v1/sitl/step").json()
    assert sitl["ring_len"] == 1
    assert sitl["frame"]["label"] == "MOCK_SITL"

    lora = client.post("/api/v1/alerts/dispatch-lora", json={"severity": "RED"}).json()
    assert lora["label"] == "SIMULATED_LORA_868MHZ"
    assert len(lora["acks"]) == 3

    # Role guard on MAVLink command
    assert client.post("/api/v1/drone/command", json={"command": "RTL"}, headers={"X-Role": "villager"}).status_code == 403
    assert client.post("/api/v1/drone/command", json={"command": "RTL"}, headers={"X-Role": "operator"}).status_code == 200
