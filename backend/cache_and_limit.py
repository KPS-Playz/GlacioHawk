"""Lightweight in-memory TTL cache and token-bucket route rate limiter."""

import time
from typing import Any, Dict, Optional, Tuple


class TTLCache:
    """Thread-safe-enough single-process TTL cache for external API responses."""

    def __init__(self, max_entries: int = 128) -> None:
        self._store: Dict[str, Tuple[float, Any]] = {}
        self._max = max_entries

    def get(self, key: str) -> Optional[Any]:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any, ttl_sec: float) -> Any:
        if len(self._store) >= self._max:
            oldest = min(self._store.items(), key=lambda kv: kv[1][0])[0]
            self._store.pop(oldest, None)
        self._store[key] = (time.monotonic() + ttl_sec, value)
        return value


class RouteRateLimiter:
    """Per-key token-bucket rate limiter to prevent rapid-click / API abuse."""

    def __init__(self, capacity: float, refill_per_sec: float) -> None:
        self._cap = capacity
        self._rate = refill_per_sec
        self._buckets: Dict[str, Tuple[float, float]] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        tokens, last = self._buckets.get(key, (self._cap, now))
        tokens = min(self._cap, tokens + (now - last) * self._rate)
        if tokens < 1.0:
            self._buckets[key] = (tokens, now)
            return False
        self._buckets[key] = (tokens - 1.0, now)
        return True
