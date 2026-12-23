import type { AlertState, Role } from "../api";

export interface RoleGuidance {
  happeningNow: string;
  doNext: string;
}

export const HISTORICAL_GLOF_PATTERNS = [
  { event: "Dig Tsho (Nepal, 1985)", trigger: "Ice-rock avalanche → moraine overtop", rule: "Requires upstream level + vibration sensors" },
  { event: "Tam Pokhari (Nepal, 1998)", trigger: "Rock-ice avalanche → breach", rule: "Steep valley surge needs auto village siren" },
  { event: "Kedarnath / Chorabari (India, 2013)", trigger: "Cloudburst rain + moraine breach", rule: "7d rain/forecast triggers WATCH + village alert" },
  { event: "Bhotekoshi (Nepal/Tibet, 2016)", trigger: "Small tarn release + debris bulking", rule: "Monitor small tarns; show arrival range" },
  { event: "Chamoli (India, 2021)", trigger: "Rock-ice collapse (non-lake flood)", rule: "Lake maps miss collapses; rely on river gauges" },
  { event: "South Lhonak (India, 2023)", trigger: "Night lateral moraine collapse + rain", rule: "24/7 autonomous sensor → LoRa siren (no human wait)" },
  { event: "Thame Valley (Nepal, 2024)", trigger: "Upper tarn cascade into lower lake", rule: "Model multi-lake river DAGs, not single lakes" },
];

export function getRoleGuidance(
  state: AlertState,
  role: Role,
  hasLakeGauge: boolean,
  faultedCount: number
): RoleGuidance {
  if (role === "User") {
    if (state === "EVACUATE") {
      return {
        happeningNow: "Confirmed flood danger upstream. Village sirens are active.",
        doNext: "Leave riverbanks immediately and walk to your village's High-Ground Safe Place below.",
      };
    }
    if (state === "WARNING") {
      return {
        happeningNow: "Officials confirmed unusual lake or weather risk.",
        doNext: "Pack essentials, keep family together, and stay ready to move if the siren sounds.",
      };
    }
    if (state === "WATCH") {
      return {
        happeningNow: "Weather or satellite screening noticed a change; drone check planned.",
        doNext: "Continue normal routine, stay alert to local announcements, and avoid riverbeds.",
      };
    }
    if (state === "UNKNOWN" || !hasLakeGauge) {
      return {
        happeningNow: "No confirmed flood alert, but upstream lake sensor data is incomplete (UNKNOWN).",
        doNext: "Do not camp in riverbeds. Report any muddy water or loud rumble below.",
      };
    }
    return {
      happeningNow: "Confirmed sensors are online and below danger thresholds.",
      doNext: "Normal activity. Report any unusual river color or crack sightings below.",
    };
  }

  if (role === "Service") {
    if (state === "EVACUATE") {
      return {
        happeningNow: "EVACUATE active — village sirens latched.",
        doNext: "Verify village LoRa ACKs on Alerts tab; only Admin can cancel after water recedes.",
      };
    }
    if (state === "WARNING") {
      return {
        happeningNow: "WARNING active — waiting on Admin acknowledgement.",
        doNext: "If Admin misses timeout, escalation triggers automatically. Use Hold 2s Emergency if river surges.",
      };
    }
    return {
      happeningNow: `${state} • ${faultedCount} village node(s) reporting UNKNOWN/FAULT.`,
      doNext: "Monitor escalation timer and node heartbeats. Trigger Hold 2s Emergency only on confirmed surge.",
    };
  }

  // Admin
  if (state === "EVACUATE") {
    return {
      happeningNow: "EVACUATE active — sirens latched across target villages.",
      doNext: "Monitor river/lake levels and village ACKs. Click Cancel Active Alert only when safe.",
    };
  }
  if (state === "WARNING") {
    return {
      happeningNow: "Two-source WARNING active — villages told to prepare.",
      doNext: "Acknowledge WARNING to pause backup escalation and review live UAV/river readings.",
    };
  }
  if (state === "WATCH") {
    return {
      happeningNow: "Tier 1 screening anomaly (weather or satellite).",
      doNext: "Launch UAV survey on Drone tab to inspect moraine freeboard, cracks, and seepage.",
    };
  }
  return {
    happeningNow: hasLakeGauge
      ? "Sensors online below thresholds."
      : `Real-time climate active; physical lake gauge is UNKNOWN (${faultedCount} node fault(s)).`,
    doNext: hasLakeGauge
      ? "Continue 1 Hz monitoring and periodic S1/S2 STAC checks."
      : "Never treat missing lake gauge as safe — inspect Lakes/Drone tabs or connect hardware sensors.",
  };
}
