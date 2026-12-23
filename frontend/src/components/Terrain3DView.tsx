import { useEffect, useRef, useState } from "react";
import { api } from "../api";

export function Terrain3DView({ lakeId = "Thame_Tarn", lat = 27.858, lon = 86.588 }: { lakeId?: string; lat?: number; lon?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [angle, setAngle] = useState(0.6);
  const [dem, setDem] = useState<{ label: string; size: number; grid: number[][]; min_m?: number; max_m?: number } | null>(null);

  useEffect(() => {
    api.getDemGrid(lat, lon).then(setDem).catch(() => setDem({ label: "UNKNOWN", size: 0, grid: [] }));
  }, [lat, lon]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#F3F3F7";
    ctx.fillRect(0, 0, w, h);

    const grid = dem?.grid && dem.grid.length > 1 ? dem.grid : null;
    if (!grid) {
      ctx.fillStyle = "#585F66";
      ctx.font = "12px Commissioner, sans-serif";
      ctx.fillText("Loading real Copernicus DEM grid...", 20, h / 2);
      return;
    }

    const rows = grid.length;
    const cols = grid[0].length;
    const minZ = dem?.min_m ?? 4500;
    const spanZ = Math.max(10, (dem?.max_m ?? 5200) - minZ);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const project = (gx: number, gy: number) => {
      const nx = gx / (cols - 1) - 0.5;
      const ny = gy / (rows - 1) - 0.5;
      const zNorm = (grid[gy][gx] - minZ) / spanZ;
      const rx = nx * cosA - ny * sinA;
      const ry = nx * sinA + ny * cosA;
      return {
        x: w / 2 + rx * 280,
        y: h * 0.72 + ry * 110 - zNorm * 105,
        zNorm,
      };
    };

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const p1 = project(c, r);
        const p2 = project(c + 1, r);
        const p3 = project(c, r + 1);
        ctx.strokeStyle = p1.zNorm < 0.25 ? "#003C5B" : "#4D6171";
        ctx.lineWidth = p1.zNorm < 0.25 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.stroke();
      }
    }
  }, [angle, dem]);

  return (
    <div className="bg-white rounded-xl border border-[#C1C7CF]/70 p-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold text-[#003C5B]">3D Copernicus DEM Terrain ({lakeId.replace("_", " ")})</h3>
            <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#E6F4EA] text-[#0D471E]">
              {dem?.label || "LOADING"}
            </span>
          </div>
          <p className="text-xs text-[#41474E]">
            {dem?.min_m != null ? `Elevation ${dem.min_m}–${dem.max_m} m` : "Fetching elevation"} • Drone cannot see inside dam; LiDAR does not give water depth.
          </p>
        </div>
        <input
          type="range"
          min="0"
          max="3.14"
          step="0.05"
          value={angle}
          onChange={(e) => setAngle(parseFloat(e.target.value))}
          aria-label="Rotate 3D terrain"
          className="w-28 accent-[#003C5B]"
        />
      </div>
      <canvas ref={canvasRef} width={480} height={220} className="w-full h-48 rounded-lg border border-[#E1E2E6]" />
    </div>
  );
}
