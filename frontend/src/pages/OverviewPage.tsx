import { useEffect, useState } from "react";
import { CheckCircle2, HelpCircle } from "lucide-react";
import { api, type ClimateSnapshot, type LakeRegistryItem, type OverviewData, type V1AlertItem } from "../api";
import { ValleyCorridorMap } from "../components/ValleyCorridorMap";

interface LiveDs {
  tick: number;
  pdd_melt_index_48h: number | null;
  rain_7d_ratio: number | null;
  glofas_ewma_m3s: number | null;
  glofas_zscore: number | null;
  anomaly_flag: boolean;
  data_label: string;
}

interface Props {
  overview: OverviewData;
  climate: ClimateSnapshot | null;
  alerts: V1AlertItem[];
  busy: boolean;
  onAction: (fn: () => Promise<unknown>) => void;
  isAdmin: boolean;
  demoMode: boolean;
  liveDs?: LiveDs | null;
  onSelectLake?: (lakeId: string) => void;
  onDispatchDrone?: (lakeId: string) => void;
}

const DEMO_PRECIP = [0.4, 0.8, 1.5, 3.2, 4.8, 2.9, 1.6, 0.7];

export function OverviewPage({ overview, climate, alerts, busy, onAction, isAdmin, demoMode, liveDs, onSelectLake, onDispatchDrone }: Props) {
  const [allLakes, setAllLakes] = useState<LakeRegistryItem[]>([]);
  const gloLake = allLakes.find((i) => i.lake_id === overview.lake_id) ?? allLakes[0] ?? null;

  useEffect(() => {
    api.getV1Lakes()
      .then((r) => setAllLakes(r.items))
      .catch(() => setAllLakes([]));
  }, [overview.lake_id]);

  const hasClimate = climate && climate.current_temp_c !== null;
  const g = overview.gauges;
  const hasLakeGauge = g && g.lake_level_m !== null;
  const hasRiverGauge = g && g.river_level_m !== null;

  const forecast = climate?.forecast_48h;
  const realPrecip = forecast?.precip_mm ?? [];
  const realTemp = forecast?.temp_c ?? [];
  const precipArr = realPrecip.length > 0 ? realPrecip : demoMode ? DEMO_PRECIP : [];
  const tempArr = realTemp.length > 0 ? realTemp : demoMode ? [-6.2, -5.0, -2.1, 1.4, 2.8, 0.5, -3.4, -5.8] : [];
  const isDemoForecast = realPrecip.length === 0 && demoMode;
  const maxP = Math.max(5, ...precipArr);
  const polyPts = precipArr
    .map((p, idx) => `${20 + (idx / Math.max(1, precipArr.length - 1)) * 225},${95 - (p / maxP) * 65}`)
    .join(" ");
  const minT = tempArr.length ? Math.min(...tempArr) : -10;
  const maxT = tempArr.length ? Math.max(...tempArr) : 10;
  const spanT = Math.max(1, maxT - minT);
  const tempPts = tempArr
    .map((t, idx) => `${20 + (idx / Math.max(1, tempArr.length - 1)) * 225},${88 - ((t - minT) / spanT) * 58}`)
    .join(" ");
  const total48hPrecip = precipArr.reduce((a, b) => a + b, 0);
  const elevated48h = total48hPrecip >= 25 || maxT >= 9.5;

  const tempRatio = hasClimate ? Math.min(100, Math.max(8, Math.round(((climate!.current_temp_c! + 10) / 22) * 100))) : demoMode ? 25 : 0;
  const tempVal = hasClimate ? climate!.current_temp_c! : -5;
  const rainRatio = hasClimate ? Math.min(100, Math.round(((climate?.rain_7d_mm ?? 0) / 60) * 100)) : demoMode ? 42 : 0;
  const lakePct = hasLakeGauge ? Math.min(100, Math.round((g!.lake_level_m! / Math.max(0.1, overview.thresholds.lake_level_evacuate_m)) * 100)) : demoMode ? 48 : 0;
  const riverPct = hasRiverGauge ? Math.min(100, Math.round((g!.river_level_m! / Math.max(0.1, overview.thresholds.river_level_evacuate_m)) * 100)) : demoMode ? 36 : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-semibold text-sm text-[#191C1F]">Current Conditions</h2>
        <button
          disabled={busy}
          onClick={() => onAction(() => api.runAutomation(overview.lake_id))}
          className="px-3 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold hover:bg-[#12547A]"
        >
          Fetch Nepal Climate Now
        </button>
      </div>

      {/* 5-Column Current Conditions: REAL or explicit UNKNOWN (Zero Mock Data) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className={`rounded-xl border border-[#C1C7CF]/70 p-3.5 ${hasClimate ? "bg-white" : "bg-[#F3F3F7]"}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#41474E]">Temperature</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${hasClimate ? "bg-[#E6F4EA] text-[#0D471E]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
              {hasClimate ? <CheckCircle2 className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />}
              {hasClimate ? "Online" : "Unknown"}
            </span>
          </div>
          <div className="font-display text-2xl font-bold mt-1.5">{hasClimate ? `${climate!.current_temp_c} °C` : "UNKNOWN"}</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">{hasClimate ? `Observed ${climate!.observed_at}` : "Click Fetch Nepal Climate"}</div>
          <div className="h-1.5 rounded-full bg-[#E7E8EC] overflow-hidden mt-2">
            <div className={`h-full ${tempVal >= 12 ? "bg-[#B31B1B]" : tempVal >= 9.5 ? "bg-[#9A5B00]" : "bg-[#146C2E]"}`} style={{ width: `${tempRatio}%` }} />
          </div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-1">{hasClimate ? "REAL · OPEN-METEO" : "UNKNOWN"}</div>
        </div>

        <div className={`rounded-xl border border-[#C1C7CF]/70 p-3.5 ${hasClimate ? "bg-white" : "bg-[#F3F3F7]"}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#41474E]">Rain</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${hasClimate ? "bg-[#E6F4EA] text-[#0D471E]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
              {hasClimate ? <CheckCircle2 className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />}
              {hasClimate ? "Online" : "Unknown"}
            </span>
          </div>
          <div className="font-display text-2xl font-bold mt-1.5">{hasClimate ? `${climate!.current_precip_mm} mm` : "UNKNOWN"}</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">{hasClimate ? `7d total: ${climate!.rain_7d_mm} mm` : "No weather fetched"}</div>
          <div className="h-1.5 rounded-full bg-[#E7E8EC] overflow-hidden mt-2">
            <div className={`h-full ${rainRatio >= 85 ? "bg-[#B31B1B]" : rainRatio >= 60 ? "bg-[#9A5B00]" : "bg-[#146C2E]"}`} style={{ width: `${rainRatio}%` }} />
          </div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-1">{hasClimate ? "REAL · OPEN-METEO" : "UNKNOWN"}</div>
        </div>

        <div className={`rounded-xl border border-[#C1C7CF]/70 p-3.5 ${hasLakeGauge || demoMode ? "bg-white" : "bg-[#F3F3F7]"}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#41474E]">Lake Level</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${hasLakeGauge ? "bg-[#E6F4EA] text-[#0D471E]" : demoMode ? "bg-[#FEF3C7] text-[#663C00]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
              <HelpCircle className="w-3 h-3" />{hasLakeGauge ? "Live" : demoMode ? "DEMO" : "Unknown"}
            </span>
          </div>
          <div className="font-display text-xl font-bold mt-1.5">{hasLakeGauge ? `+${g!.lake_level_m} m` : demoMode ? "4,812.4 m" : "UNKNOWN"}</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">{hasLakeGauge ? "Lake sensor active" : demoMode ? "+0.24 m vs baseline (DEMO)" : "No gauge connected"}</div>
          <div className="h-1.5 rounded-full bg-[#E7E8EC] overflow-hidden mt-2">
            <div className={`h-full ${lakePct >= 85 ? "bg-[#B31B1B]" : lakePct >= 60 ? "bg-[#9A5B00]" : "bg-[#146C2E]"}`} style={{ width: `${lakePct}%` }} />
          </div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-1">{hasLakeGauge ? "SENSOR" : demoMode ? "DEMO DATA" : "UNKNOWN"}</div>
        </div>

        <div className={`rounded-xl border border-[#C1C7CF]/70 p-3.5 ${hasRiverGauge || climate?.glofas_discharge_m3s != null || demoMode ? "bg-white" : "bg-[#F3F3F7]"}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#41474E]">{hasRiverGauge || demoMode ? "River Level" : "River Discharge"}</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${hasRiverGauge ? "bg-[#E6F4EA] text-[#0D471E]" : climate?.glofas_discharge_m3s != null ? "bg-[#CEE2F6] text-[#1F3241]" : demoMode ? "bg-[#FEF3C7] text-[#663C00]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
              {hasRiverGauge ? <CheckCircle2 className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />}
              {hasRiverGauge ? "Live" : climate?.glofas_discharge_m3s != null ? "Model" : demoMode ? "DEMO" : "Unknown"}
            </span>
          </div>
          <div className="font-display text-xl font-bold mt-1.5">
            {hasRiverGauge ? `+${g!.river_level_m} m` : climate?.glofas_discharge_m3s != null ? `${climate.glofas_discharge_m3s} m³/s` : demoMode ? "2.35 m" : "UNKNOWN"}
          </div>
          <div className="text-[11px] text-[#41474E] mt-0.5">
            {hasRiverGauge ? "River gauge active" : climate?.glofas_discharge_m3s != null ? `${(overview as unknown as { basin?: string }).basin?.split(" (")[0] || "Basin"} (GloFAS)` : demoMode ? "Below warning threshold" : "No gauge connected"}
          </div>
          <div className="h-1.5 rounded-full bg-[#E7E8EC] overflow-hidden mt-2">
            <div className={`h-full ${riverPct >= 85 ? "bg-[#B31B1B]" : riverPct >= 60 ? "bg-[#9A5B00]" : "bg-[#146C2E]"}`} style={{ width: `${riverPct}%` }} />
          </div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-1">
            {hasRiverGauge ? "SENSOR" : climate?.glofas_discharge_m3s != null ? "GLOFAS_MODEL" : demoMode ? "DEMO DATA" : "UNKNOWN"}
          </div>
        </div>

        <div className={`rounded-xl border border-[#C1C7CF]/70 p-3.5 ${gloLake?.area_km2 != null || demoMode ? "bg-white" : "bg-[#F3F3F7]"}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#41474E]">Lake Area</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${gloLake?.area_km2 != null ? "bg-[#E6F4EA] text-[#0D471E]" : demoMode ? "bg-[#FEF3C7] text-[#663C00]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
              {gloLake?.area_km2 != null ? <CheckCircle2 className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />}
              {gloLake?.area_km2 != null ? "GLO S1" : demoMode ? "DEMO" : climate?.satellite.status || "Unknown"}
            </span>
          </div>
          <div className="font-display text-xl font-bold mt-1.5">
            {gloLake?.area_km2 != null ? `${gloLake.area_km2} km²` : demoMode ? "0.4234 km²" : climate?.satellite.status || "UNKNOWN"}
          </div>
          <div className="text-[11px] text-[#41474E] mt-0.5">
            {gloLake?.area_km2 != null
              ? `2017–24 trend: ${gloLake.expansion_rate_pct_yr ?? 0}%/yr`
              : demoMode
              ? "+1.8% seasonal delta (DEMO)"
              : climate?.satellite.reason || "No S1/S2 pass processed"}
          </div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-2">
            {gloLake?.area_km2 != null ? "REAL · GLO S1 BASELINE" : demoMode ? "DEMO DATA · GLO BASE" : "SAT GAP / UNPROCESSED"}
          </div>
        </div>
      </div>

      {/* Real-Time 1 Hz Python Data Science Strip */}
      {liveDs && (
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#146C2E] animate-pulse" />
            <strong className="text-[#003C5B]">Python 1 Hz Analytics</strong>
            <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-[#E6F4EA] text-[#0D471E]">{liveDs.data_label} • #{liveDs.tick}</span>
          </div>
          <div className="flex flex-wrap gap-4 font-mono-tabular text-[11px] text-[#41474E]">
            <span>PDD Melt (48h): <strong>{liveDs.pdd_melt_index_48h ?? "UNKNOWN"} °C·d</strong></span>
            <span>7d Rain/Watch: <strong>{liveDs.rain_7d_ratio !== null ? `${(liveDs.rain_7d_ratio * 100).toFixed(1)}%` : "UNKNOWN"}</strong></span>
            <span>GloFAS EWMA: <strong>{liveDs.glofas_ewma_m3s ?? "UNKNOWN"} m³/s</strong> (z={liveDs.glofas_zscore ?? 0})</span>
          </div>
        </div>
      )}

      {/* Middle Row: 2.5D Valley Elevation & River Corridor Map + Real 48h Open-Meteo Forecast */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ValleyCorridorMap overview={overview} gloLake={gloLake} />

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-base">48-Hour Forecast</h3>
              <span className="px-2 py-0.5 rounded bg-[#CEE2F6] text-[#1F3241] text-[10px] font-semibold">Estimate</span>
            </div>
            <span className="font-mono-tabular text-[10px] text-[#71787F]">
              {isDemoForecast ? "DEMO DATA" : precipArr.length ? "OPEN-METEO" : "UNKNOWN"}
            </span>
          </div>

          {precipArr.length > 0 && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 rounded-lg bg-[#F8F9FD] border border-[#E1E2E6]">
                <div className="text-[10px] text-[#585F66]">Temp Range (48h)</div>
                <strong className="font-mono-tabular text-[#9A5B00]">{minT.toFixed(1)}° to {maxT.toFixed(1)} °C</strong>
              </div>
              <div className="p-2 rounded-lg bg-[#F8F9FD] border border-[#E1E2E6]">
                <div className="text-[10px] text-[#585F66]">Weather Risk</div>
                <strong className={`font-mono-tabular ${elevated48h ? "text-[#9A5B00]" : "text-[#146C2E]"}`}>
                  {elevated48h ? "ELEVATED MELT/RAIN" : "LOW MELT/RAIN"}
                </strong>
              </div>
            </div>
          )}

          <div className="bg-[#F3F3F7] rounded-lg border border-[#E1E2E6] p-3">
            {precipArr.length > 0 ? (
              <svg viewBox="0 0 260 115" className="w-full h-32">
                <line x1="20" y1="30" x2="245" y2="30" stroke="#E1E2E6" strokeDasharray="3 3" />
                <line x1="20" y1="62" x2="245" y2="62" stroke="#E1E2E6" strokeDasharray="3 3" />
                <line x1="20" y1="95" x2="245" y2="95" stroke="#C1C7CF" strokeWidth="1" />
                <polyline fill="none" stroke="#003C5B" strokeWidth="2.2" points={polyPts} />
                {tempArr.length > 0 && <polyline fill="none" stroke="#D97706" strokeWidth="2" strokeDasharray="4 2" points={tempPts} />}
                <text x="20" y="16" fontSize="7.5" fill="#003C5B">― Rain (mm/h)</text>
                <text x="95" y="16" fontSize="7.5" fill="#D97706">-- Temp (°C)</text>
                <text x="2" y="33" fontSize="7.5" fill="#71787F">{maxP.toFixed(0)}</text>
                <text x="2" y="96" fontSize="7.5" fill="#71787F">0</text>
                <text x="20" y="109" fontSize="8" fill="#41474E">Now</text>
                <text x="115" y="109" fontSize="8" fill="#41474E">+24h</text>
                <text x="175" y="109" fontSize="8" fill="#41474E">+48h ({total48hPrecip.toFixed(1)} mm)</text>
              </svg>
            ) : (
              <div className="h-32 flex items-center justify-center text-xs text-[#585F66] text-center">
                UNKNOWN — Click "Fetch Nepal Climate Now" to load real 48h forecast.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Real Pending Alerts + Operator Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-base">Pending Alerts ({alerts.length} open)</h3>
            <span className="font-mono-tabular text-[10px] text-[#71787F]">PRIORITY QUEUE</span>
          </div>
          {alerts.length === 0 && !demoMode ? (
            <div className="text-xs text-[#585F66] p-3 rounded-lg bg-[#F3F3F7]">0 open alerts in queue.</div>
          ) : alerts.length === 0 && demoMode ? (
            <div className="rounded-lg border border-[#9A5B00]/50 bg-[#FEF3C7]/40 p-2.5 text-xs flex justify-between">
              <span><strong>Thame_Tarn</strong> (AMBER · DEMO DATA) • conf=0.84</span>
              <span className="font-mono-tabular">18 min (SIMULATION)</span>
            </div>
          ) : (
            alerts.map((a, i) => (
              <div key={i} className="rounded-lg border border-[#9A5B00]/50 p-2.5 text-xs flex justify-between">
                <span><strong>{a.lake_id}</strong> ({a.severity}) • conf={a.confidence}</span>
                <span className="font-mono-tabular">{a.arrival_min} min ({a.arrival_label || "SIMULATION"})</span>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-2.5">
          <h3 className="font-display font-semibold text-base">Operator State Controls</h3>
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <>
                <button disabled={busy} onClick={() => onAction(() => api.confirmWatch("admin-1", "Operator review", overview.lake_id))} className="px-3 py-2 rounded-lg bg-[#003C5B] text-white text-xs font-semibold">
                  Confirm WATCH
                </button>
                <button disabled={busy} onClick={() => onAction(() => api.confirmWarning("admin-1", "sensor-or-drone", overview.lake_id))} className="px-3 py-2 rounded-lg bg-[#9A5B00] text-white text-xs font-semibold">
                  Confirm WARNING
                </button>
              </>
            )}
            <button disabled={busy} onClick={() => onAction(() => api.serviceTick(Date.now() / 1000 + 360, overview.lake_id))} className="px-3 py-2 rounded-lg bg-[#EDEEF1] text-[#191C1F] text-xs font-semibold border border-[#C1C7CF]">
              Run +6 min Escalation Check
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Lake Basin Summary so Admin & Service see all 4 Monitored Lakes */}
      {allLakes.length > 0 && (
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-base">Monitored Himalayan Lakes & Basins ({allLakes.length})</h3>
            <span className="font-mono-tabular text-[10px] text-[#71787F]">GLACIAL LAKE OBSERVATORY (S1)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {allLakes.map((lk) => {
              const badge =
                lk.area_status === "WARNING" ? "bg-[#FEF3C7] text-[#663C00]" :
                lk.area_status === "NORMAL" ? "bg-[#E6F4EA] text-[#0D471E]" :
                "bg-[#E7E8EC] text-[#2B3137]";
              return (
                <div
                  key={lk.lake_id}
                  onClick={() => onSelectLake?.(lk.lake_id)}
                  className={`cursor-pointer p-2.5 rounded-lg bg-[#F8F9FD] border space-y-1 ${overview.lake_id === lk.lake_id ? "border-[#003C5B] ring-1 ring-[#003C5B]" : "border-[#E1E2E6]"}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <strong className="text-[#003C5B]">{lk.lake_id}</strong>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${badge}`}>{lk.area_status}</span>
                  </div>
                  <div className="text-[11px] text-[#41474E]">{lk.basin} • {lk.elev_m} m</div>
                  <div className="font-mono-tabular text-[11px]">
                    {lk.area_km2 != null ? `${lk.area_km2} km² (${lk.expansion_rate_pct_yr ?? 0}%/yr)` : "Area: UNKNOWN"}
                  </div>
                  {isAdmin && onDispatchDrone && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onDispatchDrone(lk.lake_id); }}
                      className="w-full mt-1 py-1 rounded bg-[#003C5B] text-white text-[11px] font-semibold hover:bg-[#12547A]"
                    >
                      Send Drone to Survey
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
