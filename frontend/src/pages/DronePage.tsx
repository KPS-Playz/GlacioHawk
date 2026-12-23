import { useEffect, useRef, useState } from "react";
import { api, type Role } from "../api";
import { Terrain3DView } from "../components/Terrain3DView";
import { RingBuffer } from "../utils/ds";

interface SitlFrame {
  label: string;
  seq: number;
  mode: string;
  lat: number;
  lon: number;
  agl_m: number;
  battery_v: number;
  rssi_dbm: number;
}

export function DronePage({ role, lakeId = "Thame_Tarn", lat = 27.858, lon = 86.588 }: { role: Role; lakeId?: string; lat?: number; lon?: number }) {
  const [command, setCommand] = useState<string>("NONE (UNKNOWN)");
  const [sitlFrame, setSitlFrame] = useState<SitlFrame | null>(null);
  const [history, setHistory] = useState<SitlFrame[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [stationInfo, setStationInfo] = useState<Awaited<ReturnType<typeof api.getDroneStation>> | null>(null);
  const ringRef = useRef(new RingBuffer<SitlFrame>(30));

  useEffect(() => {
    api.getDroneStation(lakeId).then(setStationInfo).catch(() => setStationInfo(null));
  }, [lakeId]);

  const sendCmd = async (cmd: "ARM" | "RTL" | "HOLD" | "START_SURVEY") => {
    try {
      const res = await api.sendDroneCommand(cmd, role);
      setCommand(`${res.command} (ACK ${res.latency_ms} ms)`);
    } catch {
      setCommand("REJECTED (Role or Link Error)");
    }
  };

  const runSitl = async () => {
    const res = await api.stepSitl(lakeId);
    ringRef.current.push(res.frame);
    setSitlFrame(res.frame);
    setHistory(ringRef.current.toArray());
  };

  useEffect(() => {
    if (!streaming) return;
    const id = window.setInterval(() => {
      runSitl().catch(() => setStreaming(false));
    }, 1000);
    return () => window.clearInterval(id);
  }, [streaming]);

  const aglPts = history
    .map((f, i) => `${16 + (i / Math.max(1, history.length - 1)) * 340},${78 - Math.min(40, Math.max(15, f.agl_m)) * 1.4}`)
    .join(" ");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-base">Hawk-02 Telemetry & Feed ({lakeId})</h3>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${sitlFrame ? "bg-[#FEF3C7] text-[#663C00]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
                {sitlFrame ? sitlFrame.label : "UNKNOWN (No UAV Connected)"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setStreaming((s) => !s)}
                className={`px-3 py-1 rounded text-xs font-semibold border ${streaming ? "bg-[#146C2E] text-white border-[#146C2E]" : "bg-[#EDEEF1] text-[#191C1F] border-[#C1C7CF]"}`}
              >
                {streaming ? "Stop Stream (1 Hz)" : "Auto-Stream SITL"}
              </button>
              <button onClick={runSitl} className="px-3 py-1 rounded bg-[#003C5B] text-white text-xs font-semibold">
                Step Mock SITL Frame
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">Battery</div><strong>{sitlFrame ? `${sitlFrame.battery_v} V` : "UNKNOWN"}</strong></div>
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">AGL (TF03-100)</div><strong>{sitlFrame ? `${sitlFrame.agl_m} m` : "UNKNOWN"}</strong></div>
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">RFD868x RSSI</div><strong>{sitlFrame ? `${sitlFrame.rssi_dbm} dBm` : "UNKNOWN"}</strong></div>
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">Mode</div><strong>{sitlFrame ? sitlFrame.mode : "UNKNOWN"}</strong></div>
          </div>

          <div className="rounded-lg border border-[#E1E2E6] bg-[#F8F9FD] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#41474E]">
              <span>RingBuffer Telemetry History ({history.length}/30 frames) — Target 25–35 m AGL</span>
              <span className="font-mono-tabular">
                {sitlFrame ? `GPS ${sitlFrame.lat.toFixed(4)}°N, ${sitlFrame.lon.toFixed(4)}°E • #${sitlFrame.seq}` : "No frames yet"}
              </span>
            </div>
            {history.length > 0 ? (
              <svg viewBox="0 0 370 88" className="w-full h-24">
                <rect x="16" y="29" width="340" height="14" fill="#E6F4EA" opacity="0.7" />
                <line x1="16" y1="78" x2="356" y2="78" stroke="#C1C7CF" />
                <polyline fill="none" stroke="#003C5B" strokeWidth="2.2" points={aglPts} />
                <text x="18" y="24" fontSize="8" fill="#146C2E">25–35 m AGL Mapping Band</text>
              </svg>
            ) : (
              <div className="h-20 flex items-center justify-center text-xs text-[#585F66]">
                Click "Step Mock SITL Frame" or "Auto-Stream SITL" to plot live RingBuffer telemetry.
              </div>
            )}
          </div>

          {streaming ? (
            <div className="rounded-lg border border-[#E1E2E6] overflow-hidden bg-[#191C1F] relative">
              <img src="/stitch-assets/gazebo_simulation.gif" alt="Gazebo HAWK Survey Simulation" className="w-full h-44 object-cover opacity-95" />
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#FEF3C7] text-[#663C00] font-mono-tabular text-[10px] font-bold">
                SIMULATION • GAZEBO / HAWK_CAM (LIVE)
              </span>
            </div>
          ) : (
            <div className="text-xs text-[#585F66] bg-[#F3F3F7] p-2.5 rounded-lg border border-[#E1E2E6]">
              {sitlFrame
                ? "SITL stream paused. Click Auto-Stream SITL to resume the Gazebo simulation feed."
                : "No live RTSP drone video connected. Click Auto-Stream SITL to preview the Gazebo survey feed."}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <h3 className="font-display font-semibold text-base">MAVLink Commands</h3>
            <div className="text-[11px] font-mono-tabular text-[#41474E]">Last: {command}</div>
            {(["START_SURVEY", "HOLD", "RTL", "ARM"] as const).map((cmd) => (
              <button key={cmd} onClick={() => sendCmd(cmd)} className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold border border-[#C1C7CF] bg-white hover:bg-[#F3F3F7]">
                {cmd}
              </button>
            ))}
          </div>
          <div className="p-2.5 rounded-lg bg-[#F3F3F7] text-[11px] font-mono-tabular space-y-0.5 border border-[#E1E2E6]">
            <div><strong>Airframe:</strong> 1,600 mm Carbon X-Quad • 13.0 kg AUW (12S 16–18 Ah)</div>
            <div><strong>Target TWR:</strong> 3.50:1 (SL) • <span className="text-[#9A5B00]">2.00:1 @ 5,200m (22 min cold)</span></div>
            <div><strong>Avionics:</strong> Pixhawk 6C + Jetson Orin NX 16GB + SIYI A8 Mini + MK15</div>
          </div>
          {stationInfo && (
            <div className="p-2.5 rounded-lg bg-[#EBF4FB] text-[11px] space-y-0.5 border border-[#003C5B]/25">
              <div className="flex items-center justify-between font-semibold text-[#003C5B]">
                <span>Charging Pad: {stationInfo.station.name}</span>
                <span className="font-mono-tabular text-[10px]">{stationInfo.label}</span>
              </div>
              <div>{stationInfo.station.power_mode} • SOC {stationInfo.station.soc_pct}% • Shelter {stationInfo.station.shelter_temp_c}°C</div>
              <div className="text-[#41474E]">
                {stationInfo.station.dist_km} km from {lakeId} • {stationInfo.station.elev_m} m
                {stationInfo.station.line_clearance_m ? ` • Power-line buffer ${stationInfo.station.line_clearance_m} m` : " • Off-grid (no overhead lines)"}
              </div>
            </div>
          )}
        </div>
      </div>

      <Terrain3DView lakeId={lakeId} lat={lat} lon={lon} />
    </div>
  );
}
