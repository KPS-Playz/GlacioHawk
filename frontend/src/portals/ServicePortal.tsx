import { api, type OverviewData } from "../api";

interface Props {
  overview: OverviewData;
  onRefresh: () => void;
}

export function ServicePortal({ overview, onRefresh }: Props) {
  const triggerEscalationCheck = async () => {
    await api.serviceTick(Date.now() / 1000 + 360);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-[#003C5B]">Backup Operator Escalation Queue</h3>
            <p className="text-xs text-[#585F66]">
              Service role escalates unacknowledged WARNINGs after {overview.thresholds.warning_ack_timeout_sec}s. Cannot cancel or downgrade alerts.
            </p>
          </div>
          <button
            onClick={triggerEscalationCheck}
            className="px-3 py-2 rounded-lg bg-[#003C5B] text-white text-xs font-medium"
          >
            Simulate +6 min Timeout Check
          </button>
        </div>
        <div className="p-3 rounded-lg bg-[#EDEEF1] text-sm flex items-center justify-between">
          <span>Authority Escalation Status:</span>
          <span className="font-mono font-semibold">
            {overview.escalated_to_authorities ? "ESCALATED TO AUTHORITIES" : "STANDBY"}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm">
        <h3 className="font-semibold text-[#003C5B] mb-2">Village Node Heartbeat Monitor</h3>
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
    </div>
  );
}
