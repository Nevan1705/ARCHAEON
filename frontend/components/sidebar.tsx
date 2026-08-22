"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Dot } from "@/components/ui/status-pill";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

/**
 * Numbered index rail. No icon grid, no glow, no side stripes: the active
 * item is marked by a filled clay square and full ink weight.
 */
type NavItem = { index: string; name: string; href: string; note: string };

const SECTIONS: { group: string; items: NavItem[] }[] = [
  {
    group: "Excavate",
    items: [
      { index: "01", name: "Command", href: "/", note: "Pipeline overview" },
      { index: "02", name: "Repository", href: "/repository", note: "Ingest and index" },
      { index: "03", name: "Architecture", href: "/architecture", note: "Component graph" },
    ],
  },
  {
    group: "Interpret",
    items: [
      { index: "04", name: "Knowledge", href: "/knowledge", note: "Persistent store" },
      { index: "05", name: "Research", href: "/research", note: "Gap resolution" },
    ],
  },
  {
    group: "Repair",
    items: [
      { index: "06", name: "Incidents", href: "/incidents", note: "Debug lifecycle" },
      { index: "07", name: "Shell", href: "/debug-lab", note: "Webcmd executor" },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        "relative z-[var(--z-rail)] flex h-screen shrink-0 flex-col border-r border-rule bg-paper-raised",
        "transition-[width] duration-300 ease-out-quart",
        collapsed ? "w-[74px]" : "w-[248px]",
      )}
    >
      <div className="flex h-[76px] items-center gap-3 border-b border-rule px-5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-sm bg-ink">
          <span className="block h-3 w-3 rotate-45 border-[1.5px] border-paper-raised" />
        </span>
        {!collapsed && (
          <div className="min-w-0 animate-fade">
            <div className="font-display text-base font-extrabold tracking-tight">Archaeon</div>
            <div className="label">Software archaeology</div>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-6">
        {SECTIONS.map((section, si) => (
          <div key={section.group} className={cn(si > 0 && "mt-7")}>
            {!collapsed && <div className="eyebrow px-5 pb-2.5">{section.group}</div>}
            <ul>
              {section.items.map((item) => {
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.name : undefined}
                      className={cn(
                        "group flex items-center gap-3 px-5 py-2.5 transition-colors duration-150 ease-out-quart",
                        active ? "bg-paper-sunk" : "hover:bg-paper-sunk/60",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-5 w-5 shrink-0 place-items-center rounded-xs font-mono text-[10px] tnum transition-colors duration-150",
                          active
                            ? "bg-clay text-paper-raised"
                            : "bg-paper-deep text-ink-mute group-hover:bg-rule-strong group-hover:text-ink-soft",
                        )}
                      >
                        {item.index}
                      </span>
                      {!collapsed && (
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              "block truncate text-sm transition-colors duration-150",
                              active ? "font-semibold text-ink" : "text-ink-soft group-hover:text-ink",
                            )}
                          >
                            {item.name}
                          </span>
                          <span className="block truncate text-xs text-ink-faint">{item.note}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-rule p-4">
        <div className="flex items-center gap-2.5">
          <Dot tone="patina" live />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-ink">Core online</div>
              <div className="truncate font-mono text-2xs text-ink-faint">127.0.0.1:8000</div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            className="btn btn-quiet h-8 w-8 shrink-0 rounded-sm px-0"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
