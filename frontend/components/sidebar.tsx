"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  Terminal, 
  Database, 
  GitMerge, 
  Cpu, 
  Search, 
  AlertTriangle, 
  FlaskConical, 
  Activity 
} from "lucide-react";
import { clsx } from "clsx";

const navigation = [
  { name: "Overview", href: "/", icon: Terminal, active: true },
  { name: "Repository", href: "/repository", icon: Database, active: true },
  { name: "Architecture", href: "/architecture", icon: GitMerge, active: true },
  { name: "Knowledge", href: "/knowledge", icon: Cpu, active: true },
  { name: "Research", href: "/research", icon: Search, active: true },
  { name: "Incidents", href: "/incidents", icon: AlertTriangle, active: true },
  { name: "Debug Lab", href: "/debug-lab", icon: FlaskConical, active: true },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-64 border-r border-cyan-500/10 bg-black/40 backdrop-blur-xl flex flex-col h-screen shrink-0">
      <div className="p-6 border-b border-cyan-500/10 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-400/30 flex items-center justify-center glow-border-cyan">
          <Terminal className="w-4 h-4 text-cyan-400" />
        </div>
        <div>
          <h1 className="font-semibold text-lg text-white font-mono tracking-wider text-shadow-cyan">ARCHAEON</h1>
          <span className="text-[10px] text-cyan-500/70 font-mono block uppercase">Software Archaeologist</span>
        </div>
      </div>

      <nav className="flex-1 px-4 py-6 space-y-1">
        {navigation.map((item) => {
          const Icon = item.icon;
          const isCurrent = pathname === item.href;
          
          if (!item.active) {
            return (
              <div
                key={item.name}
                className="flex items-center justify-between px-4 py-3 text-sm font-medium rounded-lg text-gray-600 cursor-not-allowed select-none group"
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-gray-700" />
                  <span>{item.name}</span>
                </div>
                <span className="text-[9px] px-1.5 py-0.5 rounded border border-gray-800 bg-gray-900/50 font-mono text-gray-600 scale-90">
                  {item.label}
                </span>
              </div>
            );
          }

          return (
            <Link
              key={item.name}
              href={item.href}
              className={clsx(
                "flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-lg transition-all duration-200 font-mono",
                isCurrent
                  ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 glow-border-cyan"
                  : "text-gray-400 hover:text-cyan-300 hover:bg-cyan-500/5 border border-transparent"
              )}
            >
              <Icon className={clsx("w-4 h-4", isCurrent ? "text-cyan-400" : "text-gray-400")} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-cyan-500/10 flex items-center gap-3 bg-cyan-950/5">
        <div className="relative">
          <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping absolute inset-0"></div>
          <div className="w-2.5 h-2.5 rounded-full bg-cyan-500 relative"></div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-mono font-medium text-white truncate">SYSTEM CORE</p>
          <p className="text-[10px] font-mono text-cyan-400/80 truncate">ONLINE</p>
        </div>
      </div>
    </aside>
  );
}
