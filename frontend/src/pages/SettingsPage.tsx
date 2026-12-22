import { useState } from "react";
import { api, type OverviewData } from "../api";

interface Props {
  overview: OverviewData;
  onAction: (fn: () => Promise<unknown>) => void;
}

export function SettingsPage({ overview, onAction }: Props) {
  const [lakeM, setLakeM] = useState(String(overview.thresholds.lake_level_evacuate_m));
  const [riverM, setRiverM] = useState(String(overview.thresholds.river_level_evacuate_m));
  const [timeoutSec, setTimeoutSec] = useState(String(overview.thresholds.warning_ack_timeout_sec));
  const [erpDbm, setErpDbm] = useState(27);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    onAction(() =>
      api.updateThresholds("admin-1", {
        lake_level_evacuate_m: parseFloat(lakeM),
        river_level_evacuate_m: parseFloat(riverM),
        warning_ack_timeout_sec: parseFloat(timeoutSec),
      })
    );
  };

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-[#E7E8EC] p-5 shadow-sm max-w-lg space-y-4">
      <div>
        <h3 className="font-semibold text-[#003C5B]">Sensor Thresholds & Escalation Timer (Admin Only)</h3>
        <p className="text-xs text-[#585F66]">Every threshold change is permanently recorded in the audit log.</p>
      </div>
      <div className="space-y-3 text-xs">
        <label className="block space-y-1">
          <span>Lake Level EVACUATE Threshold (m)</span>
          <input type="number" step="0.1" value={lakeM} onChange={(e) => setLakeM(e.target.value)} className="w-full p-2 rounded border bg-[#F8F9FD]" />
        </label>
        <label className="block space-y-1">
          <span>River Gauge EVACUATE Threshold (m)</span>
          <input type="number" step="0.1" value={riverM} onChange={(e) => setRiverM(e.target.value)} className="w-full p-2 rounded border bg-[#F8F9FD]" />
        </label>
        <label className="block space-y-1">
          <span>Service Escalation Timeout (seconds)</span>
          <input type="number" step="10" value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} className="w-full p-2 rounded border bg-[#F8F9FD]" />
        </label>
        <label className="block space-y-1 pt-2 border-t border-[#E7E8EC]">
          <span>RFDesign RFD868x IN865 (865–867 MHz) ERP Power Cap: <strong>{erpDbm} dBm</strong></span>
          <input type="range" min="10" max="30" value={erpDbm} onChange={(e) => setErpDbm(Number(e.target.value))} className="w-full accent-[#003C5B]" />
        </label>
        <div className="text-[11px] font-mono bg-[#F3F3F7] p-2.5 rounded border border-[#C1C7CF]">
          Village Nodes: ESP32-S3 + Ebyte E32-868T30D (3-node LoRa) + 12V 7Ah LiFePO4 + 20W Solar + HORN123 120 dB Siren
        </div>
      </div>
      <button type="submit" className="px-4 py-2 rounded-lg bg-[#003C5B] text-white text-xs font-semibold">
        Save Thresholds
      </button>
    </form>
  );
}
