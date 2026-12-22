"""DSA Primitives: Min-Heap Escalation Scheduler & River Basin DAG Topological Sort."""

import heapq
from collections import deque
from typing import Dict, List, Tuple


class EscalationMinHeap:
    """
    O(log N) Min-Heap priority queue tracking:
    - WARNING acknowledgement deadlines -> Service escalation
    - Village node heartbeat deadlines -> UNKNOWN fault marking
    """

    def __init__(self):
        self._heap: List[Tuple[float, str, str]] = []

    def schedule(self, deadline_ts: float, kind: str, target_id: str) -> None:
        heapq.heappush(self._heap, (deadline_ts, kind, target_id))

    def pop_due(self, now_ts: float) -> List[Tuple[str, str]]:
        due = []
        while self._heap and self._heap[0][0] <= now_ts:
            _, kind, target_id = heapq.heappop(self._heap)
            due.append((kind, target_id))
        return due

    def __len__(self) -> int:
        return len(self._heap)


class RiverBasinDAG:
    """O(V + E) Kahn's topological sort for upstream-to-downstream flood routing."""

    def __init__(self, edges: List[Tuple[str, str]]):
        self.adj: Dict[str, List[str]] = {}
        self.in_deg: Dict[str, int] = {}
        for u, v in edges:
            self.adj.setdefault(u, []).append(v)
            self.adj.setdefault(v, [])
            self.in_deg.setdefault(u, 0)
            self.in_deg[v] = self.in_deg.get(v, 0) + 1

    def topological_order(self) -> List[str]:
        deg = dict(self.in_deg)
        q = deque([n for n, d in deg.items() if d == 0])
        order = []
        while q:
            u = q.popleft()
            order.append(u)
            for v in self.adj.get(u, []):
                deg[v] -= 1
                if deg[v] == 0:
                    q.append(v)
        if len(order) != len(deg):
            raise ValueError("Cycle detected in river basin graph; must be a DAG.")
        return order
