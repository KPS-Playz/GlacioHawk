"""FastAPI /api/v1/* Router, Hardware Specs, Mock SITL Simulator & /ws/live Multiplexed Stream."""

import math
import time
from typing import Dict, List, Literal, Set
from fastapi import APIRouter, Header, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from backend.ds_primitives import (
    AlertPriorityQueue, EWMAFilter, HysteresisFSM, RingBuffer, TokenBucketRateLimiter,
)

HARDWARE_SPECS = {
    "airframe": "750 mm Carbon X-Quad",
    "auw_g": 4354.8,
    "propulsion": "4x T-Motor MN4014 KV400 + Hobbywing XRotor Pro 50A ESC + P17x5.8 CF props",
    "battery": "6S 22.8 V 12,000 mAh HV LiPo",
    "twr_sea_level": 3.09,
    "twr_4500m_msl": 1.96,
    "twr_flag": "Slightly below 2.0 target at 4,500 m MSL; Phase 3 weight reduction planned",
    "endurance_sea_level_min": 29.6,
    "endurance_4500m_min": 19.9,
    "mapping_agl_m": "25-35 m AGL (Livox Mid-360 3D LiDAR) + Benewake TF03-100 (100 m altimeter)",
    "radio": "RFDesign RFD868x (865-867 MHz IN865 WPC band)",
    "village_node": "ESP32-S3 + Ebyte E32-868T30D (3-node LoRa) + 12V 7Ah LiFePO4 + 20W Solar + HORN123 120 dB Siren",
}


class SatTriggerIn(BaseModel):
    lake_id: str
    lat: float
    lon: float
    delta_area_pct: float
    severity: Literal["GREEN", "AMBER", "RED"]


class UavFusionIn(BaseModel):
    lake_id: str
    delta_area_pct: float
    freeboard_drop_m: float
    moraine_crack_score: float = Field(..., ge=0.0, le=1.0)


class LoraDispatchIn(BaseModel):
    node_ids: List[str] = Field(default_factory=lambda: ["V1_Thame", "V2_Namche", "V3_Jorsalle"])
    severity: Literal["AMBER", "RED"] = "RED"
    erp_dbm: int = Field(default=27, ge=10, le=30)


class DroneCmdIn(BaseModel):
    command: Literal["ARM", "RTL", "HOLD", "START_SURVEY"]


