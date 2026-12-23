import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const mockOverview = {
  lake_id: "Thame_Tarn",
  state: "WATCH",
  siren_triggered: false,
  escalated_to_authorities: false,
  warning_acknowledged_by: null,
  thresholds: { lake_level_evacuate_m: 2.0, river_level_evacuate_m: 3.0, warning_ack_timeout_sec: 300, rain_7d_mm: 60, lake_rise_m: 2.0, river_rise_m: 3.0 },
  basin_order: ["Thame_Tarn", "Thame_Village"],
  village_nodes: [{ node_id: "Thame_Village", last_heartbeat_ts: 100, siren_active: false, acknowledged: false, fault: true }],
  arrival_estimates: {
    label: "SIMULATION",
    villages: [{ village: "Thame_Village", distance_km: 7.96, earliest_min: 3.4, typical_min: 4.5 }],
  },
};

describe("GlacioHawk Full Stitch UI", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(
              url.includes("/overview")
                ? mockOverview
                : url.includes("/audit")
                ? { audit: [] }
                : url.includes("/automation")
                ? { last_run: null }
                : url.includes("/v1/alerts")
                ? { items: [], fsm_state: "GREEN" }
                : url.includes("/v1/lakes")
                ? { label: "BASIN_REGISTRY", items: [{ lake_id: "Thame_Tarn", basin: "Dudh Koshi", lat: 27.858, lon: 86.588, elev_m: 4855, area_status: "UNKNOWN", level_status: "UNKNOWN" }] }
                : { reports: [] }
            ),
        })
      )
    );
  });

  it("renders all Stitch tabs (Overview, Lakes, Drone, Alerts, Settings) and Role Views", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByText("WATCH")).toBeInTheDocument());
    expect(screen.getByText("Hold 2 s: Emergency Alert")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Lakes" })[0]);
    expect(screen.getByText("Satellite Change Detection & Gap Check")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Drone" })[0]);
    expect(screen.getByText(/Hawk-02 Telemetry & Feed/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Alerts/ })[0]);
    expect(screen.getByText(/UNKNOWN \(FAULT\)/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Settings" })[0]);
    expect(screen.getByText("Sensor Thresholds & IN865 Radio (Admin Only)")).toBeInTheDocument();
    expect(screen.getByText("Presentation Mode (Mock / Demo Data)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "User" }));
    expect(screen.getByText("Nearest Safe Place & Walking Route")).toBeInTheDocument();
  });
});
