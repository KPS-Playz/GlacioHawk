"""1 Hz Real-Time Python Data-Science Engine (EWMA, Z-Score, PDD Melt, Basin Risk)."""

import math
import time
from typing import Any, Dict, List, Optional

from backend.ds_primitives import AlertPriorityQueue, EWMAFilter, RingBuffer
from backend.glo_loader import load_glo_lake_records


class RealTimeAnalyticsEngine:
    """Computes second-by-second hydro-meteorological and anomaly indices."""

    def __init__(self) -> None:
        self.temp_ring = RingBuffer(capacity=120)
        self.rain_ring = RingBuffer(capacity=120)
        self.discharge_ring = RingBuffer(capacity=120)
        self.discharge_ewma = EWMAFilter(alpha=0.25)
        self.glo_lakes = load_glo_lake_records()
        self.tick_count = 0

    @staticmethod
    def _zscore(values: List[float], latest: float) -> float:
        if len(values) < 3:
            return 0.0
        mean = sum(values) / len(values)
        var = sum((v - mean) ** 2 for v in values) / len(values)
        std = math.sqrt(var)
        return round((latest - mean) / std, 3) if std > 1e-6 else 0.0

    @staticmethod
    def compute_pdd_48h(temp_c: List[float]) -> float:
        """Positive Degree-Day melt index over 48h hourly forecast."""
        if not temp_c:
            return 0.0
        return round(sum(max(0.0, float(t)) for t in temp_c) / 24.0, 3)

    def step(self, climate: Optional[Dict[str, Any]], gauges: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        self.tick_count += 1
        has_climate = bool(climate and climate.get("current_temp_c") is not None)
        temp_now = float(climate["current_temp_c"]) if has_climate else None
        rain_7d = float(climate.get("rain_7d_mm") or 0.0) if climate else None
        glofas = float(climate["glofas_discharge_m3s"]) if (climate and climate.get("glofas_discharge_m3s") is not None) else None

        if temp_now is not None:
            self.temp_ring.push(temp_now)
        if rain_7d is not None:
            self.rain_ring.push(rain_7d)
        if glofas is not None:
            self.discharge_ring.push(glofas)
            ewma_q = round(self.discharge_ewma.update(glofas), 3)
            z_q = self._zscore(self.discharge_ring.to_list(), glofas)
        else:
            ewma_q = None
            z_q = None

        f48 = climate.get("forecast_48h") if climate else None
        pdd_48h = self.compute_pdd_48h(f48.get("temp_c", [])) if f48 else None
        api_ratio = round(rain_7d / 90.0, 3) if rain_7d is not None else None

        pq = AlertPriorityQueue()
        ranked_basins = []
        for lk in self.glo_lakes:
            exp = lk.get("expansion_rate_pct_yr")
            if exp is None:
                score = 0.0
            else:
                base = max(0.0, float(exp)) * 0.25 + (api_ratio or 0.0) * 0.4 + min(1.0, (pdd_48h or 0.0) / 10.0) * 0.35
                score = round(min(1.0, base), 3)
            sev = "AMBER" if score >= 0.6 else "GREEN"
            pq.push({
                "lake_id": lk["lake_id"],
                "severity": sev,
                "confidence": score,
                "arrival_min": 18.0 if lk["lake_id"] == "Thame_Tarn" else 35.0,
                "score": score,
                "area_km2": lk.get("area_km2"),
            })
        ranked_basins = pq.top_k(4)

        has_sensor = bool(gauges and (gauges.get("lake_level_m") is not None or gauges.get("river_level_m") is not None))
        return {
            "ts": round(time.time(), 2),
            "tick": self.tick_count,
            "rate_hz": 1,
            "pdd_melt_index_48h": pdd_48h,
            "rain_7d_ratio": api_ratio,
            "glofas_ewma_m3s": ewma_q,
            "glofas_zscore": z_q,
            "anomaly_flag": bool(z_q is not None and abs(z_q) >= 2.0),
            "sensor_status": "ONLINE" if has_sensor else "UNKNOWN",
            "ranked_basins": ranked_basins,
            "data_label": "REAL_DS_1HZ" if has_climate else "WAITING_CLIMATE",
        }
