import { useState } from "react";
import { api } from "../api";

const MONITORED_LAKES = [
  { name: "Thame Tarn", basin: "Dudh Koshi (Nepal)", elev: "4,855 m", status: "Active Monitor", label: "REAL_ERA5" },
  { name: "Tsho Rolpa", basin: "Rolwaling Valley", elev: "4,580 m", status: "DEMO DATA", label: "DEMO" },
  { name: "Imja Tsho", basin: "Khumbu Basin", elev: "5,004 m", status: "DEMO DATA", label: "DEMO" },
  { name: "South Lhonak", basin: "Teesta Basin (Sikkim)", elev: "5,200 m", status: "DEMO DATA", label: "DEMO" },
];

export function LakesPage() {
  const [coverage, setCoverage] = useState(20);
  const [area, setArea] = useState("0.55");
  const [source, setSource] = useState<"S1" | "S2">("S2");
  const [result, setResult] = useState<string | null>(null);

  const runEval = async (isGap: boolean) => {
    const res = await api.evalLakeGap(isGap ? null : parseFloat(area), isGap ? 20 : coverage, source);
    setResult(`${res.status}: ${res.reason || "Evaluated against seasonal baseline"}`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {MONITORED_LAKES.map((l) => (
          <div key={l.name} className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm">
            <div className="flex justify-between items-start">
              <div className="font-semibold text-[#003C5B]">{l.name}</div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E7E8EC]">{l.label}</span>
            </div>
            <div className="text-xs text-[#585F66] mt-0.5">{l.basin}</div>
            <div className="text-sm font-mono mt-2">{l.elev}</div>
            <div className="text-xs mt-1 text-[#2B3137]">{l.status}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-3">
        <h3 className="font-semibold text-[#003C5B]">Satellite Change Detection & Gap Check</h3>
        <p className="text-xs text-[#585F66]">
          Requires 2 observations or a second source before raising alert level. Cloud/radar gaps (&lt;70% coverage) always return UNKNOWN.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span>Source</span>
            <select value={source} onChange={(e) => setSource(e.target.value as "S1" | "S2")} className="w-full p-2 rounded border bg-[#F8F9FD]">
              <option value="S1">Sentinel-1 (SAR)</option>
              <option value="S2">Sentinel-2 (Optical)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span>Observed Area (km²)</span>
            <input value={area} onChange={(e) => setArea(e.target.value)} className="w-full p-2 rounded border bg-[#F8F9FD]" />
          </label>
          <label className="space-y-1">
            <span>Valid Coverage (%)</span>
            <input type="number" value={coverage} onChange={(e) => setCoverage(Number(e.target.value))} className="w-full p-2 rounded border bg-[#F8F9FD]" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => runEval(false)} className="px-3 py-2 rounded-lg bg-[#003C5B] text-white text-xs font-medium">
            Evaluate Satellite Observation
          </button>
          <button onClick={() => runEval(true)} className="px-3 py-2 rounded-lg bg-[#EDEEF1] text-[#191C1F] text-xs font-medium border border-[#585F66]/30">
            Simulate Monsoon Cloud Gap (20%)
          </button>
        </div>
        {result && <div className="text-xs font-mono p-2.5 rounded bg-[#E7E8EC] text-[#2B3137]">{result}</div>}
      </div>
    </div>
  );
}
