import { useEffect, useRef, useState } from "react";

export function Terrain3DView() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [angle, setAngle] = useState(0.6);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#EDEEF1";
    ctx.fillRect(0, 0, w, h);

    const rows = 18;
    const cols = 18;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    const project = (gx: number, gy: number) => {
      const nx = gx / cols - 0.5;
      const ny = gy / rows - 0.5;
      // Synthetic moraine dam + glacial lake basin profile (visual demo only)
      const distLake = Math.hypot(nx + 0.15, ny);
      const lakeBasin = distLake < 0.22 ? -0.18 : 0.0;
      const moraineRidge = Math.exp(-((nx - 0.08) ** 2) / 0.01) * 0.22;
      const z = 0.25 * Math.abs(ny) + moraineRidge + lakeBasin;

      const rx = nx * cosA - ny * sinA;
      const ry = nx * sinA + ny * cosA;
      return {
        x: w / 2 + rx * 280,
        y: h * 0.62 + ry * 120 - z * 190,
        isLake: distLake < 0.22,
      };
    };

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const p1 = project(c, r);
        const p2 = project(c + 1, r);
        const p3 = project(c, r + 1);
        ctx.strokeStyle = p1.isLake ? "#003C5B" : "#4D6171";
        ctx.lineWidth = p1.isLake ? 1.5 : 0.9;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.stroke();
      }
    }
  }, [angle]);

  return (
    <div className="bg-white rounded-xl border border-[#E7E8EC] p-4 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="font-semibold text-[#003C5B]">3D UAV Terrain & Moraine Dam Mesh</h3>
          <p className="text-xs text-[#585F66]">DEMO_MESH • Drone cannot see inside dam; LiDAR does not give water depth.</p>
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
      <canvas ref={canvasRef} width={480} height={220} className="w-full h-48 rounded-lg border border-[#E7E8EC]" />
    </div>
  );
}
