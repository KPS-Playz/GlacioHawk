import { useEffect, useState } from "react";
import { Activity, Clock, MapPin, Radio } from "lucide-react";
import type { LakeRegistryItem, OverviewData } from "../api";

interface Props {
  overview: OverviewData;
  gloLake: LakeRegistryItem | null;
}

const COORDS = [
  { x: 52, y: 42 },
  { x: 145, y: 78 },
  { x: 238, y: 98 },
  { x: 330, y: 126 },
  { x: 422, y: 138 },
  { x: 510, y: 150 },
];

export function ValleyCorridorMap({ overview, gloLake }: Props) {
  const [selectedId, setSelectedId] = useState<string>(overview.lake_id);
  useEffect(() => setSelectedId(overview.lake_id), [overview.lake_id]);
  const villages = overview.arrival_estimates.villages as Array<{ village: string; distance_km: number; earliest_min: number; typical_min: number; elev_m?: number }>;
  const selVillage = villages.find((v) => v.village === selectedId);
  const selNode = overview.village_nodes.find((n) => n.node_id === selectedId);
  const isLake = selectedId === overview.lake_id;
  const lakeElev = gloLake?.elev_m ?? 4855;

  const ridgePath = "M0,36 L55,22 L120,48 L195,30 L275,66 L360,54 L445,88 L560,76 L560,180 L0,180 Z";
  const valleyPath = "M0,46 Q95,62 145,78 T238,98 T330,126 T422,138 T560,154 L560,180 L0,180 Z";
  const riverPath = "M52,42 C95,55 110,72 145,78 C185,85 205,90 238,98 C275,108 295,120 330,126 C370,132 390,134 422,138 C460,143 480,147 510,150";

  return (
    <div className="lg:col-span-2 bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-semibold text-base text-[#191C1F]">Lakes & Downstream Villages — Valley Profile</h3>
          <p className="text-xs text-[#41474E]">Click any node to inspect elevation drop, LoRa health & simulated arrival</p>
        </div>
        <span className="font-mono-tabular text-[10px] px-2 py-0.5 rounded bg-[#FEF3C7] text-[#663C00]">
          {overview.arrival_estimates.label}
        </span>
      </div>

      <div className="rounded-xl border border-[#C1C7CF]/70 overflow-hidden bg-gradient-to-b from-[#EBF4FB] via-[#F4F8FC] to-[#ECEFF3]">
        <svg viewBox="0 0 560 180" className="w-full h-48">
          <defs>
            <linearGradient id="ridgeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#BFD5E8" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#DCE6F0" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="valleyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D7E3EC" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#C4D0DA" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          <path d={ridgePath} fill="url(#ridgeGrad)" />
          <path d={valleyPath} fill="url(#valleyGrad)" />
          <path d={riverPath} fill="none" stroke="#6BB6F0" strokeWidth="7" strokeLinecap="round" opacity="0.45" />
          <path d={riverPath} fill="none" stroke="#0B6BCB" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 4" />

          {/* Source Lake Node */}
          <g className="cursor-pointer" onClick={() => setSelectedId(overview.lake_id)}>
            {selectedId === overview.lake_id && <circle cx={COORDS[0].x} cy={COORDS[0].y} r="16" fill="#003C5B" opacity="0.15" />}
            <circle cx={COORDS[0].x} cy={COORDS[0].y} r="11" fill="#FEF3C7" stroke="#9A5B00" strokeWidth="2.5" />
            <text x={COORDS[0].x} y={COORDS[0].y - 16} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#191C1F">{overview.lake_id}</text>
            <text x={COORDS[0].x} y={COORDS[0].y + 22} textAnchor="middle" fontSize="7.5" fill="#41474E">{Math.round(lakeElev)} m</text>
          </g>

          {/* Downstream Village Nodes */}
          {villages.map((v, idx) => {
            const pt = COORDS[idx + 1] ?? { x: 145 + idx * 85, y: 120 };
            const node = overview.village_nodes.find((n) => n.node_id === v.village);
            const isSel = selectedId === v.village;
            const fill = node?.siren_active ? "#FEE2E2" : node?.fault ? "#E7E8EC" : "#E6F4EA";
            const stroke = node?.siren_active ? "#B31B1B" : node?.fault ? "#585F66" : "#146C2E";
            const elev = v.elev_m;
            return (
              <g key={v.village} className="cursor-pointer" onClick={() => setSelectedId(v.village)}>
                {isSel && <circle cx={pt.x} cy={pt.y} r="15" fill={stroke} opacity="0.18" />}
                <circle cx={pt.x} cy={pt.y} r="9.5" fill={fill} stroke={stroke} strokeWidth={isSel ? "3" : "2"} />
                <text x={pt.x} y={pt.y - 14} textAnchor="middle" fontSize="8" fontWeight="700" fill="#191C1F">
                  {v.village.replace("_", " ")}
                </text>
                <text x={pt.x} y={pt.y + 19} textAnchor="middle" fontSize="7.5" fill="#41474E">
                  {v.earliest_min}–{v.typical_min}m{elev ? ` • ${elev}m` : ""}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Rich Structured Node Inspector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#F8F9FD] rounded-xl border border-[#E1E2E6] p-3 text-xs">
        <div className="space-y-0.5">
          <div className="text-[10px] text-[#585F66] flex items-center gap-1"><MapPin className="w-3 h-3" /> Selected Point</div>
          <div className="font-display font-bold text-[#003C5B]">{selectedId.replace("_", " ")}</div>
          <div className="text-[11px] text-[#41474E]">{isLake ? "Source Glacial Lake" : "Downstream Village"}</div>
        </div>

        <div className="space-y-0.5">
          <div className="text-[10px] text-[#585F66] flex items-center gap-1"><Activity className="w-3 h-3" /> {isLake ? "GLO S1 Area" : "Distance & Drop"}</div>
          <div className="font-mono-tabular font-bold text-[#191C1F]">
            {isLake ? (gloLake?.area_km2 != null ? `${gloLake.area_km2} km²` : "UNKNOWN") : `${selVillage?.distance_km ?? 0} km`}
          </div>
          <div className="text-[11px] text-[#41474E]">
            {isLake ? `Elev ${Math.round(lakeElev)} m` : `-${Math.max(0, Math.round(lakeElev - (selVillage?.elev_m ?? 3000)))} m drop`}
          </div>
        </div>

        <div className="space-y-0.5">
          <div className="text-[10px] text-[#585F66] flex items-center gap-1"><Clock className="w-3 h-3" /> Flood Arrival</div>
          <div className="font-mono-tabular font-bold text-[#191C1F]">
            {isLake ? "Origin (0 min)" : `${selVillage?.earliest_min}–${selVillage?.typical_min} min`}
          </div>
          <div className="text-[10px] font-mono-tabular text-[#9A5B00]">{isLake ? "LAKE SOURCE" : "SIMULATION"}</div>
        </div>

        <div className="space-y-0.5">
          <div className="text-[10px] text-[#585F66] flex items-center gap-1"><Radio className="w-3 h-3" /> Node & Siren</div>
          <div className={`font-bold ${selNode?.siren_active ? "text-[#B31B1B]" : selNode?.fault ? "text-[#585F66]" : "text-[#146C2E]"}`}>
            {isLake ? "Monitor Active" : selNode?.siren_active ? "SIREN ACTIVE" : selNode?.fault ? "UNKNOWN (FAULT)" : "ONLINE · READY"}
          </div>
          <div className="text-[11px] text-[#41474E]">
            {isLake ? "Open-Meteo + DEM" : selNode?.acknowledged ? "Villager ACK OK" : "LoRa IN865 Node"}
          </div>
        </div>
      </div>
    </div>
  );
}
