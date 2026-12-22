export type Role = "Admin" | "Service" | "User";
export type AlertState = "NORMAL" | "UNKNOWN" | "WATCH" | "WARNING" | "EVACUATE";

export interface VillageNode {
  node_id: string;
  last_heartbeat_ts: number;
  siren_active: boolean;
  acknowledged: boolean;
  fault: boolean;
}

export interface ArrivalEstimate {
  village: string;
  distance_km: number;
  earliest_min: number;
  typical_min: number;
}

export interface OverviewData {
  lake_id: string;
  state: AlertState;
  siren_triggered: boolean;
  escalated_to_authorities: boolean;
  warning_acknowledged_by: string | null;
  thresholds: {
    lake_level_evacuate_m: number;
    river_level_evacuate_m: number;
    warning_ack_timeout_sec: number;
  };
  basin_order: string[];
  village_nodes: VillageNode[];
  arrival_estimates: { label: string; villages: ArrivalEstimate[] };
}

export interface AuditEntry {
  id: number;
  ts: string;
  lake_id: string;
  actor: string;
  role: string;
  action: string;
  state: string;
  details: string;
}

export interface ClimateSnapshot {
  ts: string;
  data_label: string;
  lake_id: string;
  observed_at: string | null;
  current_temp_c: number | null;
  current_precip_mm: number | null;
  current_wind_kmh: number | null;
  rain_7d_mm: number | null;
  tmax_c: number | null;
  satellite: { status: string; reason?: string };
}
export interface FieldReport {
  id: number;
  ts: string;
  user_id: string;
  village: string;
  observation: string;
}

async function req<T>(path: string, role: Role = "Admin", init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Role": role, ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export const api = {
  getOverview: () => req<OverviewData>("/api/overview"),
  getAudit: () => req<{ audit: AuditEntry[] }>("/api/audit"),
  getReports: () => req<{ reports: FieldReport[] }>("/api/reports"),
  getAutomationStatus: () => req<{ last_run: ClimateSnapshot | null }>("/api/automation/status"),
  runAutomation: () => req<ClimateSnapshot>("/api/automation/run", "Admin", { method: "POST" }),
  updateThresholds: (actor: string, body: { lake_level_evacuate_m: number; river_level_evacuate_m: number; warning_ack_timeout_sec: number }) =>
    req("/api/alerts/thresholds", "Admin", { method: "POST", body: JSON.stringify({ actor, ...body }) }),
  confirmWatch: (actor: string, reason: string) =>
    req("/api/alerts/watch", "Admin", { method: "POST", body: JSON.stringify({ actor, reason }) }),
  confirmWarning: (actor: string, source: string) =>
    req("/api/alerts/warning", "Admin", { method: "POST", body: JSON.stringify({ actor, source }) }),
  ackWarning: (actor: string, role: Role) =>
    req("/api/alerts/ack", role, { method: "POST", body: JSON.stringify({ actor }) }),
  manualEvacuate: (actor: string, villages: string[]) =>
    req("/api/alerts/evacuate", "Admin", {
      method: "POST",
      body: JSON.stringify({ actor, villages, hold_confirmed: true }),
    }),
  serviceTick: (simulatedNowTs?: number) =>
    req(simulatedNowTs ? `/api/service/tick?simulated_now_ts=${simulatedNowTs}` : "/api/service/tick", "Service", {
      method: "POST",
    }),
  submitReport: (user_id: string, village: string, observation: string) =>
    req("/api/reports", "User", { method: "POST", body: JSON.stringify({ user_id, village, observation }) }),
  evalLakeGap: (area_km2: number | null, valid_coverage_pct: number, source: "S1" | "S2") =>
    req<{ status: string; reason?: string }>("/api/lakes/evaluate", "Admin", {
      method: "POST",
      body: JSON.stringify({
        lake_id: "Thame_Tarn",
        timestamp: new Date().toISOString().slice(0, 10),
        month: 8,
        source,
        area_km2,
        valid_coverage_pct,
      }),
    }),
};
