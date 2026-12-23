"""FastAPI /api/v1/* Router, Hardware Specs, Mock SITL Simulator & /ws/live Multiplexed Stream."""

import math
import time
from typing import Dict, List, Literal, Set
from fastapi import APIRouter, Header, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from backend.ds_primitives import (
    AlertPriorityQueue, EWMAFilter, HysteresisFSM, RingBuffer, TokenBucketRateLimiter,
)
from backend.basin_registry import get_basin_config
from backend.cache_and_limit import RouteRateLimiter, TTLCache
from backend.glo_loader import load_glo_lake_records

HARDWARE_SPECS = {
    "airframe": "1,600 mm Carbon X-Quad (Phase 2 BOM)",
    "auw_g": 13000.0,
    "propulsion": "4x 11.4+ kg SL-thrust motors (target; U8 Lite KV85 flagged 1.28 TWR @ 5,200m) + 60A 14S-class ESC + 32-in props",
    "battery": "12S 44.4 V 16-18 Ah LiPo",
    "twr_sea_level": 3.50,
    "twr_4500m_msl": 2.00,
    "twr_flag": "Target 2.0 TWR @ 5,200m MSL (BOM U8 Lite gives 1.28 TWR -> larger motor class required)",
    "endurance_sea_level_min": 34.0,
    "endurance_4500m_min": 22.0,
    "mapping_agl_m": "25-35 m AGL (SIYI A8 Mini 4K + Jetson Orin NX 16GB + Laser Rangefinder)",
    "radio": "SIYI MK15 (RC/Video) + Holybro SiK Telemetry + ESP32 LoRa IN865",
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

    api_cache = TTLCache(max_entries=128)
    stac_limiter = RouteRateLimiter(capacity=6, refill_per_sec=0.2)

    @router.get("/lakes")
    def list_lakes():
        cached = api_cache.get("glo_lakes")
        if cached is not None:
            return cached
        res = {"label": "GLACIAL_LAKE_OBSERVATORY", "items": load_glo_lake_records()}
        return api_cache.set("glo_lakes", res, ttl_sec=3600)

    @router.get("/terrain/dem-grid")
    def terrain_dem_grid(lat: float = 27.858, lon: float = 86.588):
        key = f"dem:{round(lat, 3)}:{round(lon, 3)}"
        cached = api_cache.get(key)
        if cached is not None:
            return cached
        import json as _json, urllib.request as _req
        n = 10
        lats, lons = [], []
        for r in range(n):
            for c in range(n):
                lats.append(round(lat + (r - 4.5) * 0.0025, 5))
                lons.append(round(lon + (c - 4.5) * 0.0025, 5))
        url = f"https://api.open-meteo.com/v1/elevation?latitude={','.join(map(str, lats))}&longitude={','.join(map(str, lons))}"
        try:
            with _req.urlopen(url, timeout=15) as resp:
                elevs = _json.loads(resp.read().decode()).get("elevation", [])
            grid = [elevs[i * n : (i + 1) * n] for i in range(n)]
            res = {"label": "REAL_COPERNICUS_DEM", "center": [lat, lon], "size": n, "grid": grid, "min_m": min(elevs), "max_m": max(elevs)}
            return api_cache.set(key, res, ttl_sec=3600)
        except Exception as exc:
            return {"label": "UNKNOWN", "error": str(exc), "size": 0, "grid": []}

    @router.post("/lakes/{lake_id}/stac")
    def lake_stac_latest(lake_id: str, lat: float = 27.858, lon: float = 86.588):
        key = f"stac:{lake_id}"
        cached = api_cache.get(key)
        if cached is not None:
            return {**cached, "cached": True}
        if not stac_limiter.allow(lake_id):
            raise HTTPException(status_code=429, detail="Rate limit exceeded for STAC lookup; wait a few seconds.")
        import json as _json, urllib.request as _req
        results = {}
        for col in ("sentinel-2-l2a", "sentinel-1-grd"):
            body = {"collections": [col], "bbox": [lon - 0.04, lat - 0.04, lon + 0.04, lat + 0.04], "limit": 1}
            try:
                r = _req.Request("https://earth-search.aws.element84.com/v1/search", data=_json.dumps(body).encode(), headers={"Content-Type": "application/json", "User-Agent": "GlacioHawk/0.1"}, method="POST")
                with _req.urlopen(r, timeout=15) as resp:
                    feats = _json.loads(resp.read().decode()).get("features", [])
                if feats:
                    p = feats[0].get("properties", {})
                    cc = p.get("eo:cloud_cover")
                    results[col] = {"id": feats[0].get("id"), "datetime": p.get("datetime"), "cloud_cover": cc, "status": "UNKNOWN" if (cc is not None and cc > 30) else "AVAILABLE_UNPROCESSED"}
                else:
                    results[col] = {"status": "UNKNOWN"}
            except Exception as exc:
                results[col] = {"status": "UNKNOWN", "error": str(exc)}
        res = {"lake_id": lake_id, "data_label": "REAL_STAC", "acquisitions": results}
        return api_cache.set(key, res, ttl_sec=300)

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
            alert_pq.push({"lake_id": req.lake_id, "severity": state, "confidence": round(score, 3), "arrival_min": 13.2, "arrival_label": "SIMULATED"})
        await publish("fusion", res)
        return res

    @router.post("/alerts/dispatch-lora")
    async def dispatch_lora(req: LoraDispatchIn):
        payload = {
            "label": "SIMULATED_LORA_868MHZ",
            "simulated": True,
            "band": "IN865-867 MHz",
            "erp_dbm": req.erp_dbm,
            "severity": req.severity,
            "acks": [{"node_id": nid, "ack": True, "simulated": True, "label": "SIMULATED", "latency_ms": 140} for nid in req.node_ids],
        }
        await publish("node_health", payload)
        return payload

    active_mission = {"lake_id": "Thame_Tarn", "lat": 27.858, "lon": 86.588, "reason": "Standby at pad", "status": "STANDBY", "dispatched_at": None}

    class DroneDispatchIn(BaseModel):
        lake_id: str = "Thame_Tarn"
        reason: str = "Operator anomaly check"

    @router.get("/drone/station")
    def drone_station(lake_id: str = "Thame_Tarn"):
        cfg = get_basin_config(lake_id)
        return {"lake_id": lake_id, "label": "SIMULATION_PLAN", "station": cfg["station"], "mission": active_mission}

    @router.post("/drone/dispatch")
    async def drone_dispatch(req: DroneDispatchIn, x_role: str = Header(default="Admin")):
        if x_role not in ("operator", "Admin"):
            raise HTTPException(status_code=403, detail="Only Admin can dispatch autonomous drone missions.")
        cfg = get_basin_config(req.lake_id)
        active_mission.update({
            "lake_id": req.lake_id,
            "lat": cfg["lat"],
            "lon": cfg["lon"],
            "reason": req.reason,
            "status": "EN_ROUTE_SIM",
            "dispatched_at": time.time(),
        })
        sitl_step["mode"] = "AUTO_SURVEY"
        await publish("mission", active_mission)
        return {"label": "MOCK_DISPATCH", "station": cfg["station"], "mission": active_mission}

    @router.post("/drone/command")
    async def drone_command(req: DroneCmdIn, x_role: str = Header(default="operator")):
        if x_role not in ("operator", "Admin"):
            raise HTTPException(status_code=403, detail="Role not authorized for MAVLink commands.")
        sitl_step["mode"] = req.command
        ack = {"command": req.command, "ack": True, "mode": sitl_step["mode"], "latency_ms": 42}
        await publish("mission", ack)
        return ack

    @router.post("/sitl/step")
    async def sitl_tick(lake_id: str = None):
        sitl_step["i"] += 1
        i = sitl_step["i"]
        lid = lake_id or active_mission["lake_id"]
        cfg = get_basin_config(lid)
        frame = {
            "label": "MOCK_SITL",
            "lake_id": lid,
            "seq": i,
            "mode": sitl_step["mode"],
            "lat": round(cfg["lat"] + 0.001 * math.sin(i * 0.1), 6),
            "lon": round(cfg["lon"] + 0.001 * math.cos(i * 0.1), 6),
            "agl_m": round(30.0 + 2.0 * math.sin(i * 0.2), 2),
            "battery_v": round(max(44.4, 49.6 - i * 0.01), 2),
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
