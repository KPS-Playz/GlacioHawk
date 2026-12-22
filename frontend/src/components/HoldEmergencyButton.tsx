import { useEffect, useRef, useState } from "react";
import { Siren } from "lucide-react";

export function HoldEmergencyButton({ onTrigger, disabled }: { onTrigger: () => void; disabled?: boolean }) {
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);

  const startHold = () => {
    if (disabled) return;
    const start = Date.now();
    timerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / 2000) * 100);
      setProgress(pct);
      if (pct >= 100) {
        stopHold();
        onTrigger();
      }
    }, 50);
  };

  const stopHold = () => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setProgress(0);
  };

  useEffect(() => () => stopHold(), []);

  return (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={startHold}
      onMouseUp={stopHold}
      onMouseLeave={stopHold}
      onTouchStart={startHold}
      onTouchEnd={stopHold}
      className="relative overflow-hidden rounded-lg bg-[#B31B1B] text-white font-semibold px-4 py-2.5 text-sm flex items-center gap-2 shadow hover:bg-[#93000A] disabled:opacity-50 select-none"
    >
      <span
        className="absolute inset-y-0 left-0 bg-black/25 transition-none"
        style={{ width: `${progress}%` }}
      />
      <Siren className="w-4 h-4 relative z-10" />
      <span className="relative z-10">Hold 2 s: Emergency Alert</span>
    </button>
  );
}
