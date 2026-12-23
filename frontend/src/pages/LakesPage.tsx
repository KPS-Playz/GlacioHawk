import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Cloud, HelpCircle, Radar } from "lucide-react";
import { api, type LakeRegistryItem } from "../api";
import { HISTORICAL_GLOF_PATTERNS } from "../utils/roleGuidance";

interface StacView {
  lake_id: string;
  s2?: { id?: string; datetime?: string; cloud_cover?: number; status: string };
  s1?: { id?: string; datetime?: string; status: string };
}

interface Props {
  activeLake?: string;
  onSelectLake?: (lakeId: string) => void;
  onDispatchDrone?: (lakeId: string) => void;
  isAdmin?: boolean;
}

export function LakesPage({ activeLake, onSelectLake, onDispatchDrone, isAdmin }: Props) {
  const [lakes, setLakes] = useState<LakeRegistryItem[]>([]);
  const [stac, setStac] = useState<StacView | null>(null);
  const [stacCache, setStacCache] = useState<Record<string, StacView>>({});
  const [loadingLake, setLoadingLake] = useState<string | null>(null);
  const [coverage, setCoverage] = useState(85);
  const [area, setArea] = useState("0.55");
  const [source, setSource] = useState<"S1" | "S2">("S2");
  const [evalRes, setEvalRes] = useState<{ status: string; reason?: string } | null>(null);

  useEffect(() => {
    api.getV1Lakes().then((r) => setLakes(r.items)).catch(() => setLakes([]));
  }, []);

  const checkStac = async (lake: LakeRegistryItem) => {
    if (stacCache[lake.lake_id]) {
      setStac(stacCache[lake.lake_id]);
      return;
    }
    setLoadingLake(lake.lake_id);
    try {
      const res = await api.fetchLakeStac(lake.lake_id, lake.lat, lake.lon);
      const view: StacView = {
        lake_id: lake.lake_id,
        s2: res.acquisitions["sentinel-2-l2a"],
        s1: res.acquisitions["sentinel-1-grd"],
      };
      setStacCache((prev) => ({ ...prev, [lake.lake_id]: view }));
      setStac(view);
    } finally {
      setLoadingLake(null);
    }
  };

  const runEval = async (isGap: boolean) => {
    const res = await api.evalLakeGap(isGap ? null : parseFloat(area), isGap ? 20 : coverage, source);
    setEvalRes(res);
  };

  const cc = stac?.s2?.cloud_cover ?? null;
  const ccColor = cc === null ? "bg-[#585F66]" : cc < 30 ? "bg-[#146C2E]" : cc <= 70 ? "bg-[#9A5B00]" : "bg-[#B31B1B]";

  return (
    <div className="space-y-4">
      {/* Graphical Color-Coded Monitored Lakes Grid (2x2 so all 4 lakes fit cleanly) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {lakes.map((l) => {
          const isWarn = l.area_status === "WARNING";
          const isNorm = l.area_status === "NORMAL";
          const isSel = activeLake === l.lake_id;
          const border = isWarn ? "border-l-4 border-l-[#9A5B00]" : isNorm ? "border-l-4 border-l-[#146C2E]" : "border-l-4 border-l-[#585F66]";
          const badge = isWarn ? "bg-[#FEF3C7] text-[#663C00]" : isNorm ? "bg-[#E6F4EA] text-[#0D471E]" : "bg-[#E7E8EC] text-[#2B3137]";
          return (
            <div
              key={l.lake_id}
              onClick={() => onSelectLake?.(l.lake_id)}
              className={`cursor-pointer bg-white rounded-xl border ${isSel ? "border-[#003C5B] ring-1 ring-[#003C5B]" : "border-[#C1C7CF]/70"} ${border} p-4 space-y-2.5`}
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-display font-bold text-[#003C5B]">{l.lake_id}</div>
                  <div className="text-[11px] text-[#41474E]">{l.basin} • {l.elev_m} m</div>
                </div>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${badge}`}>
                  {isNorm ? <CheckCircle2 className="w-3 h-3" /> : isWarn ? <AlertTriangle className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />}
                  {l.area_status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs bg-[#F3F3F7] p-2 rounded-lg">
                <div>
                  <div className="text-[10px] text-[#585F66]">Area (GLO S1)</div>
                  <strong className="font-mono-tabular">{l.area_km2 != null ? `${l.area_km2} km²` : "UNKNOWN"}</strong>
                </div>
                <div>
                  <div className="text-[10px] text-[#585F66]">Trend (%/yr)</div>
                  <strong className="font-mono-tabular">{l.expansion_rate_pct_yr != null ? `${l.expansion_rate_pct_yr > 0 ? "+" : ""}${l.expansion_rate_pct_yr}%` : "UNKNOWN"}</strong>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  disabled={loadingLake === l.lake_id}
                  onClick={(e) => { e.stopPropagation(); checkStac(l); }}
                  className="flex-1 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold hover:bg-[#12547A] disabled:opacity-60"
                >
                  {loadingLake === l.lake_id ? "Loading S1/S2..." : stacCache[l.lake_id] ? "Show Cached S1 / S2" : "Inspect Latest S1 / S2"}
                </button>
                {isAdmin && onDispatchDrone && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onDispatchDrone(l.lake_id); }}
                    className="px-3 py-1.5 rounded-lg bg-[#9A5B00] text-white text-xs font-semibold hover:bg-[#663C00]"
                  >
                    Send Drone
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Graphical STAC Pass Visual Cards (Replaces Raw Text Dump) */}
      {stac && (
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-[#191C1F]">Latest Satellite Pass — {stac.lake_id}</h3>
            <span className="font-mono-tabular text-[10px] px-2 py-0.5 rounded bg-[#E6F4EA] text-[#0D471E]">REAL_STAC</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F3F3F7] border border-[#E1E2E6] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5"><Cloud className="w-4 h-4 text-[#003C5B]" /> Sentinel-2 Optical</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${cc !== null && cc < 30 ? "bg-[#E6F4EA] text-[#0D471E]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
                  {stac.s2?.status || "UNKNOWN"}
                </span>
              </div>
              <div className="text-xs text-[#41474E]">Pass: <span className="font-mono-tabular">{stac.s2?.datetime?.slice(0, 16) || "None"}</span></div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span>Cloud Cover</span>
                  <strong className="font-mono-tabular">{cc !== null ? `${cc.toFixed(1)}%` : "UNKNOWN"}</strong>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#E1E2E6] overflow-hidden">
                  <div className={`h-full ${ccColor}`} style={{ width: `${Math.min(100, cc ?? 0)}%` }} />
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F3F3F7] border border-[#E1E2E6] space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5"><Radar className="w-4 h-4 text-[#003C5B]" /> Sentinel-1 SAR (Cloud-Piercing)</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#CEE2F6] text-[#1F3241]">
                  {stac.s1?.status || "UNKNOWN"}
                </span>
              </div>
              <div className="text-xs text-[#41474E]">Pass: <span className="font-mono-tabular">{stac.s1?.datetime?.slice(0, 16) || "None"}</span></div>
              <div className="text-[11px] text-[#41474E]">
                All-weather radar pass available in STAC catalog; pixel segmentation not yet executed on live server.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Graphical Change Detection Check */}
      <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
        <h3 className="font-display font-semibold text-[#003C5B]">Satellite Change Detection & Gap Check</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1"><span>Source</span>
            <select value={source} onChange={(e) => setSource(e.target.value as "S1" | "S2")} className="w-full p-2 rounded border bg-[#F8F9FD]">
              <option value="S1">Sentinel-1 (SAR)</option><option value="S2">Sentinel-2 (Optical)</option>
            </select>
          </label>
          <label className="space-y-1"><span>Observed Area (km²)</span>
            <input value={area} onChange={(e) => setArea(e.target.value)} className="w-full p-2 rounded border bg-[#F8F9FD]" />
          </label>
          <label className="space-y-1"><span>Valid Coverage (%)</span>
            <input type="number" value={coverage} onChange={(e) => setCoverage(Number(e.target.value))} className="w-full p-2 rounded border bg-[#F8F9FD]" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => runEval(false)} className="px-3 py-2 rounded-lg bg-[#003C5B] text-white text-xs font-medium">Evaluate Observation</button>
          <button onClick={() => runEval(true)} className="px-3 py-2 rounded-lg bg-[#EDEEF1] text-[#191C1F] text-xs font-medium border border-[#C1C7CF]">Simulate Cloud Gap (20%)</button>
        </div>
        {evalRes && (
          <div className={`p-3 rounded-lg border-l-4 text-xs flex items-center justify-between ${
            evalRes.status === "ANOMALY_CONFIRMED" ? "bg-[#FEE2E2] border-[#B31B1B] text-[#7F1D1D]" :
            evalRes.status === "PENDING_CONFIRMATION" ? "bg-[#FEF3C7] border-[#9A5B00] text-[#663C00]" :
            evalRes.status === "NORMAL" ? "bg-[#E6F4EA] border-[#146C2E] text-[#0D471E]" :
            "bg-[#E7E8EC] border-[#585F66] text-[#2B3137]"
          }`}>
            <span><strong>{evalRes.status}</strong> — {evalRes.reason || "Evaluated against seasonal baseline"}</span>
          </div>
        )}
      </div>

      {/* Historical Nepal & India GLOF Pattern Guide */}
      <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold text-[#003C5B]">Nepal & India GLOF Incident Pattern Guide</h3>
          <span className="font-mono-tabular text-[10px] px-2 py-0.5 rounded bg-[#EDEEF1] text-[#41474E]">1985–2024 RESEARCH</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          {HISTORICAL_GLOF_PATTERNS.map((p) => (
            <div key={p.event} className="p-2.5 rounded-lg bg-[#F8F9FD] border border-[#E1E2E6] space-y-0.5">
              <div className="font-semibold text-[#191C1F]">{p.event}</div>
              <div className="text-[#41474E]">{p.trigger}</div>
              <div className="text-[11px] font-medium text-[#003C5B]">Rule: {p.rule}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
