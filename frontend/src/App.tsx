import { useCallback, useEffect, useState } from "react";
import { api, type AuditEntry, type ClimateSnapshot, type FieldReport, type OverviewData, type Role } from "./api";
import { HoldEmergencyButton } from "./components/HoldEmergencyButton";
import { Sidebar, type NavTab } from "./components/Sidebar";
import { StatusBanner } from "./components/StatusBanner";
import { AlertsPage } from "./pages/AlertsPage";
import { DronePage } from "./pages/DronePage";
import { LakesPage } from "./pages/LakesPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UserPortal } from "./portals/UserPortal";

export function App() {
  const [role, setRole] = useState<Role>("Admin");
  const [tab, setTab] = useState<NavTab>("Overview");
  const [targetVillage, setTargetVillage] = useState("ALL");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [reports, setReports] = useState<FieldReport[]>([]);
  const [climate, setClimate] = useState<ClimateSnapshot | null>(null);
  const [wsLive, setWsLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [ov, au, rp, cl] = await Promise.all([
        api.getOverview(),
        api.getAudit(),
        api.getReports(),
        api.getAutomationStatus(),
      ]);
      setOverview(ov);
      setAudit(au.audit);
      setReports(rp.reports);
      setClimate(cl.last_run);
      setError(null);
    } catch {
      setError("Backend unreachable — sensor/system state UNKNOWN.");
    }
  }, []);

  useEffect(() => {
    loadAll();
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}://${window.location.host}/ws/telemetry`);
      ws.onopen = () => setWsLive(true);
      ws.onclose = () => setWsLive(false);
      ws.onmessage = () => loadAll();
    } catch {
      setWsLive(false);
    }
    return () => ws?.close();
  }, [loadAll]);

  const handleRoleChange = (r: Role) => {
    setRole(r);
    if (r === "Service" && tab === "Settings") setTab("Overview");
  };

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const targetList = targetVillage === "ALL" ? [] : [targetVillage];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F8F9FD] text-[#191C1F]">
      <Sidebar role={role} onRoleChange={handleRoleChange} tab={tab} onTabChange={setTab} wsLive={wsLive} openAlertsCount={2} />

      <div className="flex-1 flex flex-col min-w-0">
        {role !== "User" && overview && (
          <header className="bg-white border-b border-[#C1C7CF]/60 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl font-bold text-[#191C1F]">{tab}</h1>
              <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-[#EDEEF1] text-[#41474E]">
                {role === "Service" ? "BACKUP OPERATOR" : "DEMO & REAL"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Target Village"
                value={targetVillage}
                onChange={(e) => setTargetVillage(e.target.value)}
                className="rounded-lg border border-[#E7E8EC] bg-[#F8F9FD] px-3 py-2 text-xs font-medium"
              >
                <option value="ALL">All Downstream Villages ({overview.village_nodes.length})</option>
                {overview.village_nodes.map((n) => (
                  <option key={n.node_id} value={n.node_id}>{n.node_id}</option>
                ))}
              </select>
              {role === "Admin" && (
                <HoldEmergencyButton
                  disabled={busy}
                  onTrigger={() => runAction(() => api.manualEvacuate("admin-1", targetList))}
                />
              )}
            </div>
          </header>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-6xl w-full mx-auto">
          {error && <StatusBanner state="UNKNOWN" lakeId="Thame_Tarn" />}
          {overview && <StatusBanner state={overview.state} lakeId={overview.lake_id} />}

          {overview && role !== "User" && tab === "Overview" && (
            <OverviewPage overview={overview} climate={climate} busy={busy} onAction={runAction} isAdmin={role === "Admin"} />
          )}
          {overview && role !== "User" && tab === "Lakes" && <LakesPage />}
          {overview && role !== "User" && tab === "Drone" && <DronePage />}
          {overview && role !== "User" && tab === "Alerts" && (
            <AlertsPage overview={overview} audit={audit} onAction={runAction} isAdmin={role === "Admin"} />
          )}
          {overview && role === "Admin" && tab === "Settings" && <SettingsPage overview={overview} onAction={runAction} />}

          {overview && role === "User" && (
            <UserPortal overview={overview} reports={reports} climate={climate} onRefresh={loadAll} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
