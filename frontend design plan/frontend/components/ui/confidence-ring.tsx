import { cn } from "@/lib/utils";

/** SVG arc meter. Reads faster than a percentage in a coloured chip. */
export function ConfidenceRing({
  value,
  size = 62,
  label,
}: {
  value: number;
  size?: number;
  label?: string;
}) {
  const v = Math.max(0, Math.min(1, value || 0));
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone = v >= 0.8 ? "oklch(53% 0.085 178)" : v >= 0.5 ? "oklch(66% 0.135 76)" : "oklch(48% 0.17 20)";

  return (
    <div className="flex items-center gap-3">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="oklch(88% 0.010 65)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 0.7s cubic-bezier(0.16,1,0.3,1)" }}
        />
      </svg>
      <div className="leading-tight">
        <div className={cn("font-display text-lg font-bold tnum")}>{Math.round(v * 100)}%</div>
        {label && <div className="label mt-0.5">{label}</div>}
      </div>
    </div>
  );
}
