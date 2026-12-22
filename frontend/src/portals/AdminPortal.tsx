import { useState } from "react";
import { api, type AuditEntry, type ClimateSnapshot, type OverviewData } from "../api";
import { HoldEmergencyButton } from "../components/HoldEmergencyButton";
import { Terrain3DView } from "../components/Terrain3DView";

interface Props {
  overview: OverviewData;
  audit: AuditEntry[];
  climate: ClimateSnapshot | null;
  onRefresh: () => void;
}

export function AdminPortal({ overview, audit, climate, onRefresh }: Props) {
  const [gapResult, setGapResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const checkCloudGap = async () => {
    const res = await api.evalLakeGap(null, 20.0, "S2");
    setGapResult(`${res.status}: ${res.reason}`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-3">
          <h3 className="font-semibold text-[#003C5B]">Admin Alert Controls</h3>
          <p className="text-xs text-[#585F66]">Every confirmation and threshold change is audit-logged.</p>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => runAction(() => api.confirmWatch("admin-1", "S1+S2 area anomaly"))}
              className="px-3 py-2 rounded-lg bg-[#003C5B] text-white text-sm font-medium hover:bg-[#12547A]"
            >
              Confirm WATCH
            </button>
            <button
              disabled={busy}
              onClick={() => runAction(() => api.confirmWarning("admin-1", "drone-survey"))}
              className="px-3 py-2 rounded-lg bg-[#9A5B00] text-white text-sm font-medium hover:opacity-90"
            >
              Confirm WARNING
            </button>
          </div>
          <div className="pt-2 border-t border-[#E7E8EC]">
            <HoldEmergencyButton
              disabled={busy}
              onTrigger={() => runAction(() => api.manualEvacuate("admin-1", ["Thame_Village", "Namche_Confluence"]))}
            />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#003C5B]">Downstream Arrival Estimate</h3>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#FEF3C7] text-[#663C00]">
              {overview.arrival_estimates.label}
            </span>
          </div>
          <div className="divide-y divide-[#EDEEF1] text-xs">
            {overview.arrival_estimates.villages.map((v) => (
              <div key={v.village} className="py-1.5 flex justify-between">
                <span className="font-medium">{v.village} ({v.distance_km} km)</span>
                <span className="font-mono text-[#003C5B]">
                  {v.earliest_min}–{v.typical_min} min
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#003C5B]">Nepal Lake Climate & Gaps</h3>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#E7E8EC] text-[#2B3137]">
              {climate ? climate.data_label : "UNKNOWN"}
            </span>
          </div>
          {climate && climate.current_temp_c !== null ? (
            <div className="text-xs space-y-1 font-mono bg-[#F8F9FD] p-2 rounded border border-[#E7E8EC]">
              <div>Temp: {climate.current_temp_c}°C • Precip: {climate.current_precip_mm} mm • Wind: {climate.current_wind_kmh} km/h</div>
              <div>7d Rain: {climate.rain_7d_mm} mm • Sat: {climate.satellite.status}</div>
              <div className="text-[#585F66]">Updated: {climate.observed_at || climate.ts}</div>
            </div>
          ) : (
            <p className="text-xs text-[#585F66]">No live climate snapshot yet (status UNKNOWN — never safe).</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => runAction(() => api.runAutomation())}
              className="px-3 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-medium"
            >
              Fetch Nepal Climate Now
            </button>
            <button
              onClick={checkCloudGap}
              className="px-3 py-1.5 rounded-lg bg-[#EDEEF1] text-[#191C1F] text-xs font-medium border border-[#585F66]/30"
            >
              Test Cloud Gap
            </button>
          </div>
          {gapResult && <div className="text-xs font-mono p-2 rounded bg-[#E7E8EC] text-[#2B3137]">{gapResult}</div>}
          <div className="text-xs text-[#585F66]">
            Thresholds: Lake {overview.thresholds.lake_level_evacuate_m}m • River {overview.thresholds.river_level_evacuate_m}m
          </div>
        </div>
      </div>

      <Terrain3DView />

      <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm">
        <h3 className="font-semibold text-[#003C5B] mb-2">Audit Log (Append-Only)</h3>
        <div className="max-h-44 overflow-y-auto divide-y divide-[#EDEEF1] text-xs font-mono">
          {audit.length === 0 && <div className="py-2 text-[#585F66]">No audit events yet.</div>}
          {audit.map((a) => (
            <div key={a.id} className="py-1.5 flex justify-between gap-2">
              <span>[{a.role}:{a.actor}] {a.action} → {a.state}</span>
              <span className="text-[#585F66] truncate">{a.details}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
