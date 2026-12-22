import { useState } from "react";
import { Terrain3DView } from "../components/Terrain3DView";

export function DronePage() {
  const [command, setCommand] = useState("Patrol Spillway");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-xl border border-[#C1C7CF]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-base">Hawk-02 Live Camera</h3>
              <span className="px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#0D471E] text-[11px] font-semibold">Normal Link</span>
            </div>
            <span className="font-mono-tabular text-[11px] text-[#41474E]">Tsho Rolpa Spillway · DEMO DATA</span>
          </div>
          <img
            src="/stitch-assets/glaciohawk_drone_image_1.png"
            alt="Hawk-02 Live Aerial View"
            className="w-full h-64 object-cover rounded-lg border border-[#E1E2E6]"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">Battery</div><strong className="text-base">74%</strong></div>
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">Altitude</div><strong className="text-base">4,960 m</strong></div>
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">Signal</div><strong className="text-base">Good · 88%</strong></div>
            <div className="p-2.5 rounded-lg border border-[#E1E2E6] bg-[#F8F9FD]"><div className="text-[#41474E]">Flight Time Left</div><strong className="text-base">22 min</strong></div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base">Patrol Commands</h3>
              <span className="font-mono-tabular text-[10px] text-[#71787F]">DEMO DATA</span>
            </div>
            <p className="text-xs text-[#41474E]">Active route: Tsho Rolpa Spillway loop.</p>
            {["Patrol Spillway", "Inspect Moraine Crest", "Follow River Channel", "Return to Charging Pad"].map((cmd) => (
              <button
                key={cmd}
                onClick={() => setCommand(cmd)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                  command === cmd ? "bg-[#003C5B] text-white border-[#003C5B]" : "bg-white text-[#191C1F] border-[#C1C7CF] hover:bg-[#F3F3F7]"
                }`}
              >
                {cmd}
              </button>
            ))}
          </div>
          <div className="p-2.5 rounded-lg bg-[#F3F3F7] text-[11px] font-mono-tabular space-y-0.5 border border-[#E1E2E6]">
            <div><strong>Airframe:</strong> 750 mm Carbon X-Quad • 4,354.8 g AUW</div>
            <div><strong>TWR:</strong> 3.09:1 (SL) • <span className="text-[#9A5B00]">1.96:1 @ 4,500m MSL</span></div>
            <div><strong>Sensors:</strong> Livox Mid-360 (25–35m AGL) + TF03-100</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { img: "/stitch-assets/glaciohawk_drone_image_1.png", title: "Spillway Gate", time: "14:12 NPT", note: "Outflow channel clear of ice blocks; water flowing fast." },
          { img: "/stitch-assets/glaciohawk_drone_image_2.png", title: "Downstream Valley", time: "13:55 NPT", note: "River banks normal above Beding; no landslide debris." },
          { img: "/stitch-assets/glaciohawk_drone_image_3.png", title: "Moraine Crest", time: "13:20 NPT", note: "No new seepage or slumping observed on west wall." },
        ].map((c) => (
          <div key={c.title} className="bg-white rounded-xl border border-[#C1C7CF]/70 overflow-hidden">
            <img src={c.img} alt={c.title} className="w-full h-36 object-cover" />
            <div className="p-3 text-xs">
              <div className="flex justify-between font-semibold text-sm"><span>{c.title}</span><span className="font-mono-tabular text-[11px] text-[#41474E]">{c.time}</span></div>
              <p className="text-[#41474E] mt-1">{c.note}</p>
            </div>
          </div>
        ))}
      </div>

      <Terrain3DView />
    </div>
  );
}
