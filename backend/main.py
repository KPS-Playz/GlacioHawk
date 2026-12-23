"""FastAPI Backend for GlacioHawk (Prototype — Not a Certified Warning System)."""

import asyncio
import os
import sys
import time
from typing import Optional, Set
from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from src.pipeline.alert_state_machine import GlacioHawkAlertMachine, VillageNodeState
from src.pipeline.change_detection import LakeChangeDetector, LakeObservation
from backend.automation import SatelliteAutomationWorker
from backend.basin_registry import BASIN_CONFIGS
from backend.cache_and_limit import RouteRateLimiter, TTLCache
from backend.realtime_ds import RealTimeAnalyticsEngine
from backend.schemas import (
    AckRequest, EvacuateRequest, FieldReportRequest, HeartbeatRequest,
    LakeEvalRequest, RoleType, SensorIngestRequest, ThresholdUpdateRequest,
    WarningRequest, WatchRequest,
)
from backend.scheduler import EscalationMinHeap, RiverBasinDAG
from backend.store import GlacioHawkStore
from backend.v1_router import build_v1_router


def create_app(db_path: str = "data/glaciohawk.db") -> FastAPI:
    app = FastAPI(title="GlacioHawk Early Warning API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    store = GlacioHawkStore(db_path=db_path)
    now = time.time()
    heap = EscalationMinHeap()
    ws_clients: Set[WebSocket] = set()

    def _make_audit(lid: str):
        def _fn(actor: str, role: str, action: str, details: str) -> None:
            m = basins[lid]["machine"]
            store.append_audit(lid, actor, role, action, m.state, details)
        return _fn

    basins = {}
    for lid, cfg in BASIN_CONFIGS.items():
        m = GlacioHawkAlertMachine(lid)
        for v in cfg["villages"]:
            m.village_nodes[v["village"]] = VillageNodeState(v["village"], last_heartbeat_ts=now)
        det = LakeChangeDetector()
        if lid == "Thame_Tarn":
            det.fit_baseline(lid, [
                LakeObservation(lid, "2023-08-01", 8, "S2", 0.42, 92.0),
                LakeObservation(lid, "2024-08-01", 8, "S1", 0.44, 88.0),
            ])
        audit_fn = _make_audit(lid)
        basins[lid] = {
            "lake_id": lid,
            "cfg": cfg,
            "machine": m,
            "dag": RiverBasinDAG(cfg["edges"]),
            "detector": det,
            "gauges": {"lake_level_m": None, "river_level_m": None, "status": "UNKNOWN", "updated_at": None},
            "audit": audit_fn,
            "automation": SatelliteAutomationWorker(lid, det, m, audit_fn),
        }

    def _b(lake_id: str = "Thame_Tarn"):
        return basins.get(lake_id, basins["Thame_Tarn"])

    async def _broadcast(event: str, payload: dict) -> None:
        dead = []
        for ws in list(ws_clients):
            try:
                await ws.send_json({"event": event, **payload})
            except Exception:
                dead.append(ws)
        for d in dead:
            ws_clients.discard(d)

    @app.get("/api/health")
    def health(lake_id: str = "Thame_Tarn"):
        return {"status": "ok", "prototype": True, "certified": False, "state": _b(lake_id)["machine"].state}

    @app.get("/api/overview")
    def overview(lake_id: str = "Thame_Tarn"):
        b = _b(lake_id)
        m = b["machine"]
        return {
            "lake_id": m.lake_id,
            "lat": b["cfg"]["lat"],
            "lon": b["cfg"]["lon"],
            "elev_m": b["cfg"]["elev_m"],
            "basin": b["cfg"]["basin"],
            "state": m.state,
            "siren_triggered": m.siren_triggered,
            "escalated_to_authorities": m.escalated_to_authorities,
            "warning_acknowledged_by": m.warning_acknowledged_by,
            "thresholds": m.config.__dict__,
            "basin_order": b["dag"].topological_order(),
            "gauges": b["gauges"],
            "village_nodes": [vars(v) for v in m.village_nodes.values()],
            "arrival_estimates": {
                "label": "SIMULATION",
                "villages": b["cfg"]["villages"],
            },
        }

    @app.get("/api/drone/terrain")
    def drone_terrain():
        return {
            "label": "DEMO_METADATA",
            "survey_area": "Thame_Moraine_Dam",
            "limitations": [
                "Drone cannot see inside dam core.",
                "Flight may be grounded in heavy monsoon weather.",
                "LiDAR does not measure water depth.",
            ],
            "segmentation_classes": ["background", "water", "ice", "rock"],
            "model_status": "Awaiting labelled UAV RGB tiles (no scores invented).",
        }

    @app.post("/api/lakes/evaluate")
    def evaluate_lake(req: LakeEvalRequest):
        b = _b(req.lake_id)
        res = b["detector"].evaluate(LakeObservation(**req.model_dump()))
        res["data_label"] = "REAL_OR_GAP" if res["status"] == "UNKNOWN" else "OBSERVATION"
        return res

    @app.post("/api/alerts/watch")
    async def confirm_watch(req: WatchRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="Admin")):
        b = _b(lake_id)
        try:
            state = b["machine"].confirm_watch(req.actor, x_role, req.reason)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        b["audit"](req.actor, x_role, "CONFIRM_WATCH", req.reason)
        await _broadcast("state_change", {"lake_id": b["lake_id"], "state": state})
        return {"state": state}

    @app.post("/api/alerts/warning")
    async def confirm_warning(req: WarningRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="Admin")):
        b = _b(lake_id)
        m = b["machine"]
        now_ts = time.time()
        try:
            state = m.confirm_warning(req.actor, x_role, req.source, now_ts=now_ts)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        heap.schedule(now_ts + m.config.warning_ack_timeout_sec, "warning_ack", m.lake_id)
        b["audit"](req.actor, x_role, "CONFIRM_WARNING", f"source={req.source}")
        await _broadcast("state_change", {"lake_id": m.lake_id, "state": state})
        return {"state": state, "ack_timeout_sec": m.config.warning_ack_timeout_sec}

    @app.post("/api/alerts/ack")
    def ack_warning(req: AckRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="Admin")):
        b = _b(lake_id)
        try:
            b["machine"].acknowledge_warning(req.actor, x_role)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        b["audit"](req.actor, x_role, "ACK_WARNING", "Acknowledged")
        return {"acknowledged_by": req.actor}

    @app.post("/api/alerts/evacuate")
    async def manual_evacuate(req: EvacuateRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="Admin")):
        if x_role not in ("Admin", "Service"):
            raise HTTPException(status_code=403, detail="Only Admin or Service can trigger manual Hold-2s EVACUATE.")
        if not req.hold_confirmed:
            raise HTTPException(status_code=400, detail="Hold-2s confirmation required to prevent accidental trigger.")
        b = _b(lake_id)
        m = b["machine"]
        m.state = "EVACUATE"
        m.siren_triggered = True
        targets = req.villages or list(m.village_nodes.keys())
        for vid in targets:
            if vid in m.village_nodes and not m.village_nodes[vid].fault:
                m.village_nodes[vid].siren_active = True
        b["audit"](req.actor, x_role, "MANUAL_EVACUATE_HOLD_2S", f"targets={targets}")
        await _broadcast("siren", {"lake_id": m.lake_id, "state": "EVACUATE", "targets": targets})
        return {"state": m.state, "siren_active": True, "targets": targets}

    @app.post("/api/alerts/cancel")
    async def cancel_active_alert(req: AckRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="Admin")):
        if x_role != "Admin":
            raise HTTPException(status_code=403, detail="Only Admin can cancel an active alert.")
        b = _b(lake_id)
        m = b["machine"]
        m.state = "NORMAL"
        m.siren_triggered = False
        m.warning_acknowledged_by = None
        m.escalated_to_authorities = False
        for v in m.village_nodes.values():
            v.siren_active = False
        b["audit"](req.actor, x_role, "CANCEL_ACTIVE_ALERT", "Reset to NORMAL by Admin")
        await _broadcast("alert_cancelled", {"lake_id": m.lake_id, "state": "NORMAL"})
        return {"state": m.state, "siren_active": False}

    @app.post("/api/alerts/thresholds")
    def update_thresholds(req: ThresholdUpdateRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="Admin")):
        b = _b(lake_id)
        m = b["machine"]
        updates = {k: v for k, v in req.model_dump(exclude={"actor"}).items() if v is not None}
        try:
            m.update_thresholds(req.actor, x_role, **updates)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        b["audit"](req.actor, x_role, "UPDATE_THRESHOLD", str(updates))
        return {"thresholds": m.config.__dict__}

    @app.post("/api/sensors/ingest")
    async def ingest_sensors(req: SensorIngestRequest, lake_id: str = "Thame_Tarn"):
        b = _b(lake_id)
        g = b["gauges"]
        g["lake_level_m"] = req.lake_level_rise_m
        g["river_level_m"] = req.river_level_rise_m
        g["updated_at"] = time.time()
        g["status"] = "UNKNOWN" if (req.lake_level_rise_m is None and req.river_level_rise_m is None) else "ONLINE"
        res = b["machine"].ingest_ground_sensors(
            lake_level_rise_m=req.lake_level_rise_m,
            river_level_rise_m=req.river_level_rise_m,
            moraine_vibration_g=req.moraine_vibration_g,
        )
        b["audit"]("sensor-bus", "System", "SENSOR_INGEST", str(res))
        await _broadcast("sensor_update", {"lake_id": b["lake_id"], **res})
        return res

    @app.post("/api/nodes/heartbeat")
    def node_heartbeat(req: HeartbeatRequest, lake_id: str = "Thame_Tarn"):
        now_ts = time.time()
        b = _b(lake_id)
        node = b["machine"].village_nodes.get(req.node_id)
        if not node:
            for other in basins.values():
                if req.node_id in other["machine"].village_nodes:
                    b = other
                    node = other["machine"].village_nodes[req.node_id]
                    break
        if not node:
            raise HTTPException(status_code=404, detail="Unknown village node")
        node.last_heartbeat_ts = now_ts
        node.fault = False
        heap.schedule(now_ts + b["machine"].config.heartbeat_timeout_sec, "heartbeat", req.node_id)
        return {"node_id": req.node_id, "status": "ONLINE"}

    @app.post("/api/service/tick")
    def service_tick(simulated_now_ts: float = None, lake_id: str = "Thame_Tarn"):
        b = _b(lake_id)
        m = b["machine"]
        now_ts = simulated_now_ts if simulated_now_ts is not None else time.time()
        escalated = m.check_service_escalation(now_ts)
        faulted = m.check_village_heartbeats(now_ts)
        due = heap.pop_due(now_ts)
        if escalated:
            b["audit"]("system-service", "Service", "ESCALATE_WARNING", "Ack timeout exceeded")
        for fid in faulted:
            b["audit"]("heartbeat-monitor", "System", "NODE_LINK_LOSS", f"{fid} -> UNKNOWN")
        return {"escalated": escalated, "faulted_nodes": faulted, "due_events": len(due)}

    @app.post("/api/reports")
    def submit_report(req: FieldReportRequest, lake_id: str = "Thame_Tarn", x_role: RoleType = Header(default="User")):
        b = _b(lake_id)
        b["machine"].submit_user_report(req.user_id, f"{req.village}: {req.observation}")
        saved = store.add_field_report(req.user_id, req.village, req.observation)
        b["audit"](req.user_id, x_role, "FIELD_REPORT", f"{req.village}: {req.observation}")
        return saved

    @app.get("/api/reports")
    def get_reports():
        return {"reports": store.list_field_reports()}

    @app.get("/api/audit")
    def get_audit():
        return {"audit": store.list_audit()}

    @app.get("/api/automation/status")
    def automation_status(auto_fetch: bool = True, lake_id: str = "Thame_Tarn"):
        b = _b(lake_id)
        if auto_fetch and b["automation"].last_run is None:
            b["automation"].run_once(satellite_obs=None, lat=b["cfg"]["lat"], lon=b["cfg"]["lon"])
        return {"last_run": b["automation"].last_run}

    auto_cache = TTLCache(max_entries=16)
    auto_limiter = RouteRateLimiter(capacity=5, refill_per_sec=0.2)
    ds_engine = RealTimeAnalyticsEngine()

    @app.get("/api/v1/analytics/live")
    def analytics_live(lake_id: str = "Thame_Tarn"):
        b = _b(lake_id)
        return ds_engine.step(b["automation"].last_run, b["gauges"])

    @app.post("/api/automation/run")
    async def automation_run(
        area_km2: Optional[float] = None,
        valid_coverage_pct: float = 0.0,
        source: str = "S1",
        lake_id: str = "Thame_Tarn",
        x_role: RoleType = Header(default="Admin"),
    ):
        if x_role not in ("Admin", "Service"):
            raise HTTPException(status_code=403, detail="Only Admin or Service can trigger automation.")
        b = _b(lake_id)
        obs = (
            LakeObservation(
                lake_id=b["lake_id"],
                timestamp=time.strftime("%Y-%m-%d"),
                month=time.gmtime().tm_mon,
                source=source,
                area_km2=area_km2,
                valid_coverage_pct=valid_coverage_pct,
            )
            if area_km2 is not None or valid_coverage_pct > 0.0
            else None
        )
        cache_key = f"climate_latest:{b['lake_id']}"
        if obs is None:
            cached = auto_cache.get(cache_key)
            if cached is not None:
                return {**cached, "cached": True}
        if not auto_limiter.allow(x_role):
            raise HTTPException(status_code=429, detail="Rate limit exceeded; please wait a few seconds.")
        res = b["automation"].run_once(satellite_obs=obs, lat=b["cfg"]["lat"], lon=b["cfg"]["lon"])
        if obs is None:
            auto_cache.set(cache_key, res, ttl_sec=30)
        await _broadcast("automation_run", res)
        return res

    @app.websocket("/ws/telemetry")
    async def ws_telemetry(ws: WebSocket):
        await ws.accept()
        ws_clients.add(ws)
        try:
            await ws.send_json({"event": "connected", "state": _b()["machine"].state})
            while True:
                try:
                    await asyncio.wait_for(ws.receive_text(), timeout=1.0)
                except asyncio.TimeoutError:
                    b = _b()
                    await ws.send_json({"event": "ds_1hz", "data": ds_engine.step(b["automation"].last_run, b["gauges"])})
        except WebSocketDisconnect:
            ws_clients.discard(ws)

    app.state.glaciohawk_store = store
    app.include_router(build_v1_router())
    return app


app = create_app()
