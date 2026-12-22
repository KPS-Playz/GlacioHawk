import { Bell, CheckCircle2, HelpCircle, LayoutDashboard, Mountain, Plane, Settings, ShieldAlert, AlertTriangle, Waves } from "lucide-react";
import type { Role } from "../api";

export type NavTab = "Overview" | "Lakes" | "Drone" | "Alerts" | "Settings";

interface Props {
  role: Role;
  onRoleChange: (r: Role) => void;
  tab: NavTab;
  onTabChange: (t: NavTab) => void;
  wsLive: boolean;
  openAlertsCount: number;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard; roles: Role[] }[] = [
  { id: "Overview", label: "Overview", icon: LayoutDashboard, roles: ["Admin", "Service"] },
  { id: "Lakes", label: "Lakes", icon: Waves, roles: ["Admin", "Service"] },
  { id: "Drone", label: "Drone", icon: Plane, roles: ["Admin", "Service"] },
  { id: "Alerts", label: "Alerts", icon: Bell, roles: ["Admin", "Service"] },
  { id: "Settings", label: "Settings", icon: Settings, roles: ["Admin"] },
];

export function Sidebar({ role, onRoleChange, tab, onTabChange, wsLive, openAlertsCount }: Props) {
  return (
    <aside className="w-full md:w-60 bg-white border-r border-[#C1C7CF]/60 flex flex-col justify-between shrink-0 p-4">
      <div className="space-y-5">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-8 h-8 rounded-lg bg-[#003C5B] text-white flex items-center justify-center shrink-0">
            <Mountain className="w-4 h-4" />
          </div>
          <div>
            <div className="font-display font-bold text-base text-[#191C1F] leading-tight">GlacioHawk</div>
            <div className="text-[11px] text-[#41474E]">
              {role === "Service" ? "Backup Operator" : "Flood Early Warning"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 bg-[#EDEEF1] p-1 rounded-lg">
          {(["Admin", "Service", "User"] as Role[]).map((r) => (
            <button
              key={r}
              onClick={() => onRoleChange(r)}
              className={`py-1 rounded-md text-[11px] font-semibold transition-colors ${
                role === r ? "bg-[#003C5B] text-white" : "text-[#41474E] hover:bg-white/70"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <nav className="space-y-1" aria-label="Main Navigation">
          {NAV_ITEMS.filter((n) => n.roles.includes(role)).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active ? "bg-[#003C5B] text-white" : "text-[#41474E] hover:bg-[#F3F3F7]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {item.id === "Alerts" && openAlertsCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#9A5B00] text-white">
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 mt-4 border-t border-[#E1E2E6] space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[#41474E]">Stream</span>
          <span className={`font-mono-tabular px-1.5 py-0.5 rounded text-[10px] font-semibold ${wsLive ? "bg-[#E6F4EA] text-[#0D471E]" : "bg-[#E7E8EC] text-[#2B3137]"}`}>
            {wsLive ? "WS LIVE" : "WS UNKNOWN"}
          </span>
        </div>
        <div className="text-[11px] text-[#41474E] space-y-1.5">
          <div className="font-semibold text-[#191C1F]">Status Key</div>
          <div className="grid grid-cols-2 gap-1.5">
            <span className="flex items-center gap-1 text-[#146C2E]"><CheckCircle2 className="w-3.5 h-3.5" /> Normal</span>
            <span className="flex items-center gap-1 text-[#9A5B00]"><AlertTriangle className="w-3.5 h-3.5" /> Warning</span>
            <span className="flex items-center gap-1 text-[#B31B1B]"><ShieldAlert className="w-3.5 h-3.5" /> Danger</span>
            <span className="flex items-center gap-1 text-[#585F66]"><HelpCircle className="w-3.5 h-3.5" /> Unknown</span>
          </div>
          <div className="font-mono-tabular text-[10px] text-[#71787F] pt-1">PROTOTYPE • DEMO & REAL</div>
        </div>
      </div>
    </aside>
  );
}
