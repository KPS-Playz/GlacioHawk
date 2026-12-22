"""Core Data Structures & Algorithms for GlacioHawk (O(1) RingBuffer, EWMA, HysteresisFSM, PriorityQueue, TokenBucket)."""

import heapq
import time
from typing import Any, List, Optional, Tuple

SEVERITY_RANK = {"RED": 3, "AMBER": 2, "GREEN": 1, "UNKNOWN": 0}


class RingBuffer:
    """Fixed-capacity O(1) circular queue (default 600 samples) to bound memory."""

    def __init__(self, capacity: int = 600):
        if capacity <= 0:
            raise ValueError("capacity must be > 0")
        self.capacity = capacity
        self._buf: List[Optional[Any]] = [None] * capacity
        self._head = 0
        self._size = 0

    def push(self, item: Any) -> None:
        self._buf[self._head] = item
        self._head = (self._head + 1) % self.capacity
        if self._size < self.capacity:
            self._size += 1

    def to_list(self) -> List[Any]:
        if self._size < self.capacity:
            return list(self._buf[: self._size])
        return self._buf[self._head :] + self._buf[: self._head]

    def latest(self) -> Optional[Any]:
        if self._size == 0:
            return None
        return self._buf[(self._head - 1) % self.capacity]

    def __len__(self) -> int:
        return self._size


class EWMAFilter:
    """Exponentially Weighted Moving Average filter for noisy AGL / lake dA% streams."""

    def __init__(self, alpha: float = 0.3):
        if not 0.0 < alpha <= 1.0:
            raise ValueError("alpha must be in (0, 1]")
        self.alpha = alpha
        self.value: Optional[float] = None

    def update(self, sample: float) -> float:
        if self.value is None:
            self.value = float(sample)
        else:
            self.value = self.alpha * float(sample) + (1.0 - self.alpha) * self.value
        return self.value


class HysteresisFSM:
    """Debounced GREEN -> AMBER -> RED state machine requiring N consecutive breach frames."""

    def __init__(self, required_frames: int = 3, amber_thresh: float = 0.45, red_thresh: float = 0.75):
        self.required_frames = max(1, required_frames)
        self.amber_thresh = amber_thresh
        self.red_thresh = red_thresh
        self.state = "GREEN"
        self._streak = 0

    def step(self, risk_score: float) -> str:
        target = "RED" if risk_score >= self.red_thresh else ("AMBER" if risk_score >= self.amber_thresh else "GREEN")
        if SEVERITY_RANK[target] > SEVERITY_RANK[self.state]:
            self._streak += 1
            if self._streak >= self.required_frames:
                self.state = target
                self._streak = 0
        else:
            self._streak = 0
            if target == "GREEN" and risk_score < (self.amber_thresh * 0.8):
                self.state = "GREEN"
        return self.state


class AlertPriorityQueue:
    """Max-heap ranking alerts by severity (RED>AMBER>GREEN), fusion confidence, and earliest arrival."""

    def __init__(self):
        self._heap: List[Tuple[int, float, float, int, dict]] = []
        self._seq = 0

    def push(self, alert: dict) -> None:
        sev = SEVERITY_RANK.get(alert.get("severity", "GREEN"), 1)
        conf = float(alert.get("confidence", 0.0))
        arr = float(alert.get("arrival_min", 999.0))
        self._seq += 1
        heapq.heappush(self._heap, (-sev, -conf, arr, self._seq, alert))

    def pop(self) -> Optional[dict]:
        return heapq.heappop(self._heap)[4] if self._heap else None

    def top_k(self, k: int = 10) -> List[dict]:
        return [item[4] for item in heapq.nsmallest(k, self._heap)]


class TokenBucketRateLimiter:
    """Throttles WebSocket telemetry broadcasts to 10-15 Hz."""

    def __init__(self, rate_hz: float = 12.0, burst: float = 15.0):
        self.rate_hz = rate_hz
        self.capacity = burst
        self.tokens = burst
        self.last_ts = time.monotonic()

    def allow(self, now: Optional[float] = None) -> bool:
        t = time.monotonic() if now is None else now
        elapsed = max(0.0, t - self.last_ts)
        self.last_ts = t
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate_hz)
        if self.tokens >= 1.0:
            self.tokens -= 1.0
            return True
        return False
