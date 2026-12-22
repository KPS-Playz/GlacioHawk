"""
Step 5: GlacioHawk Alert State Machine & Role Rules (Logic Only, No UI).

States:
- NORMAL   : No active anomaly.
- UNKNOWN  : Sensor link / heartbeat lost or data gap (never treated as safe).
- WATCH    : Satellite or weather anomaly -> plan drone survey.
- WARNING  : Confirmed by drone, ground sensor, or official source -> get ready.
- EVACUATE : Upstream water level or river sensor crosses threshold -> siren
             fires automatically with NO human approval required.

Roles:
- Admin   : Confirms WATCH and WARNING, sets thresholds (every change logged).
- User    : Receives alert & evacuation route; submits field reports. Siren/SMS/voice
            dispatch is independent of any mobile app.
- Service : Backup when Admin is absent; escalates unacknowledged WARNING after
            timeout (e.g. 5 min) to secondary contact + local disaster authorities.
            Never cancels or downgrades an alert.
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional


ALERT_RANK = {"NORMAL": 0, "UNKNOWN": 1, "WATCH": 2, "WARNING": 3, "EVACUATE": 4}


@dataclass
class AlertConfig:
    lake_level_evacuate_m: float = 2.0
    river_level_evacuate_m: float = 3.0
    extreme_single_sensor_m: float = 4.0
    warning_ack_timeout_sec: float = 300.0  # 5 minutes
    heartbeat_timeout_sec: float = 120.0


@dataclass
class VillageNodeState:
    node_id: str
    last_heartbeat_ts: float
    siren_active: bool = False
    acknowledged: bool = False
    fault: bool = False


class GlacioHawkAlertMachine:
    """Prototype alert state machine with strict role boundaries and audit logging."""

    def __init__(self, lake_id: str, config: Optional[AlertConfig] = None):
        self.lake_id = lake_id
        self.config = config or AlertConfig()
        self.state = "NORMAL"
        self.siren_triggered = False
        self.warning_issued_ts: Optional[float] = None
        self.warning_acknowledged_by: Optional[str] = None
        self.escalated_to_authorities = False
        self.audit_log: List[dict] = []
        self.village_nodes: Dict[str, VillageNodeState] = {}

    def _log(self, actor: str, role: str, action: str, details: str) -> None:
        self.audit_log.append({
            "ts": datetime.now(timezone.utc).isoformat(),
            "lake_id": self.lake_id,
            "actor": actor,
            "role": role,
            "action": action,
            "state": self.state,
            "details": details,
        })

    def update_thresholds(self, actor: str, role: str, **kwargs) -> None:
        """Only Admin may update thresholds; every change is audit-logged."""
        if role != "Admin":
            raise PermissionError(f"Role '{role}' cannot modify thresholds (Admin only).")
        for k, v in kwargs.items():
            if not hasattr(self.config, k):
                raise ValueError(f"Unknown threshold '{k}'")
            old = getattr(self.config, k)
            setattr(self.config, k, v)
            self._log(actor, role, "UPDATE_THRESHOLD", f"{k}: {old} -> {v}")

    def confirm_watch(self, actor: str, role: str, reason: str) -> str:
        """Admin confirms WATCH (satellite/weather anomaly -> plan drone survey)."""
        if role != "Admin":
            raise PermissionError(f"Role '{role}' cannot confirm WATCH (Admin only).")
        if ALERT_RANK[self.state] < ALERT_RANK["WATCH"]:
            self.state = "WATCH"
        self._log(actor, role, "CONFIRM_WATCH", reason)
        return self.state

    def confirm_warning(self, actor: str, role: str, source: str, now_ts: float) -> str:
        """
        Admin confirms WARNING (from drone, ground sensor, or official source).
        Tells people to get ready.
        """
        if role != "Admin":
            raise PermissionError(f"Role '{role}' cannot confirm WARNING (Admin only).")
        if ALERT_RANK[self.state] < ALERT_RANK["WARNING"]:
            self.state = "WARNING"
            self.warning_issued_ts = now_ts
        self._log(actor, role, "CONFIRM_WARNING", f"Confirmed by source={source}")
        return self.state

    def acknowledge_warning(self, actor: str, role: str) -> None:
        if role not in ("Admin", "Service"):
            raise PermissionError(f"Role '{role}' cannot acknowledge WARNING.")
        self.warning_acknowledged_by = actor
        self._log(actor, role, "ACK_WARNING", "Warning acknowledged")

    def check_service_escalation(self, now_ts: float) -> bool:
        """
        Service role: if WARNING is unacknowledged past timeout, escalate to
        secondary contact and local disaster authorities. Never cancels/downgrades.
        """
        if (
            self.state == "WARNING"
            and self.warning_acknowledged_by is None
            and self.warning_issued_ts is not None
            and (now_ts - self.warning_issued_ts) >= self.config.warning_ack_timeout_sec
            and not self.escalated_to_authorities
        ):
            self.escalated_to_authorities = True
            self._log(
                "system-service",
                "Service",
                "ESCALATE_WARNING",
                "Unacknowledged WARNING timed out; escalated to secondary contact and disaster authorities.",
            )
            return True
        return False

    def ingest_ground_sensors(
        self,
        lake_level_rise_m: Optional[float],
        river_level_rise_m: Optional[float],
        moraine_vibration_g: Optional[float] = None,
    ) -> dict:
        """
        Automatic EVACUATE logic:
        - Two sensors crossing thresholds confirm EVACUATE.
        - One extreme reading still triggers EVACUATE.
        - Siren fires automatically with NO human approval.
        - Missing readings never downgrade an active alert or report safe.
        """
        if lake_level_rise_m is None and river_level_rise_m is None:
            if self.state == "NORMAL":
                self.state = "UNKNOWN"
            self._log("sensor-bus", "System", "SENSOR_GAP", "All ground sensor readings missing -> UNKNOWN")
            return {"state": self.state, "siren_active": self.siren_triggered}

        lake_trip = lake_level_rise_m is not None and lake_level_rise_m >= self.config.lake_level_evacuate_m
        river_trip = river_level_rise_m is not None and river_level_rise_m >= self.config.river_level_evacuate_m
        vib_trip = moraine_vibration_g is not None and moraine_vibration_g >= 0.15

        extreme_single = (
            (lake_level_rise_m is not None and lake_level_rise_m >= self.config.extreme_single_sensor_m)
            or (river_level_rise_m is not None and river_level_rise_m >= self.config.extreme_single_sensor_m)
        )

        tripped_count = int(lake_trip) + int(river_trip) + int(vib_trip)
        if tripped_count >= 2 or extreme_single or lake_trip or river_trip:
            self.state = "EVACUATE"
            self.siren_triggered = True
            for node in self.village_nodes.values():
                if not node.fault:
                    node.siren_active = True
            self._log(
                "sensor-bus",
                "System",
                "AUTO_EVACUATE_SIREN",
                f"lake={lake_level_rise_m}, river={river_level_rise_m}, vib={moraine_vibration_g}",
            )

        return {
            "state": self.state,
            "siren_active": self.siren_triggered,
            "channels": ["Local Acoustic Siren", "SMS Broadcast", "Voice Call"],
        }

    def check_village_heartbeats(self, now_ts: float) -> List[str]:
        """Loss of heartbeat marks node faulted (never shown as safe)."""
        faulted = []
        for node_id, node in self.village_nodes.items():
            if (now_ts - node.last_heartbeat_ts) > self.config.heartbeat_timeout_sec:
                node.fault = True
                faulted.append(node_id)
                self._log("heartbeat-monitor", "System", "NODE_LINK_LOSS", f"Village node {node_id} faulted")
        return faulted

    def submit_user_report(self, user_id: str, observation: str) -> None:
        """User role: villagers can report what they see; cannot cancel/downgrade."""
        self._log(user_id, "User", "FIELD_REPORT", observation)
