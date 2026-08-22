import { cn } from "@/lib/utils";

export type Phase = "COMPLETE" | "IN_PROGRESS" | "PENDING" | "FAILED";

const MAP: Record<Phase, { cls: string; label: string; glyph: string }> = {
  COMPLETE: { cls: "pill-done", label: "Complete", glyph: "\u25CF" },
  IN_PROGRESS: { cls: "pill-live", label: "Running", glyph: "\u25D0" },
  PENDING: { cls: "pill-wait", label: "Queued", glyph: "\u25CB" },
  FAILED: { cls: "pill-fail", label: "Failed", glyph: "\u25C6" },
};

export function StatusPill({ phase, className }: { phase: Phase; className?: string }) {
  const s = MAP[phase] ?? MAP.PENDING;
  return (
    <span className={cn("pill", s.cls, className)}>
      <span className={cn("text-[9px] leading-none", phase === "IN_PROGRESS" && "animate-breathe")}>{s.glyph}</span>
      {s.label}
    </span>
  );
}

export function Dot({ tone = "patina", live = false }: { tone?: "patina" | "clay" | "crimson" | "mute"; live?: boolean }) {
  const bg = {
    patina: "bg-patina",
    clay: "bg-clay",
    crimson: "bg-crimson",
    mute: "bg-ink-faint",
  }[tone];
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0">
      {live && <span className={cn("absolute inset-0 rounded-full animate-breathe", bg)} />}
      <span className={cn("relative h-2 w-2 rounded-full", bg)} />
    </span>
  );
}
