import { useState } from "react";
import { PhoneCall } from "lucide-react";
import { api, type ClimateSnapshot, type FieldReport, type OverviewData } from "../api";

const SAFE_PLACES: Record<string, { place: string; walk: string; steps: string[] }> = {
  Thame_Village: {
    place: "Thame Monastery Ridge (Higher Ground)",
    walk: "10 min walk uphill • Above Thame Khola",
    steps: ["Move uphill away from Thame Khola.", "Climb past the mani wall to the monastery courtyard.", "Wait at higher ground until wardens confirm all clear."],
  },
  Namche_Confluence: {
    place: "Namche Bazaar Upper Ridge",
    walk: "14 min walk uphill • Above Dudh Koshi confluence",
    steps: ["Leave the confluence bridge immediately.", "Climb the stone steps toward Namche Bazar.", "Wait above the main trail."],
  },
  Jorsalle: {
    place: "Jorsalle Checkpost Hilltop",
    walk: "8 min walk uphill • East bank",
    steps: ["Cross away from river bank.", "Climb to the checkpost ridge.", "Wait for siren all-clear."],
  },
  Phakding: {
    place: "Phakding Upper Monastery Trail",
    walk: "10 min walk uphill • Above valley floor",
    steps: ["Move uphill away from the suspension bridge.", "Follow the upper monastery path.", "Wait at higher ground."],
  },
  Lukla_Valley: {
    place: "Lukla Airport Ridge (Higher Ground)",
    walk: "15 min walk uphill • Well above river",
    steps: ["Move uphill toward Lukla ridge.", "Keep clear of low river terraces.", "Wait for local authority update."],
  },
};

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

  const safe = SAFE_PLACES[village] || SAFE_PLACES.Thame_Village;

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
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-[#C1C7CF]/70 px-4 py-2.5">
        <span className="text-xs font-semibold text-[#003C5B]">
          {lang === "EN" ? "Villager Safety View — Sirens & SMS work without this app" : "गाउँले सुरक्षा दृश्य — साइरन र SMS एप बिना नै चल्छ"}
        </span>
        <div className="flex items-center gap-2">
          <select value={village} onChange={(e) => setVillage(e.target.value)} aria-label="My Village" className="rounded-lg border border-[#C1C7CF] px-2.5 py-1 text-xs bg-[#F8F9FD]">
            {overview.arrival_estimates.villages.map((v) => (
              <option key={v.village} value={v.village}>{v.village}</option>
            ))}
          </select>
          <button onClick={() => setLang(lang === "EN" ? "NE" : "EN")} className="px-3 py-1 rounded-lg bg-[#EDEEF1] text-xs font-semibold text-[#003C5B]">
            {lang === "EN" ? "नेपाली / English" : "English / नेपाली"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-[#003C5B]">{lang === "EN" ? "Nearest Safe Place & Walking Route" : "नजिकको सुरक्षित स्थान र हिँड्ने बाटो"}</h3>
            <span className="text-xs font-mono-tabular px-2 py-0.5 rounded bg-[#FEF3C7] text-[#663C00]">{overview.arrival_estimates.label}</span>
          </div>
          <div className="p-3 rounded-lg bg-[#E6F4EA] border border-[#146C2E]/30">
            <div className="font-display font-bold text-base text-[#0D471E]">{safe.place}</div>
            <div className="text-xs text-[#0D471E]">{safe.walk}</div>
          </div>
          <ol className="list-decimal list-inside text-xs space-y-1 text-[#2B3137] bg-[#F3F3F7] p-3 rounded-lg">
            {safe.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <div className="divide-y divide-[#EDEEF1] text-xs">
            {overview.arrival_estimates.villages.map((v) => (
              <div key={v.village} className="py-1.5 flex justify-between">
                <span className={v.village === village ? "font-bold text-[#003C5B]" : "font-medium"}>{v.village}</span>
                <span className="font-mono-tabular text-[#003C5B]">{v.earliest_min}–{v.typical_min} min</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-2">
            <h3 className="font-display font-semibold text-[#003C5B]">Emergency Phone Numbers</h3>
            <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
              {[["Police", "100"], ["Fire", "101"], ["Ambulance", "102"]].map(([lbl, num]) => (
                <div key={lbl} className="p-2.5 rounded-lg bg-[#FEE2E2] text-[#7F1D1D] flex items-center justify-center gap-1">
                  <PhoneCall className="w-3.5 h-3.5" /> {lbl} · {num}
                </div>
              ))}
            </div>
            {climate && climate.current_temp_c !== null && (
              <div className="text-xs font-mono-tabular text-[#41474E] pt-1">
                Weather ({climate.data_label}): {climate.current_temp_c}°C • Precip {climate.current_precip_mm} mm
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-2">
            <h3 className="font-display font-semibold text-[#003C5B]">{lang === "EN" ? "Report What I See" : "देखेको कुरा रिपोर्ट गर्नुहोस्"}</h3>
            <form onSubmit={submit} className="space-y-2">
              <textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Describe muddy water, rising river, or rockfall..." rows={2} className="w-full rounded-lg border p-2 text-xs bg-[#F8F9FD]" />
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#003C5B] text-white text-xs font-semibold">Submit Field Report</button>
              {sent && <span className="ml-2 text-xs text-[#146C2E]">Logged.</span>}
            </form>
            <div className="text-xs space-y-1 max-h-24 overflow-y-auto pt-1 border-t">
              {reports.map((r) => <div key={r.id}><strong>{r.village}:</strong> {r.observation}</div>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
