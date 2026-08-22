"use client";

import { useEffect, useState } from "react";
import { api, Repository } from "@/lib/api";
import { 
  Server, 
  Layers, 
  Terminal as TermIcon, 
  CheckCircle2, 
  XCircle, 
  HelpCircle,
  Database,
  Code,
  Activity,
  Play
} from "lucide-react";
import Link from "next/link";

interface AgentDisplayStatus {
  name: string;
  status: "COMPLETE" | "IN_PROGRESS" | "PENDING" | "FAILED";
}

export default function Dashboard() {
  const [backendHealthy, setBackendHealthy] = useState<boolean | null>(null);
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  async function loadData() {
    try {
      const health = await api.getHealth();
      setBackendHealthy(health.status === "healthy");
    } catch (err) {
      setBackendHealthy(false);
    }

    try {
      const repos = await api.listRepositories();
      setRepositories(repos);
    } catch (err) {
      console.error("Failed to load repositories:", err);
    }

    try {
      const incs = await fetch("http://127.0.0.1:8000/incidents").then(r => r.json());
      setIncidents(incs);
    } catch (err) {
      console.error("Failed to load incidents:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  // Poll when any repository is analyzing or incident is investigating
  useEffect(() => {
    const isAnalyzing = repositories.some(r => r.status === "analyzing");
    const isIncidentRunning = incidents.some(i => i.status === "investigating" || i.workflow_status === "TESTING");
    let interval: NodeJS.Timeout;
    if (isAnalyzing || isIncidentRunning) {
      interval = setInterval(async () => {
        try {
          const repos = await api.listRepositories();
          setRepositories(repos);
          const incs = await fetch("http://127.0.0.1:8000/incidents").then(r => r.json());
          setIncidents(incs);
        } catch (err) {
          console.error("Polling error:", err);
        }
      }, 1500);
    }
    return () => clearInterval(interval);
  }, [repositories, incidents]);

  const activeRepo = repositories.length > 0 ? repositories[repositories.length - 1] : null;
  const activeInc = incidents.length > 0 ? incidents[incidents.length - 1] : null;

  // Map backend statuses to agents display array
  const agents: AgentDisplayStatus[] = [
    { name: "Repository Scanner", status: activeRepo ? "COMPLETE" : "PENDING" },
    { name: "Repository Explorer", status: (activeRepo?.explorer_status as any) || "PENDING" },
    { name: "Dependency Analyzer", status: (activeRepo?.analyzer_status as any) || "PENDING" },
    { name: "Architecture Mapper", status: (activeRepo?.mapper_status as any) || "PENDING" },
    { name: "Code Intent Agent", status: (activeRepo?.intent_status as any) || "PENDING" },
    { name: "Knowledge Gap Detector", status: activeInc ? "COMPLETE" : "PENDING" },
    { name: "Research Planner", status: activeInc ? "COMPLETE" : "PENDING" },
    { name: "Webcmd Research Agent", status: activeInc?.evidence_collected?.some((e: any) => e.source_type === "WEBCMD") ? "COMPLETE" : (activeInc?.workflow_status === "RESEARCHING" ? "IN_PROGRESS" : "PENDING") },
    { name: "Incident Agent", status: activeInc ? (activeInc.status === "resolved" ? "COMPLETE" : "IN_PROGRESS") : "PENDING" },
    { name: "Hypothesis Agent", status: activeInc?.hypotheses?.length > 0 ? "COMPLETE" : (activeInc?.workflow_status === "DEBUGGING" ? "IN_PROGRESS" : "PENDING") },
    { name: "Root Cause Agent", status: activeInc?.root_cause_state ? "COMPLETE" : (activeInc?.workflow_status === "DEBUGGING" ? "IN_PROGRESS" : "PENDING") },
    { name: "Test Agent", status: activeInc?.test_results ? (activeInc.test_results.status === "PASS" ? "COMPLETE" : "FAILED") : (activeInc?.workflow_status === "TESTING" ? "IN_PROGRESS" : "PENDING") }
  ];

  async function handleAnalyze() {
    if (!activeRepo) return;
    setAnalyzing(true);
    try {
      await api.analyzeRepository(activeRepo.id);
      const repos = await api.listRepositories();
      setRepositories(repos);
    } catch (err) {
      console.error("Failed to start analysis:", err);
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-8 animate-fade-in pr-2">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 border-b border-cyan-500/10">
        <div>
          <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Overview</span>
          <h1 className="text-4xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-1">ARCHAEON</h1>
          <p className="text-slate-400 font-mono text-sm mt-1">Autonomous Software Intelligence</p>
        </div>

        <div className="flex items-center gap-3 px-4 py-2 rounded-lg border border-cyan-500/20 bg-cyan-950/20 glow-border-cyan">
          <div className="relative">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping absolute inset-0"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 relative block"></span>
          </div>
          <span className="text-sm font-mono text-emerald-400 font-semibold tracking-widest uppercase">System Online</span>
        </div>
      </div>

      {/* Grid: Core Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Backend Status Card */}
        <div className="glass-panel glass-panel-hover p-6 rounded-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Server className="w-24 h-24 text-cyan-400" />
          </div>
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-medium text-slate-400 uppercase tracking-wider">Backend Bridge</h3>
            <Server className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-bold tracking-tight">
              {backendHealthy === null ? "CHECKING..." : backendHealthy ? "CONNECTED" : "OFFLINE"}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono">
            {backendHealthy ? "FastAPI core executing on port 8000" : "Cannot reach FastAPI backend server"}
          </p>
        </div>

        {/* Current Repository Card */}
        <div className="glass-panel glass-panel-hover p-6 rounded-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Database className="w-24 h-24 text-cyan-400" />
          </div>
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-medium text-slate-400 uppercase tracking-wider">Current Target</h3>
            <Database className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-4">
            <span className="text-2xl font-mono font-bold tracking-tight truncate block max-w-full">
              {activeRepo ? activeRepo.name : "NONE INGESTED"}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono truncate">
            {activeRepo ? activeRepo.path : "Submit a local directory to begin analysis"}
          </p>
        </div>

        {/* File Count & Langs Card */}
        <div className="glass-panel glass-panel-hover p-6 rounded-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5">
            <Code className="w-24 h-24 text-cyan-400" />
          </div>
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-xs font-medium text-slate-400 uppercase tracking-wider">Indexed Assets</h3>
            <Code className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-4xl font-mono font-bold text-cyan-400">
              {activeRepo ? activeRepo.file_count : 0}
            </span>
            <span className="text-xs text-slate-500 font-mono">files</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-mono">
            {activeRepo ? `${Object.keys(activeRepo.languages).length} languages mapped` : "Zero files parsed"}
          </p>
        </div>
      </div>

      {/* Main Grid: Agent Status & Repository Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Agent Status Center */}
        <div className="glass-panel p-6 rounded-xl space-y-6">
          <div className="flex items-center justify-between border-b border-cyan-500/10 pb-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-cyan-400" />
              <h2 className="font-mono text-lg font-semibold text-white tracking-wider">Agent Intel Matrix</h2>
            </div>
            
            {activeRepo && (
              <button
                onClick={handleAnalyze}
                disabled={analyzing || activeRepo.status === "analyzing"}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 rounded font-mono text-[10px] uppercase tracking-wider transition-all disabled:opacity-50"
              >
                <Play className="w-3 h-3 fill-cyan-400" />
                {activeRepo.status === "analyzing" ? "Analyzing..." : "Run Analysis"}
              </button>
            )}
          </div>

          <div className="space-y-4">
            {agents.map((agent) => (
              <div 
                key={agent.name} 
                className="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-slate-950/40"
              >
                <div className="flex items-center gap-3">
                  <TermIcon className="w-4 h-4 text-slate-500" />
                  <span className="font-mono text-sm text-slate-300">{agent.name}</span>
                </div>
                
                <div className="flex items-center gap-2 font-mono text-[10px] font-semibold">
                  {agent.status === "COMPLETE" && (
                    <>
                      <span className="text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 bg-emerald-500/5">
                        COMPLETE
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    </>
                  )}
                  {agent.status === "IN_PROGRESS" && (
                    <>
                      <span className="text-cyan-400 px-2 py-0.5 rounded border border-cyan-500/20 bg-cyan-500/5 animate-pulse">
                        IN PROGRESS
                      </span>
                      <Activity className="w-4 h-4 text-cyan-400 animate-spin" />
                    </>
                  )}
                  {agent.status === "PENDING" && (
                    <>
                      <span className="text-slate-500 px-2 py-0.5 rounded border border-slate-800 bg-slate-900/50">
                        PENDING
                      </span>
                      <HelpCircle className="w-4 h-4 text-slate-600" />
                    </>
                  )}
                  {agent.status === "FAILED" && (
                    <>
                      <span className="text-rose-400 px-2 py-0.5 rounded border border-rose-500/20 bg-rose-500/5">
                        FAILED
                      </span>
                      <XCircle className="w-4 h-4 text-rose-500" />
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Dynamic Console Summary */}
          {activeRepo && (
            <div className="mt-4 p-4 rounded-lg bg-black/60 border border-slate-900 font-mono text-xs">
              <div className="text-cyan-500 font-bold mb-1">&gt; COMMAND CENTER LOGS:</div>
              <p className="text-slate-300 leading-relaxed">
                {activeRepo.agent_activity_summary || "Scanning complete. Ready for deep architectural mapping."}
              </p>
            </div>
          )}
        </div>

        {/* Right: Ingestion Log/History */}
        <div className="glass-panel p-6 rounded-xl space-y-6">
          <div className="flex items-center justify-between border-b border-cyan-500/10 pb-4">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-cyan-400" />
              <h2 className="font-mono text-lg font-semibold text-white tracking-wider">Ingested Repository Index</h2>
            </div>
            <Link 
              href="/repository" 
              className="text-xs font-mono text-cyan-400 hover:text-cyan-300 hover:underline"
            >
              + Ingest New
            </Link>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-[300px] pr-1">
            {loading ? (
              <div className="text-center py-8 text-slate-500 font-mono text-sm">
                Querying database index...
              </div>
            ) : repositories.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-800 rounded-lg text-slate-500 font-mono text-sm">
                No active repositories discovered.
                <div className="mt-4">
                  <Link 
                    href="/repository" 
                    className="px-4 py-2 rounded border border-cyan-500/20 bg-cyan-500/5 text-cyan-400 text-xs hover:bg-cyan-500/15 transition-all"
                  >
                    Configure Ingestion Path
                  </Link>
                </div>
              </div>
            ) : (
              repositories.map((repo) => (
                <div 
                  key={repo.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-slate-800/80 bg-slate-950/20 hover:border-cyan-500/20 transition-all duration-200"
                >
                  <div className="min-w-0 flex-1 pr-4">
                    <h4 className="font-mono text-sm text-slate-200 font-medium truncate">{repo.name}</h4>
                    <p className="text-[10px] text-slate-500 font-mono truncate mt-0.5">{repo.path}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[10px] text-slate-400 font-mono">
                      {repo.file_count} files
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-medium px-2 py-0.5 rounded border border-emerald-500/20 bg-emerald-500/5">
                      {repo.status.toUpperCase()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
