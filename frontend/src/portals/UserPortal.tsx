import { useState } from "react";
import { PhoneCall } from "lucide-react";
import { api, type ClimateSnapshot, type FieldReport, type OverviewData } from "../api";

interface Props {
  overview: OverviewData;
  reports: FieldReport[];
  climate: ClimateSnapshot | null;
  onRefresh: () => void;
}

export function UserPortal({ overview, reports, climate, onRefresh }: Props) {
  const [lang, setLang] = useState<"EN" | "NE">("EN");
  const [village, setVillage] = useState("Thame_Village");
  const [obs, setObs] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obs.trim()) return;
    await api.submitReport("villager-1", village, obs.trim());
    setObs("");
    setSent(true);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white rounded-xl border border-[#E7E8EC] px-4 py-2.5">
        <span className="text-xs font-semibold text-[#003C5B]">
          {lang === "EN" ? "Villager Safety View — Sirens & SMS work without this app" : "गाउँले सुरक्षा दृश्य — साइरन र SMS एप बिना नै चल्छ"}
        </span>
        <button
          onClick={() => setLang(lang === "EN" ? "NE" : "EN")}
          className="px-3 py-1 rounded-lg bg-[#EDEEF1] text-xs font-semibold text-[#003C5B]"
        >
          {lang === "EN" ? "नेपाली / English" : "English / नेपाली"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#003C5B]">
              {lang === "EN" ? "Nearest Safe Place & Walking Route" : "नजिकको सुरक्षित स्थान र हिँड्ने बाटो"}
            </h3>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#FEF3C7] text-[#663C00]">
              {overview.arrival_estimates.label}
            </span>
          </div>
          <ol className="list-decimal list-inside text-xs space-y-1 text-[#2B3137] bg-[#F8F9FD] p-3 rounded-lg">
            <li>Walk away from the river toward the North Trail (Higher Ground).</li>
            <li>Climb past the stone prayer wheel to the school courtyard.</li>
            <li>Wait at higher ground until wardens confirm all clear.</li>
          </ol>
          <div className="divide-y divide-[#EDEEF1] text-xs">
            {overview.arrival_estimates.villages.map((v) => (
              <div key={v.village} className="py-1.5 flex justify-between">
                <span className="font-medium">{v.village}</span>
                <span className="font-mono text-[#003C5B]">{v.earliest_min}–{v.typical_min} min</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-2">
            <h3 className="font-semibold text-[#003C5B]">Emergency Phone Numbers</h3>
            <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
              {[["Police", "100"], ["Fire", "101"], ["Ambulance", "102"]].map(([lbl, num]) => (
                <div key={lbl} className="p-2.5 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] flex items-center justify-center gap-1">
                  <PhoneCall className="w-3.5 h-3.5" /> {lbl} · {num}
                </div>
              ))}
            </div>
            {climate && climate.current_temp_c !== null && (
              <div className="text-xs font-mono text-[#585F66] pt-1">
                Weather ({climate.data_label}): {climate.current_temp_c}°C • Precip {climate.current_precip_mm} mm
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm space-y-2">
            <h3 className="font-semibold text-[#003C5B]">{lang === "EN" ? "Report What I See" : "देखेको कुरा रिपोर्ट गर्नुहोस्"}</h3>
            <form onSubmit={submit} className="space-y-2">
              <select value={village} onChange={(e) => setVillage(e.target.value)} aria-label="Village" className="w-full rounded-lg border p-2 text-xs bg-[#F8F9FD]">
                {overview.arrival_estimates.villages.map((v) => (
                  <option key={v.village} value={v.village}>{v.village}</option>
                ))}
              </select>
              <textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Describe muddy water, rising river, or rockfall..." rows={2} className="w-full rounded-lg border p-2 text-xs bg-[#F8F9FD]" />
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold">Submit Field Report</button>
              {sent && <span className="ml-2 text-xs text-[#146C2E]">Logged.</span>}
            </form>
            <div className="text-xs space-y-1 max-h-24 overflow-y-auto pt-1 border-t">
              {reports.map((r) => (
                <div key={r.id}><strong>{r.village}:</strong> {r.observation}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