def build_v1_router() -> APIRouter:
    router = APIRouter(prefix="/api/v1", tags=["v1"])
    telemetry_ring = RingBuffer(capacity=600)
    ewma_area = EWMAFilter(alpha=0.35)
    fsm = HysteresisFSM(required_frames=3)
    alert_pq = AlertPriorityQueue()
    limiter = TokenBucketRateLimiter(rate_hz=12.0, burst=15.0)
    live_clients: Set[WebSocket] = set()
    sitl_step = {"i": 0, "mode": "HOLD"}

    async def publish(topic: str, data: dict) -> None:
        if topic == "telemetry" and not limiter.allow():
            return
        dead = []
        for ws in list(live_clients):
            try:
                await ws.send_json({"topic": topic, "ts": time.time(), "data": data})
            except Exception:
                dead.append(ws)
        for d in dead:
            live_clients.discard(d)

    @router.get("/drone/specs")
    def drone_specs():
        return HARDWARE_SPECS

    @router.get("/lakes")
    def list_lakes():
        return {
            "label": "DEMO_REGISTRY",
            "items": [
                {"lake_id": "Thame_Tarn", "lat": 27.858, "lon": 86.588, "delta_area_pct": 4.2, "severity": "AMBER"},
                {"lake_id": "Tsho_Rolpa", "lat": 27.861, "lon": 86.476, "delta_area_pct": 2.1, "severity": "GREEN"},
                {"lake_id": "Imja_Tsho", "lat": 27.899, "lon": 86.929, "delta_area_pct": 1.4, "severity": "GREEN"},
            ],
        }

    @router.get("/alerts")
    def list_alerts(limit: int = 20):
        return {"items": alert_pq.top_k(limit), "fsm_state": fsm.state}

    @router.get("/nodes")
    def list_nodes():
        return {
            "radio_band": "IN865 (865-867 MHz)",
            "items": [
                {"node_id": "V1_Thame", "hw": "ESP32-S3 + E32-868T30D", "solar_v": 13.4, "status": "ONLINE"},
                {"node_id": "V2_Namche", "hw": "ESP32-S3 + E32-868T30D", "solar_v": 13.1, "status": "ONLINE"},
                {"node_id": "V3_Jorsalle", "hw": "ESP32-S3 + E32-868T30D", "solar_v": 12.8, "status": "UNKNOWN"},
            ],
        }

    @router.post("/satellite-trigger")
    async def satellite_trigger(req: SatTriggerIn):
        smoothed_da = ewma_area.update(req.delta_area_pct)
        alert = {"lake_id": req.lake_id, "severity": req.severity, "confidence": 0.72, "arrival_min": 45.0, "smoothed_da": round(smoothed_da, 2)}
        alert_pq.push(alert)
        await publish("alert", alert)
        return alert

    @router.post("/uav-fusion")
    async def uav_fusion(req: UavFusionIn):
        smoothed_da = ewma_area.update(req.delta_area_pct)
        score = min(1.0, 0.35 * (smoothed_da / 25.0) + 0.35 * (req.freeboard_drop_m / 2.0) + 0.30 * req.moraine_crack_score)
        state = fsm.step(score)
        res = {"lake_id": req.lake_id, "risk_score": round(score, 3), "fsm_state": state, "smoothed_da": round(smoothed_da, 2)}
        if state in ("AMBER", "RED"):
            alert_pq.push({"lake_id": req.lake_id, "severity": state, "confidence": round(score, 3), "arrival_min": 13.2})
        await publish("fusion", res)
        return res

    @router.post("/alerts/dispatch-lora")
    async def dispatch_lora(req: LoraDispatchIn):
        payload = {
            "label": "SIMULATED_LORA_868MHZ",
            "band": "IN865-867 MHz",
            "erp_dbm": req.erp_dbm,
            "severity": req.severity,
            "acks": [{"node_id": nid, "ack": True, "latency_ms": 140} for nid in req.node_ids],
        }
        await publish("node_health", payload)
        return payload

    @router.post("/drone/command")
    async def drone_command(req: DroneCmdIn, x_role: str = Header(default="operator")):
        if x_role not in ("operator", "Admin"):
            raise HTTPException(status_code=403, detail="Role not authorized for MAVLink commands.")
        sitl_step["mode"] = req.command
        ack = {"command": req.command, "ack": True, "mode": sitl_step["mode"], "latency_ms": 42}
        await publish("mission", ack)
        return ack

    @router.post("/sitl/step")
    async def sitl_tick():
        sitl_step["i"] += 1
        i = sitl_step["i"]
        frame = {
            "label": "MOCK_SITL",
            "seq": i,
            "mode": sitl_step["mode"],
            "lat": round(27.858 + 0.001 * math.sin(i * 0.1), 6),
            "lon": round(86.588 + 0.001 * math.cos(i * 0.1), 6),
            "agl_m": round(30.0 + 2.0 * math.sin(i * 0.2), 2),
            "battery_v": round(max(21.0, 25.2 - i * 0.005), 2),
            "rssi_dbm": -68 + (i % 5),
        }
        telemetry_ring.push(frame)
        await publish("telemetry", frame)
        return {"ring_len": len(telemetry_ring), "frame": frame}

    @router.websocket("/ws/live")
    async def ws_live(ws: WebSocket):
        await ws.accept()
        live_clients.add(ws)
        try:
            await ws.send_json({"topic": "node_health", "ts": time.time(), "data": {"status": "connected"}})
            while True:
                msg = await ws.receive_text()
                if msg == "ping":
                    await ws.send_text("pong")
        except WebSocketDisconnect:
            live_clients.discard(ws)

    return router
