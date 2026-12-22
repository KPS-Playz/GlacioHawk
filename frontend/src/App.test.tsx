import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const mockOverview = {
  lake_id: "Thame_Tarn",
  state: "WATCH",
  siren_triggered: false,
  escalated_to_authorities: false,
  warning_acknowledged_by: null,
  thresholds: { lake_level_evacuate_m: 2.0, river_level_evacuate_m: 3.0, warning_ack_timeout_sec: 300 },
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

    fireEvent.click(screen.getByRole("button", { name: "Lakes" }));
    expect(screen.getByText("Satellite Change Detection & Gap Check")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Drone" }));
    expect(screen.getByText("Hawk-02 Live Camera")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Alerts/ }));
    expect(screen.getByText(/UNKNOWN \(FAULT\)/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByText("Sensor Thresholds & Escalation Timer (Admin Only)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "User" }));
    expect(screen.getByText("Nearest Safe Place & Walking Route")).toBeInTheDocument();
  });
});
