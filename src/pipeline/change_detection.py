"""
Step 2: Glacial Lake Area Change Detection (Seasonal Baseline & Gap Handling).

Tracks lake area over time per lake and flags unusual expansion against that
lake's own seasonal baseline. Requires two consecutive observations or a second
independent source before raising the alert level. Explicitly flags cloud and
radar gaps as UNKNOWN — never as safe.
"""

from dataclasses import dataclass
from typing import List, Optional


@dataclass
class LakeObservation:
    """Single satellite-derived lake area observation."""
    lake_id: str
    timestamp: str          # ISO-8601 date/time
    month: int              # 1..12 for seasonal baseline lookup
    source: str             # e.g. "S1", "S2"
    area_km2: Optional[float]
    valid_coverage_pct: float  # % of lake buffer not obscured by cloud / radar shadow


class LakeChangeDetector:
    """Per-lake seasonal-baseline change detector with two-source confirmation."""

    def __init__(
        self,
        min_coverage_pct: float = 70.0,
        z_threshold: float = 2.0,
        rel_growth_threshold: float = 0.15,
    ):
        self.min_coverage_pct = min_coverage_pct
        self.z_threshold = z_threshold
        self.rel_growth_threshold = rel_growth_threshold
        # {lake_id: {month: (mean_area_km2, std_area_km2)}}
        self.seasonal_baselines: dict = {}
        # {lake_id: list of recent anomaly dicts}
        self._history: dict = {}

    def fit_baseline(self, lake_id: str, historical_obs: List[LakeObservation]) -> None:
        """Compute per-month seasonal mean and std from valid historical observations."""
        by_month = {}
        for obs in historical_obs:
            if obs.lake_id != lake_id:
                continue
            if obs.area_km2 is None or obs.valid_coverage_pct < self.min_coverage_pct:
                continue
            by_month.setdefault(obs.month, []).append(obs.area_km2)

        self.seasonal_baselines[lake_id] = {}
        for m, areas in by_month.items():
            mean_a = sum(areas) / len(areas)
            var_a = sum((a - mean_a) ** 2 for a in areas) / max(1, len(areas) - 1)
            std_a = max(var_a ** 0.5, 0.01 * mean_a, 1e-4)
            self.seasonal_baselines[lake_id][m] = (mean_a, std_a)

    def evaluate(self, obs: LakeObservation) -> dict:
        """
        Evaluate a new observation against the lake's seasonal baseline.
        Returns status in {"UNKNOWN", "NORMAL", "PENDING_CONFIRMATION", "ANOMALY_CONFIRMED"}.
        """
        if obs.area_km2 is None or obs.valid_coverage_pct < self.min_coverage_pct:
            return {
                "lake_id": obs.lake_id,
                "timestamp": obs.timestamp,
                "source": obs.source,
                "status": "UNKNOWN",
                "reason": f"Insufficient valid coverage ({obs.valid_coverage_pct:.1f}% < {self.min_coverage_pct:.1f}% — cloud or radar gap)",
                "raise_alert": False,
            }

        baselines = self.seasonal_baselines.get(obs.lake_id, {})
        if obs.month not in baselines:
            return {
                "lake_id": obs.lake_id,
                "timestamp": obs.timestamp,
                "source": obs.source,
                "status": "UNKNOWN",
                "reason": f"No seasonal baseline for month {obs.month}",
                "raise_alert": False,
            }

        mean_a, std_a = baselines[obs.month]
        rel_growth = (obs.area_km2 - mean_a) / max(mean_a, 1e-6)
        z_score = (obs.area_km2 - mean_a) / std_a
        is_anomalous = (z_score >= self.z_threshold) and (rel_growth >= self.rel_growth_threshold)

        hist = self._history.setdefault(obs.lake_id, [])
        hist.append({"timestamp": obs.timestamp, "source": obs.source, "anomalous": is_anomalous})

        if not is_anomalous:
            return {
                "lake_id": obs.lake_id,
                "timestamp": obs.timestamp,
                "source": obs.source,
                "status": "NORMAL",
                "area_km2": obs.area_km2,
                "baseline_mean_km2": round(mean_a, 4),
                "rel_growth": round(rel_growth, 4),
                "z_score": round(z_score, 2),
                "raise_alert": False,
            }

        # Require two observations or a second independent source
        recent_anomalies = [h for h in hist[-3:] if h["anomalous"]]
        distinct_sources = {h["source"] for h in recent_anomalies}
        confirmed = len(recent_anomalies) >= 2 or len(distinct_sources) >= 2

        return {
            "lake_id": obs.lake_id,
            "timestamp": obs.timestamp,
            "source": obs.source,
            "status": "ANOMALY_CONFIRMED" if confirmed else "PENDING_CONFIRMATION",
            "area_km2": obs.area_km2,
            "baseline_mean_km2": round(mean_a, 4),
            "rel_growth": round(rel_growth, 4),
            "z_score": round(z_score, 2),
            "confirming_sources": sorted(distinct_sources),
            "raise_alert": confirmed,
        }
