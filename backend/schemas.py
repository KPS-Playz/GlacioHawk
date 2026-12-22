"""Pydantic v2 schemas for GlacioHawk API (explicit REAL/SIMULATION/UNKNOWN labels)."""

from typing import List, Literal, Optional
from pydantic import BaseModel, Field

RoleType = Literal["Admin", "Service", "User"]
AlertState = Literal["NORMAL", "UNKNOWN", "WATCH", "WARNING", "EVACUATE"]


class WatchRequest(BaseModel):
    actor: str = Field(..., min_length=1, max_length=64)
    reason: str = Field(..., min_length=1, max_length=256)


class WarningRequest(BaseModel):
    actor: str = Field(..., min_length=1, max_length=64)
    source: str = Field(..., min_length=1, max_length=64)


class AckRequest(BaseModel):
    actor: str = Field(..., min_length=1, max_length=64)


class EvacuateRequest(BaseModel):
    actor: str = Field(..., min_length=1, max_length=64)
    villages: List[str] = Field(default_factory=list)
    hold_confirmed: bool = False


class ThresholdUpdateRequest(BaseModel):
    actor: str = Field(..., min_length=1, max_length=64)
    lake_level_evacuate_m: Optional[float] = Field(default=None, gt=0.1, le=20.0)
    river_level_evacuate_m: Optional[float] = Field(default=None, gt=0.1, le=20.0)
    warning_ack_timeout_sec: Optional[float] = Field(default=None, ge=30.0, le=3600.0)


class SensorIngestRequest(BaseModel):
    lake_level_rise_m: Optional[float] = None
    river_level_rise_m: Optional[float] = None
    moraine_vibration_g: Optional[float] = None


class HeartbeatRequest(BaseModel):
    node_id: str = Field(..., min_length=1, max_length=64)


class FieldReportRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=64)
    village: str = Field(..., min_length=1, max_length=64)
    observation: str = Field(..., min_length=1, max_length=500)


class LakeEvalRequest(BaseModel):
    lake_id: str = "Thame_Tarn"
    timestamp: str
    month: int = Field(..., ge=1, le=12)
    source: Literal["S1", "S2"]
    area_km2: Optional[float] = None
    valid_coverage_pct: float = Field(..., ge=0.0, le=100.0)
