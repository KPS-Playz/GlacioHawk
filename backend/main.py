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
    machine = GlacioHawkAlertMachine("Thame_Tarn")
    now = time.time()
    for nid in ("Thame_Village", "Namche_Confluence", "Jorsalle", "Phakding", "Lukla_Valley"):
        machine.village_nodes[nid] = VillageNodeState(nid, last_heartbeat_ts=now)

    basin_dag = RiverBasinDAG([
        ("Thame_Tarn", "Thame_Village"),
        ("Thame_Village", "Namche_Confluence"),
        ("Namche_Confluence", "Jorsalle"),
        ("Jorsalle", "Phakding"),
        ("Phakding", "Lukla_Valley"),
    ])

    detector = LakeChangeDetector()
    detector.fit_baseline("Thame_Tarn", [
        LakeObservation("Thame_Tarn", "2023-08-01", 8, "S2", 0.42, 92.0),
        LakeObservation("Thame_Tarn", "2024-08-01", 8, "S1", 0.44, 88.0),
    ])

    latest_gauges = {"lake_level_m": None, "river_level_m": None, "status": "UNKNOWN", "updated_at": None}
    heap = EscalationMinHeap()
    ws_clients: Set[WebSocket] = set()

    def _sync_audit(actor: str, role: str, action: str, details: str) -> None:
        store.append_audit(machine.lake_id, actor, role, action, machine.state, details)

    automation = SatelliteAutomationWorker(machine.lake_id, detector, machine, _sync_audit)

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
    def health():
        return {"status": "ok", "prototype": True, "certified": False, "state": machine.state}

    @app.get("/api/overview")
    def overview():
        return {
            "lake_id": machine.lake_id,
            "state": machine.state,
            "siren_triggered": machine.siren_triggered,
            "escalated_to_authorities": machine.escalated_to_authorities,
            "warning_acknowledged_by": machine.warning_acknowledged_by,
            "thresholds": machine.config.__dict__,
            "basin_order": basin_dag.topological_order(),
            "gauges": latest_gauges,
            "village_nodes": [vars(v) for v in machine.village_nodes.values()],
            "arrival_estimates": {
                "label": "SIMULATION",
                "villages": [
                    {"village": "Thame_Village", "distance_km": 7.96, "earliest_min": 3.4, "typical_min": 4.5},
                    {"village": "Namche_Confluence", "distance_km": 15.39, "earliest_min": 9.9, "typical_min": 13.2},
                    {"village": "Jorsalle", "distance_km": 18.63, "earliest_min": 11.4, "typical_min": 15.3},
                    {"village": "Phakding", "distance_km": 23.53, "earliest_min": 14.0, "typical_min": 18.7},
                    {"village": "Lukla_Valley", "distance_km": 29.90, "earliest_min": 24.9, "typical_min": 33.4},
                ],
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
        res = detector.evaluate(LakeObservation(**req.model_dump()))
        res["data_label"] = "REAL_OR_GAP" if res["status"] == "UNKNOWN" else "OBSERVATION"
        return res

    @app.post("/api/alerts/watch")
    async def confirm_watch(req: WatchRequest, x_role: RoleType = Header(default="Admin")):
        try:
            state = machine.confirm_watch(req.actor, x_role, req.reason)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        _sync_audit(req.actor, x_role, "CONFIRM_WATCH", req.reason)
        await _broadcast("state_change", {"state": state})
        return {"state": state}

    @app.post("/api/alerts/warning")
    async def confirm_warning(req: WarningRequest, x_role: RoleType = Header(default="Admin")):
        now_ts = time.time()
        try:
            state = machine.confirm_warning(req.actor, x_role, req.source, now_ts=now_ts)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        heap.schedule(now_ts + machine.config.warning_ack_timeout_sec, "warning_ack", machine.lake_id)
        _sync_audit(req.actor, x_role, "CONFIRM_WARNING", f"source={req.source}")
        await _broadcast("state_change", {"state": state})
        return {"state": state, "ack_timeout_sec": machine.config.warning_ack_timeout_sec}

    @app.post("/api/alerts/ack")
    def ack_warning(req: AckRequest, x_role: RoleType = Header(default="Admin")):
        try:
            machine.acknowledge_warning(req.actor, x_role)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        _sync_audit(req.actor, x_role, "ACK_WARNING", "Acknowledged")
        return {"acknowledged_by": req.actor}

    @app.post("/api/alerts/evacuate")
    async def manual_evacuate(req: EvacuateRequest, x_role: RoleType = Header(default="Admin")):
        if x_role not in ("Admin", "Service"):
            raise HTTPException(status_code=403, detail="Only Admin or Service can trigger manual Hold-2s EVACUATE.")
        if not req.hold_confirmed:
            raise HTTPException(status_code=400, detail="Hold-2s confirmation required to prevent accidental trigger.")
        machine.state = "EVACUATE"
        machine.siren_triggered = True
        targets = req.villages or list(machine.village_nodes.keys())
        for vid in targets:
            if vid in machine.village_nodes and not machine.village_nodes[vid].fault:
                machine.village_nodes[vid].siren_active = True
        _sync_audit(req.actor, x_role, "MANUAL_EVACUATE_HOLD_2S", f"targets={targets}")
        await _broadcast("siren", {"state": "EVACUATE", "targets": targets})
        return {"state": machine.state, "siren_active": True, "targets": targets}

    @app.post("/api/alerts/cancel")
    async def cancel_active_alert(req: AckRequest, x_role: RoleType = Header(default="Admin")):
        if x_role != "Admin":
            raise HTTPException(status_code=403, detail="Only Admin can cancel an active alert.")
        machine.state = "NORMAL"
        machine.siren_triggered = False
        machine.warning_acknowledged_by = None
        machine.escalated_to_authorities = False
        for v in machine.village_nodes.values():
            v.siren_active = False
        _sync_audit(req.actor, x_role, "CANCEL_ACTIVE_ALERT", "Reset to NORMAL by Admin")
        await _broadcast("alert_cancelled", {"state": "NORMAL"})
        return {"state": machine.state, "siren_active": False}

    @app.post("/api/alerts/thresholds")
    def update_thresholds(req: ThresholdUpdateRequest, x_role: RoleType = Header(default="Admin")):
        updates = {k: v for k, v in req.model_dump(exclude={"actor"}).items() if v is not None}
        try:
            machine.update_thresholds(req.actor, x_role, **updates)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc))
        _sync_audit(req.actor, x_role, "UPDATE_THRESHOLD", str(updates))
        return {"thresholds": machine.config.__dict__}

    @app.post("/api/sensors/ingest")
    async def ingest_sensors(req: SensorIngestRequest):
        latest_gauges["lake_level_m"] = req.lake_level_rise_m
        latest_gauges["river_level_m"] = req.river_level_rise_m
        latest_gauges["updated_at"] = time.time()
        latest_gauges["status"] = "UNKNOWN" if (req.lake_level_rise_m is None and req.river_level_rise_m is None) else "ONLINE"
        res = machine.ingest_ground_sensors(
            lake_level_rise_m=req.lake_level_rise_m,
            river_level_rise_m=req.river_level_rise_m,
            moraine_vibration_g=req.moraine_vibration_g,
        )
        _sync_audit("sensor-bus", "System", "SENSOR_INGEST", str(res))
        await _broadcast("sensor_update", res)
        return res

    @app.post("/api/nodes/heartbeat")
    def node_heartbeat(req: HeartbeatRequest):
        now_ts = time.time()
        node = machine.village_nodes.get(req.node_id)
        if not node:
            raise HTTPException(status_code=404, detail="Unknown village node")
        node.last_heartbeat_ts = now_ts
        node.fault = False
        heap.schedule(now_ts + machine.config.heartbeat_timeout_sec, "heartbeat", req.node_id)
        return {"node_id": req.node_id, "status": "ONLINE"}

    @app.post("/api/service/tick")
    def service_tick(simulated_now_ts: float = None):
        now_ts = simulated_now_ts if simulated_now_ts is not None else time.time()
        escalated = machine.check_service_escalation(now_ts)
        faulted = machine.check_village_heartbeats(now_ts)
        due = heap.pop_due(now_ts)
        if escalated:
            _sync_audit("system-service", "Service", "ESCALATE_WARNING", "Ack timeout exceeded")
        for fid in faulted:
            _sync_audit("heartbeat-monitor", "System", "NODE_LINK_LOSS", f"{fid} -> UNKNOWN")
        return {"escalated": escalated, "faulted_nodes": faulted, "due_events": len(due)}

    @app.post("/api/reports")
    def submit_report(req: FieldReportRequest, x_role: RoleType = Header(default="User")):
        machine.submit_user_report(req.user_id, f"{req.village}: {req.observation}")
        saved = store.add_field_report(req.user_id, req.village, req.observation)
        _sync_audit(req.user_id, x_role, "FIELD_REPORT", f"{req.village}: {req.observation}")
        return saved

    @app.get("/api/reports")
    def get_reports():
        return {"reports": store.list_field_reports()}

    @app.get("/api/audit")
    def get_audit():
        return {"audit": store.list_audit()}

    @app.get("/api/automation/status")
    def automation_status(auto_fetch: bool = True):
        if auto_fetch and automation.last_run is None:
            automation.run_once(satellite_obs=None)
        return {"last_run": automation.last_run}

    auto_cache = TTLCache(max_entries=16)
    auto_limiter = RouteRateLimiter(capacity=5, refill_per_sec=0.2)
    ds_engine = RealTimeAnalyticsEngine()

    @app.get("/api/v1/analytics/live")
    def analytics_live():
        return ds_engine.step(automation.last_run, latest_gauges)

    @app.post("/api/automation/run")
    async def automation_run(
        area_km2: Optional[float] = None,
        valid_coverage_pct: float = 0.0,
        source: str = "S1",
        x_role: RoleType = Header(default="Admin"),
    ):
        if x_role not in ("Admin", "Service"):
            raise HTTPException(status_code=403, detail="Only Admin or Service can trigger automation.")
        obs = (
            LakeObservation(
                lake_id=machine.lake_id,
                timestamp=time.strftime("%Y-%m-%d"),
                month=time.gmtime().tm_mon,
                source=source,
                area_km2=area_km2,
                valid_coverage_pct=valid_coverage_pct,
            )
            if area_km2 is not None or valid_coverage_pct > 0.0
            else None
        )
        if obs is None:
            cached = auto_cache.get("climate_latest")
            if cached is not None:
                return {**cached, "cached": True}
        if not auto_limiter.allow(x_role):
            raise HTTPException(status_code=429, detail="Rate limit exceeded; please wait a few seconds.")
        res = automation.run_once(satellite_obs=obs)
        if obs is None:
            auto_cache.set("climate_latest", res, ttl_sec=30)
        await _broadcast("automation_run", res)
        return res

    @app.websocket("/ws/telemetry")
    async def ws_telemetry(ws: WebSocket):
        await ws.accept()
        ws_clients.add(ws)
        try:
            await ws.send_json({"event": "connected", "state": machine.state})
            while True:
                try:
                    await asyncio.wait_for(ws.receive_text(), timeout=1.0)
                except asyncio.TimeoutError:
                    await ws.send_json({"event": "ds_1hz", "data": ds_engine.step(automation.last_run, latest_gauges)})
        except WebSocketDisconnect:
            ws_clients.discard(ws)

    app.state.glaciohawk_store = store
    app.include_router(build_v1_router())
    return app


app = create_app()
