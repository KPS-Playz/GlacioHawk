import { useCallback, useEffect, useState } from "react";
import { api, type AuditEntry, type ClimateSnapshot, type FieldReport, type OverviewData, type Role, type V1AlertItem } from "./api";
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
  const [alerts, setAlerts] = useState<V1AlertItem[]>([]);
  const [wsLive, setWsLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [activeLake, setActiveLake] = useState("Thame_Tarn");
  const [liveDs, setLiveDs] = useState<Awaited<ReturnType<typeof api.getLiveAnalytics>> | null>(null);

  const loadAll = useCallback(async (lakeOverride?: string) => {
    const lid = lakeOverride ?? activeLake;
    try {
      const [ov, au, rp, cl, al, ds] = await Promise.all([
        api.getOverview(lid),
        api.getAudit(),
        api.getReports(),
        api.getAutomationStatus(lid),
        api.getV1Alerts(),
        api.getLiveAnalytics(lid).catch(() => null),
      ]);
      setOverview(ov);
      setAudit(au.audit);
      setReports(rp.reports);
      setClimate(cl.last_run);
      setAlerts(al.items);
      if (ds) setLiveDs(ds);
      setError(null);
    } catch {
      setError("Backend unreachable — sensor/system state UNKNOWN.");
    }
  }, [activeLake]);

  useEffect(() => {
    loadAll();
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}://${window.location.host}/ws/telemetry`);
      ws.onopen = () => setWsLive(true);
      ws.onclose = () => setWsLive(false);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg?.event === "ds_1hz" && msg.data) {
            setLiveDs(msg.data);
            return;
          }
        } catch { /* ignore */ }
        loadAll();
      };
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
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed or rate-limited.");
    } finally {
      setBusy(false);
    }
  };

  const selectLake = (lid: string) => {
    setActiveLake(lid);
    setTargetVillage("ALL");
  };

  const dispatchToLake = async (lid: string) => {
    selectLake(lid);
    await runAction(() => api.dispatchDrone(lid, `Admin survey dispatch to ${lid}`, role));
    setTab("Drone");
  };

  const targetList = targetVillage === "ALL" ? [] : [targetVillage];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F8F9FD] text-[#191C1F]">
      <Sidebar role={role} onRoleChange={handleRoleChange} tab={tab} onTabChange={setTab} wsLive={wsLive} openAlertsCount={alerts.length} />

      <div className="flex-1 flex flex-col min-w-0">
        {role !== "User" && overview && (
          <header className="bg-white border-b border-[#C1C7CF]/60 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl font-bold text-[#191C1F]">{tab}</h1>
              <span className={`font-mono-tabular text-[11px] px-2 py-0.5 rounded ${role === "Service" ? "bg-[#EDEEF1] text-[#41474E]" : demoMode ? "bg-[#FEF3C7] text-[#663C00]" : "bg-[#E6F4EA] text-[#0D471E]"}`}>
                {role === "Service" ? "BACKUP OPERATOR" : demoMode ? "DEMO + REAL" : "REAL DATA ONLY"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Active Lake"
                value={activeLake}
                onChange={(e) => selectLake(e.target.value)}
                className="rounded-lg border border-[#003C5B]/40 bg-[#EBF4FB] px-3 py-2 text-xs font-semibold text-[#003C5B]"
              >
                {["Thame_Tarn", "Tsho_Rolpa", "Imja_Tsho", "South_Lhonak"].map((lid) => (
                  <option key={lid} value={lid}>{lid.replace("_", " ")}</option>
                ))}
              </select>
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
              {(role === "Admin" || role === "Service") && (
                <HoldEmergencyButton
                  disabled={busy}
                  onTrigger={() => runAction(() => api.manualEvacuate(role.toLowerCase(), targetList, role, activeLake))}
                />
              )}
              {overview.state === "EVACUATE" && role === "Admin" && (
                <button
                  disabled={busy}
                  onClick={() => runAction(() => api.cancelAlert("admin-1", role, activeLake))}
                  className="px-3 py-2 rounded-lg bg-[#146C2E] text-white text-xs font-semibold hover:bg-[#0D471E]"
                >
                  Cancel Active Alert
                </button>
              )}
            </div>
          </header>
        )}

        <main className="flex-1 p-4 sm:p-6 pb-20 md:pb-6 space-y-5 max-w-6xl w-full mx-auto">
          {error && <StatusBanner state="UNKNOWN" lakeId={activeLake} role={role} />}
          {overview && (
            <StatusBanner
              state={overview.state}
              lakeId={tab === "Lakes" ? activeLake : overview.lake_id}
              targetVillage={targetVillage}
              role={role}
              hasLakeGauge={overview.gauges?.lake_level_m != null}
              faultedCount={overview.village_nodes.filter((n) => n.fault).length}
            />
          )}

          {overview && role !== "User" && tab === "Overview" && (
            <OverviewPage overview={overview} climate={climate} alerts={alerts} busy={busy} onAction={runAction} isAdmin={role === "Admin"} demoMode={demoMode} liveDs={liveDs} onSelectLake={selectLake} onDispatchDrone={dispatchToLake} />
          )}
          {overview && role !== "User" && tab === "Lakes" && (
            <LakesPage activeLake={activeLake} onSelectLake={selectLake} onDispatchDrone={dispatchToLake} isAdmin={role === "Admin"} />
          )}
          {overview && role !== "User" && tab === "Drone" && (
            <DronePage
              role={role}
              lakeId={activeLake}
              lat={(overview as unknown as { lat?: number }).lat ?? 27.858}
              lon={(overview as unknown as { lon?: number }).lon ?? 86.588}
            />
          )}
          {overview && role !== "User" && tab === "Alerts" && (
            <AlertsPage overview={overview} audit={audit} onAction={runAction} isAdmin={role === "Admin"} />
          )}
          {overview && role === "Admin" && tab === "Settings" && (
            <SettingsPage overview={overview} onAction={runAction} demoMode={demoMode} onToggleDemo={setDemoMode} />
          )}

          {overview && role === "User" && (
            <UserPortal overview={overview} reports={reports} climate={climate} onRefresh={loadAll} />
          )}
        </main>

        {overview && role !== "User" && (
          <nav aria-label="Mobile Navigation" className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#C1C7CF] flex justify-around py-2 z-20">
            {(["Overview", "Lakes", "Drone", "Alerts", ...(role === "Admin" ? ["Settings" as NavTab] : [])] as NavTab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-2 py-1 rounded text-xs font-semibold ${tab === t ? "text-[#003C5B] bg-[#D0E4FF]/50" : "text-[#41474E]"}`}
              >
                {t}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

export default App;
