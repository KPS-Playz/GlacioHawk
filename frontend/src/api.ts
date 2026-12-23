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
  gauges?: { lake_level_m: number | null; river_level_m: number | null; status: string; updated_at: number | null };
  village_nodes: VillageNode[];
  arrival_estimates: { label: string; villages: ArrivalEstimate[] };
}

export interface LakeRegistryItem {
  lake_id: string;
  glo_id?: string;
  basin: string;
  connectivity?: string;
  lat: number;
  lon: number;
  elev_m: number;
  area_km2?: number | null;
  expansion_rate_pct_yr?: number | null;
  area_status: string;
  data_label?: string;
  level_status: string;
}

export interface V1AlertItem {
  lake_id: string;
  severity: string;
  confidence: number;
  arrival_min: number;
  arrival_label?: string;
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
  glofas_discharge_m3s?: number | null;
  forecast_48h?: { times: string[]; temp_c: number[]; precip_mm: number[] } | null;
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
  getV1Lakes: () => req<{ label: string; items: LakeRegistryItem[] }>("/api/v1/lakes"),
  getV1Alerts: () => req<{ items: V1AlertItem[]; fsm_state: string }>("/api/v1/alerts"),
  fetchLakeStac: (lakeId: string, lat: number, lon: number) =>
    req<{ lake_id: string; data_label: string; acquisitions: Record<string, { id?: string; datetime?: string; cloud_cover?: number; status: string }> }>(
      `/api/v1/lakes/${lakeId}/stac?lat=${lat}&lon=${lon}`,
      "Admin",
      { method: "POST" }
    ),
  sendDroneCommand: (command: "ARM" | "RTL" | "HOLD" | "START_SURVEY", role: Role) =>
    req<{ command: string; ack: boolean; mode: string; latency_ms: number }>("/api/v1/drone/command", role, {
      method: "POST",
      body: JSON.stringify({ command }),
    }),
  stepSitl: () =>
    req<{ ring_len: number; frame: { label: string; seq: number; mode: string; lat: number; lon: number; agl_m: number; battery_v: number; rssi_dbm: number } }>(
      "/api/v1/sitl/step",
      "Admin",
      { method: "POST" }
    ),
  updateThresholds: (actor: string, body: { lake_level_evacuate_m: number; river_level_evacuate_m: number; warning_ack_timeout_sec: number }) =>
    req("/api/alerts/thresholds", "Admin", { method: "POST", body: JSON.stringify({ actor, ...body }) }),
  confirmWatch: (actor: string, reason: string) =>
    req("/api/alerts/watch", "Admin", { method: "POST", body: JSON.stringify({ actor, reason }) }),
  confirmWarning: (actor: string, source: string) =>
    req("/api/alerts/warning", "Admin", { method: "POST", body: JSON.stringify({ actor, source }) }),
  ackWarning: (actor: string, role: Role) =>
    req("/api/alerts/ack", role, { method: "POST", body: JSON.stringify({ actor }) }),
  manualEvacuate: (actor: string, villages: string[], role: Role = "Admin") =>
    req("/api/alerts/evacuate", role, {
      method: "POST",
      body: JSON.stringify({ actor, villages, hold_confirmed: true }),
    }),
  cancelAlert: (actor: string, role: Role = "Admin") =>
    req<{ state: AlertState; siren_active: boolean }>("/api/alerts/cancel", role, {
      method: "POST",
      body: JSON.stringify({ actor }),
    }),
  getDemGrid: () =>
    req<{ label: string; size: number; grid: number[][]; min_m?: number; max_m?: number }>("/api/v1/terrain/dem-grid"),
  getLiveAnalytics: () =>
    req<{
      ts: number;
      tick: number;
      rate_hz: number;
      pdd_melt_index_48h: number | null;
      rain_7d_ratio: number | null;
      glofas_ewma_m3s: number | null;
      glofas_zscore: number | null;
      anomaly_flag: boolean;
      sensor_status: string;
      data_label: string;
    }>("/api/v1/analytics/live"),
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
