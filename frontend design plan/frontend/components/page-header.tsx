import { cn } from "@/lib/utils";

/** Shared page masthead. Eyebrow, display title, one line of purpose, actions. */
export function PageHeader({
  eyebrow,
  title,
  lede,
  actions,
  className,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-6 pb-6", className)}>
      <div className="min-w-0">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="display mt-2 text-2xl">{title}</h1>
        {lede && <p className="measure mt-2 text-sm text-ink-mute">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function RepoPicker({
  repositories,
  value,
  onChange,
}: {
  repositories: { id: number; name: string }[];
  value: number | null;
  onChange: (id: number) => void;
}) {
  if (repositories.length === 0) {
    return <span className="tag">no repository ingested</span>;
  }
  return (
    <label className="flex items-center gap-2">
      <span className="label">Target</span>
      <select className="select" value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))}>
        {repositories.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      {/* a small 3D wireframe marker instead of a lonely icon */}
      <div className="scene-3d mb-7 h-14 w-14">
        <div className="stage-3d h-full w-full animate-core">
          {[0, 90].map((d) => (
            <div
              key={d}
              className="plane absolute inset-0 rounded-sm border-[1.5px] border-rule-strong"
              style={{ transform: `rotateY(${d}deg)` }}
            />
          ))}
          <div className="plane absolute inset-0 rounded-sm border-[1.5px] border-clay/40" style={{ transform: "rotateX(90deg)" }} />
        </div>
      </div>
      <h3 className="font-display text-lg font-bold">{title}</h3>
      <p className="measure mt-2 text-sm text-ink-mute">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="skeleton h-3 w-8" />
          <div className="skeleton h-3 flex-1" style={{ maxWidth: `${70 - i * 8}%` }} />
          <div className="skeleton h-6 w-20 rounded-xs" />
        </div>
      ))}
    </div>
  );
}
