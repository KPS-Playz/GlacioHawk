import { api, type AuditEntry, type OverviewData } from "../api";

interface Props {
  overview: OverviewData;
  audit: AuditEntry[];
  onAction: (fn: () => Promise<unknown>) => void;
  isAdmin: boolean;
}

export function AlertsPage({ overview, audit, onAction, isAdmin }: Props) {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-[#003C5B]">Village Node Heartbeats & Sirens</h3>
            <p className="text-xs text-[#585F66]">
              Escalation status: <strong>{overview.escalated_to_authorities ? "ESCALATED TO AUTHORITIES" : "STANDBY"}</strong>
            </p>
          </div>
          <div className="flex gap-2">
            {isAdmin && overview.state === "WARNING" && (
              <button
                onClick={() => onAction(() => api.ackWarning("admin-1", "Admin"))}
                className="px-3 py-1.5 rounded-lg bg-[#146C2E] text-white text-xs font-medium"
              >
                Acknowledge WARNING
              </button>
            )}
            <button
              onClick={() => onAction(() => api.serviceTick(Date.now() / 1000 + 360))}
              className="px-3 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-medium"
            >
              Simulate +6 min Timeout
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {overview.village_nodes.map((n) => (
            <div
              key={n.node_id}
              className={`p-3 rounded-lg border text-xs ${
                n.siren_active
                  ? "bg-[#FEE2E2] border-[#B31B1B] text-[#7F1D1D]"
                  : n.fault
                  ? "bg-[#E7E8EC] border-[#585F66] text-[#2B3137]"
                  : "bg-[#E6F4EA] border-[#146C2E] text-[#0D471E]"
              }`}
            >
              <div className="font-semibold text-sm">{n.node_id}</div>
              <div className="font-mono mt-1">
                Link: {n.fault ? "UNKNOWN (FAULT)" : "ONLINE"} • Siren: {n.siren_active ? "ACTIVE" : "OFF"}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm">
        <h3 className="font-semibold text-[#003C5B] mb-2">Append-Only Audit Log</h3>
        <div className="max-h-56 overflow-y-auto divide-y divide-[#EDEEF1] text-xs font-mono">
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
