import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from "lucide-react";
import type { AlertState, Role } from "../api";
import { getRoleGuidance } from "../utils/roleGuidance";

const STYLES: Record<AlertState, { bg: string; border: string; text: string; label: string; desc: string }> = {
  NORMAL: {
    bg: "bg-[#E6F4EA]",
    border: "border-[#146C2E]",
    text: "text-[#0D471E]",
    label: "NORMAL",
    desc: "Sensors online and readings are safely below thresholds.",
  },
  UNKNOWN: {
    bg: "bg-[#E7E8EC]",
    border: "border-[#585F66]",
    text: "text-[#2B3137]",
    label: "UNKNOWN",
    desc: "Stale, delayed, or missing sensor/satellite data — never treated as safe.",
  },
  WATCH: {
    bg: "bg-[#FEF3C7]",
    border: "border-[#9A5B00]",
    text: "text-[#663C00]",
    label: "WATCH",
    desc: "Satellite or weather anomaly detected. Plan drone verification survey.",
  },
  WARNING: {
    bg: "bg-[#FEF3C7]",
    border: "border-[#9A5B00]",
    text: "text-[#663C00]",
    label: "WARNING",
    desc: "Confirmed by drone, sensor, or official source. Tell downstream villages to get ready.",
  },
  EVACUATE: {
    bg: "bg-[#FEE2E2]",
    border: "border-[#B31B1B]",
    text: "text-[#7F1D1D]",
    label: "EVACUATE — DANGER",
    desc: "Critical breach threshold crossed. Local sirens & SMS/Voice alerts active.",
  },
};

export function StatusBanner({
  state,
  lakeId,
  targetVillage,
  role = "Admin",
  hasLakeGauge = false,
  faultedCount = 0,
}: {
  state: AlertState;
  lakeId: string;
  targetVillage?: string;
  role?: Role;
  hasLakeGauge?: boolean;
  faultedCount?: number;
}) {
  const s = STYLES[state];
  const Icon =
    state === "NORMAL" ? CheckCircle2 : state === "UNKNOWN" ? HelpCircle : state === "EVACUATE" ? ShieldAlert : AlertTriangle;
  const placeLabel = targetVillage && targetVillage !== "ALL" ? `${lakeId} → ${targetVillage.replace("_", " ")}` : lakeId;
  const g = getRoleGuidance(state, role, hasLakeGauge, faultedCount);

  return (
    <div className={`rounded-xl border-l-4 ${s.bg} ${s.border} ${s.text} p-4 space-y-2 shadow-sm`}>
      <div className="flex items-center gap-3">
        <Icon className="w-7 h-7 shrink-0" />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold tracking-wide text-lg">{s.label}</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/70 border border-black/10">{placeLabel}</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white/70 border border-black/10">PROTOTYPE</span>
          </div>
          <p className="text-sm mt-0.5">{s.desc}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-black/10 text-xs">
        <div><strong>What is happening:</strong> {g.happeningNow}</div>
        <div><strong>What to do ({role}):</strong> {g.doNext}</div>
      </div>
    </div>
  );
}
