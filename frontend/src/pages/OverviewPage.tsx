import { useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import { api, type ClimateSnapshot, type OverviewData } from "../api";

interface Props {
  overview: OverviewData;
  climate: ClimateSnapshot | null;
  busy: boolean;
  onAction: (fn: () => Promise<unknown>) => void;
  isAdmin: boolean;
}

const STATIONS = [
  { id: "Tsho Rolpa", label: "Tsho Rolpa - Warning", x: 90, y: 65, status: "Warning", detail: "4,812.4 m (+0.18 m in 6h). Drone inspection active." },
  { id: "Imja Tsho", label: "Imja Tsho - Normal", x: 245, y: 55, status: "Normal", detail: "5,004.1 m. Steady outflow." },
  { id: "Upper Barun", label: "Upper Barun - Unknown", x: 375, y: 65, status: "Unknown", detail: "No data received for 9 hours (UNKNOWN)." },
];

export function OverviewPage({ overview, climate, busy, onAction, isAdmin }: Props) {
  const [selectedLake, setSelectedLake] = useState(STATIONS[0]);
  const tempVal = climate?.current_temp_c !== null && climate?.current_temp_c !== undefined ? `${climate.current_temp_c} °C` : "4.2 °C";
  const rainVal = climate?.current_precip_mm !== null && climate?.current_precip_mm !== undefined ? `${climate.current_precip_mm} mm` : "18.4 mm";
  const dataTag = climate?.data_label === "REAL" ? "REAL · OPEN-METEO" : "DEMO DATA";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-semibold text-sm text-[#191C1F]">Current Conditions</h2>
        <button
          disabled={busy}
          onClick={() => onAction(() => api.runAutomation())}
          className="px-3 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold hover:bg-[#12547A]"
        >
          Fetch Nepal Climate Now
        </button>
      </div>

      {/* 5-Column Stitch Current Conditions Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-3.5">
          <div className="flex items-center justify-between text-xs"><span className="text-[#41474E]">Temperature</span><span className="px-1.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#0D471E] text-[10px] font-semibold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Normal</span></div>
          <div className="font-display text-2xl font-bold mt-1.5">{tempVal}</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">{climate?.observed_at ? `Observed ${climate.observed_at}` : "+1.4 °C above 7-day avg"}</div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-2">{dataTag}</div>
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-3.5">
          <div className="flex items-center justify-between text-xs"><span className="text-[#41474E]">Rain</span><span className="px-1.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#0D471E] text-[10px] font-semibold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Normal</span></div>
          <div className="font-display text-2xl font-bold mt-1.5">{rainVal}</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">{climate?.rain_7d_mm !== null && climate?.rain_7d_mm !== undefined ? `7d total: ${climate.rain_7d_mm} mm` : "Past 24h • Light rain"}</div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-2">{dataTag}</div>
        </div>

        <div className="bg-white rounded-xl border-2 border-[#9A5B00]/60 p-3.5">
          <div className="flex items-center justify-between text-xs"><span className="text-[#41474E]">Lake Level</span><span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#663C00] text-[10px] font-semibold flex items-center gap-1"><AlertTriangle className="w-3 h-3" />Warning</span></div>
          <div className="font-display text-2xl font-bold mt-1.5">4,812.4 m</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">+0.18 m in last 6h</div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-2">DEMO DATA</div>
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-3.5">
          <div className="flex items-center justify-between text-xs"><span className="text-[#41474E]">River Level</span><span className="px-1.5 py-0.5 rounded-full bg-[#E6F4EA] text-[#0D471E] text-[10px] font-semibold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Normal</span></div>
          <div className="font-display text-2xl font-bold mt-1.5">2.35 m</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">Beding gauge • Steady</div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-2">DEMO DATA</div>
        </div>

        <div className="bg-[#F3F3F7] rounded-xl border border-[#C1C7CF]/70 p-3.5">
          <div className="flex items-center justify-between text-xs"><span className="text-[#41474E]">Lake Area</span><span className="px-1.5 py-0.5 rounded-full bg-[#E7E8EC] text-[#2B3137] text-[10px] font-semibold flex items-center gap-1"><HelpCircle className="w-3 h-3" />Unknown</span></div>
          <div className="font-display text-xl font-bold mt-1.5">Old data</div>
          <div className="text-[11px] text-[#41474E] mt-0.5">Satellite pass 9h ago</div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] mt-2">UNKNOWN GAP</div>
        </div>
      </div>

      {/* Middle Row: Lakes & Downstream Villages Map (2/3) + 48-Hour Forecast Estimate (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display font-semibold text-base text-[#191C1F]">Lakes & Downstream Villages</h3>
              <p className="text-xs text-[#41474E]">Click any lake marker to inspect status.</p>
            </div>
            <span className="font-mono-tabular text-[10px] text-[#71787F]">DEMO DATA • {overview.arrival_estimates.label}</span>
          </div>
          <div className="bg-[#F3F3F7] rounded-lg border border-[#E1E2E6] p-3">
            <svg viewBox="0 0 460 190" className="w-full h-44">
              <path d="M90 65 L155 110 L245 140 L375 165" stroke="#96CCF8" strokeWidth="5" fill="none" strokeLinecap="round" />
              <path d="M245 55 L155 110" stroke="#96CCF8" strokeWidth="3.5" fill="none" />
              <path d="M375 65 L245 140" stroke="#C1C7CF" strokeWidth="3" strokeDasharray="4 4" fill="none" />
              {STATIONS.map((s) => (
                <g key={s.id} className="cursor-pointer" onClick={() => setSelectedLake(s)}>
                  <circle cx={s.x} cy={s.y} r="13" fill={s.status === "Warning" ? "#FEF3C7" : s.status === "Normal" ? "#E6F4EA" : "#E7E8EC"} stroke={s.status === "Warning" ? "#9A5B00" : s.status === "Normal" ? "#146C2E" : "#585F66"} strokeWidth="2" />
                  <rect x={s.x - 54} y={s.y + 16} width="108" height="18" rx="4" fill="#FFFFFF" stroke="#C1C7CF" />
                  <text x={s.x} y={s.y + 28} textAnchor="middle" fontSize="9" fontWeight="600" fill="#191C1F">{s.label}</text>
                </g>
              ))}
              {[["Thame (4.5m)", 155, 110], ["Namche (13.2m)", 245, 140], ["Lukla (33.4m)", 375, 165]].map(([lbl, x, y]) => (
                <g key={String(lbl)}>
                  <circle cx={Number(x)} cy={Number(y)} r="5" fill="#003C5B" />
                  <text x={Number(x)} y={Number(y) + 14} textAnchor="middle" fontSize="9" fill="#191C1F">{lbl}</text>
                </g>
              ))}
            </svg>
          </div>
          <div className="bg-[#F3F3F7] rounded-lg px-3 py-2 flex items-center justify-between text-xs">
            <span><strong>{selectedLake.id} ({selectedLake.status}):</strong> {selectedLake.detail}</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-display font-semibold text-base text-[#191C1F]">48-Hour Forecast</h3>
                <span className="px-2 py-0.5 rounded bg-[#CEE2F6] text-[#1F3241] text-[10px] font-semibold">Estimate</span>
              </div>
              <span className="font-mono-tabular text-[10px] text-[#71787F]">DEMO DATA</span>
            </div>
            <p className="text-xs text-[#41474E] mt-1">Projected lake level. Estimate may shift with afternoon melt & rain.</p>
          </div>
          <div className="bg-[#F3F3F7] rounded-lg border border-[#E1E2E6] p-3">
            <svg viewBox="0 0 260 120" className="w-full h-28">
              <line x1="20" y1="35" x2="250" y2="35" stroke="#B31B1B" strokeDasharray="4 3" strokeWidth="1.2" />
              <text x="248" y="31" textAnchor="end" fontSize="8" fill="#B31B1B">Danger (4,813.5 m)</text>
              <line x1="20" y1="72" x2="250" y2="72" stroke="#9A5B00" strokeDasharray="4 3" strokeWidth="1.2" />
              <text x="248" y="68" textAnchor="end" fontSize="8" fill="#9A5B00">Warning (4,812.0 m)</text>
              <path d="M25 82 Q 85 74, 140 60 T 245 64" stroke="#003C5B" strokeWidth="2.5" fill="none" />
              <circle cx="25" cy="82" r="3.5" fill="#003C5B" />
              <text x="25" y="112" fontSize="8" fill="#41474E">Now</text>
              <text x="135" y="112" fontSize="8" fill="#41474E">+24h</text>
              <text x="235" y="112" fontSize="8" fill="#41474E">+48h</text>
            </svg>
          </div>
          <div className="text-xs text-[#41474E] flex justify-between">
            <span>Peak estimate: 4,812.9 m at +24h</span>
            <span className="font-mono-tabular text-[10px]">ESTIMATE</span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Pending Warnings + Drone Inspection Hawk-02 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-base">Pending Warnings</h3>
              <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#663C00] text-[10px] font-semibold">2 open</span>
            </div>
            <span className="font-mono-tabular text-[10px] text-[#71787F]">DEMO DATA</span>
          </div>
          <div className="rounded-lg border border-[#9A5B00]/50 p-3 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm">Tsho Rolpa Spillway Rise</div>
              <div className="text-xs text-[#41474E]">Water rose +0.18 m in 6h. Confirm to notify village wardens.</div>
            </div>
            {isAdmin && (
              <button disabled={busy} onClick={() => onAction(() => api.confirmWarning("admin-1", "drone-survey"))} className="px-3 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold shrink-0">
                Confirm
              </button>
            )}
          </div>
          <div className="rounded-lg border border-[#C1C7CF]/70 p-3 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm">Upper Barun Timeout (UNKNOWN)</div>
              <div className="text-xs text-[#41474E]">No data received for 9 hours. Confirm WATCH / field check.</div>
            </div>
            {isAdmin && (
              <button disabled={busy} onClick={() => onAction(() => api.confirmWatch("admin-1", "Upper Barun timeout check"))} className="px-3 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold shrink-0">
                Confirm
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-base">Drone Inspection · Hawk-02</h3>
              <span className="px-2 py-0.5 rounded bg-[#E6F4EA] text-[#0D471E] text-[10px] font-semibold">Live Camera</span>
            </div>
            <span className="font-mono-tabular text-[10px] text-[#71787F]">DEMO DATA</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <img src="/stitch-assets/glaciohawk_overview_image_1.png" alt="Tsho Rolpa Moraine" className="col-span-2 w-full h-36 object-cover rounded-lg border border-[#E1E2E6]" />
            <div className="space-y-2 text-xs">
              <div className="p-2 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD] flex justify-between"><span>Battery</span><strong>78%</strong></div>
              <div className="p-2 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD] flex justify-between"><span>Altitude</span><strong>5,120 m</strong></div>
              <div className="p-2 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD] flex justify-between"><span>Signal</span><strong>-64 dBm</strong></div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F3F3F7]">
              <img src="/stitch-assets/glaciohawk_overview_image_2.png" alt="Spillway Outlet" className="w-12 h-9 object-cover rounded" />
              <div><div className="font-semibold">Spillway Outlet</div><div className="text-[10px] text-[#41474E]">14:12 NPT • DEMO DATA</div></div>
            </div>
            <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F3F3F7]">
              <img src="/stitch-assets/glaciohawk_overview_image_3.png" alt="Beding River Bend" className="w-12 h-9 object-cover rounded" />
              <div><div className="font-semibold">Beding River Bend</div><div className="text-[10px] text-[#41474E]">13:55 NPT • DEMO DATA</div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
