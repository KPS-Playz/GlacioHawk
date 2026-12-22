"""Unit tests for Step 2 (Change Detection) and Step 5 (Alert State Machine)."""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from src.pipeline.change_detection import LakeChangeDetector, LakeObservation
from src.pipeline.alert_state_machine import GlacioHawkAlertMachine, VillageNodeState


class TestGlacioHawkLogic(unittest.TestCase):
    def test_change_detection_unknown_on_gap_and_two_source_confirm(self):
        det = LakeChangeDetector(min_coverage_pct=70.0, z_threshold=2.0, rel_growth_threshold=0.15)
        history = [
            LakeObservation("L1", "2023-07-01", 7, "S2", 1.00, 95.0),
            LakeObservation("L1", "2024-07-01", 7, "S2", 1.02, 92.0),
            LakeObservation("L1", "2025-07-01", 7, "S1", 0.99, 90.0),
        ]
        det.fit_baseline("L1", history)

        # Cloud/radar gap -> UNKNOWN, never safe
        gap = det.evaluate(LakeObservation("L1", "2026-07-01", 7, "S2", None, 20.0))
        self.assertEqual(gap["status"], "UNKNOWN")
        self.assertFalse(gap["raise_alert"])

        # First anomaly -> PENDING_CONFIRMATION
        obs1 = det.evaluate(LakeObservation("L1", "2026-07-05", 7, "S1", 1.25, 88.0))
        self.assertEqual(obs1["status"], "PENDING_CONFIRMATION")
        self.assertFalse(obs1["raise_alert"])

        # Second source confirms -> ANOMALY_CONFIRMED
        obs2 = det.evaluate(LakeObservation("L1", "2026-07-07", 7, "S2", 1.26, 90.0))
        self.assertEqual(obs2["status"], "ANOMALY_CONFIRMED")
        self.assertTrue(obs2["raise_alert"])

    def test_alert_machine_roles_auto_siren_and_link_loss(self):
        m = GlacioHawkAlertMachine("Thame_Tarn")
        m.village_nodes["V1"] = VillageNodeState("V1", last_heartbeat_ts=100.0)

        # Non-Admin cannot set thresholds or confirm WATCH
        with self.assertRaises(PermissionError):
            m.update_thresholds("u1", "User", lake_level_evacuate_m=1.5)

        m.confirm_watch("admin1", "Admin", "S1+S2 area anomaly")
        self.assertEqual(m.state, "WATCH")

        m.confirm_warning("admin1", "Admin", "drone-survey", now_ts=100.0)
        self.assertEqual(m.state, "WARNING")

        # Unacknowledged WARNING escalates via Service after 300s
        self.assertFalse(m.check_service_escalation(now_ts=200.0))
        self.assertTrue(m.check_service_escalation(now_ts=450.0))

        # Heartbeat loss -> faulted (not safe)
        faulted = m.check_village_heartbeats(now_ts=450.0)
        self.assertEqual(faulted, ["V1"])
        self.assertTrue(m.village_nodes["V1"].fault)

        # Single extreme reading fires EVACUATE siren automatically without human approval
        m.village_nodes["V2"] = VillageNodeState("V2", last_heartbeat_ts=440.0)
        res = m.ingest_ground_sensors(lake_level_rise_m=4.2, river_level_rise_m=None)
        self.assertEqual(res["state"], "EVACUATE")
        self.assertTrue(res["siren_active"])
        self.assertTrue(m.village_nodes["V2"].siren_active)


if __name__ == "__main__":
    unittest.main()
