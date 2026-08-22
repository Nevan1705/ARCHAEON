"use client";

import { useEffect, useState } from "react";
import { api, Repository } from "@/lib/api";
import { 
  Terminal, 
  Settings, 
  Workflow, 
  Activity,
  Play,
  CheckCircle,
  XCircle,
  FileCode,
  ShieldCheck
} from "lucide-react";

interface WebcmdStatus {
  installed: boolean;
  version: string;
  adapters: string[];
  external_clis: string[];
  commands: Record<string, string[]>;
}

interface WorkflowItem {
  workflow_id: string;
  surface: string;
  goal: string;
  command: string[];
  verification_status: string;
  last_used_at: string;
}

export default function WebcmdExplorer() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  
  const [status, setStatus] = useState<WebcmdStatus | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Terminal states
  const [argsInput, setArgsInput] = useState("web fetch --url https://news.ycombinator.com/news -f json");
  const [goalInput, setGoalInput] = useState("Scan Hacker News top postings");
  const [executing, setExecuting] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [parsedJson, setParsedJson] = useState<any>(null);
  
  const [consoleTab, setConsoleTab] = useState<"stdout" | "stderr" | "json">("stdout");

  useEffect(() => {
    async function loadRepos() {
      try {
        const repos = await api.listRepositories();
        setRepositories(repos);
        if (repos.length > 0) {
          setSelectedRepoId(repos[repos.length - 1].id);
        } else {
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load repositories:", err);
        setLoading(false);
      }
    }
    loadRepos();
  }, []);

  useEffect(() => {
    if (selectedRepoId !== null) {
      loadWebcmdData(selectedRepoId);
    }
  }, [selectedRepoId]);

  async function loadWebcmdData(repoId: number) {
    setLoading(true);
    try {
      // Fetch Webcmd installation details
      const statusRes = await api.getRepositoryEvidence(repoId); // trigger API loads
      
      // Let's call the actual status endpoint:
      const statusData = await fetch(`http://127.0.0.1:8000/repositories/${repoId}/webcmd/status`)
        .then(r => r.json() as Promise<WebcmdStatus>);
      setStatus(statusData);

      // Fetch workflows
      const workflowsData = await fetch(`http://127.0.0.1:8000/repositories/${repoId}/webcmd/workflows`)
        .then(r => r.json() as Promise<WorkflowItem[]>);
      setWorkflows(workflowsData);

    } catch (err) {
      console.error("Failed to load Webcmd data:", err);
    } finally {
      setLoading(false);
    }
  }

  async function runConsoleCommand() {
    if (selectedRepoId === null) return;
    setExecuting(true);
    setStdout("");
    setStderr("");
    setExitCode(null);
    setParsedJson(null);
    
    // Split input args safely
    const commandArgs = argsInput.trim().split(/\s+/);
    
    try {
      const res = await fetch(`http://127.0.0.1:8000/repositories/${selectedRepoId}/webcmd/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          args: commandArgs,
          goal: goalInput
        })
      }).then(r => r.json());
      
      setStdout(res.stdout || "");
      setStderr(res.stderr || "");
      setExitCode(res.exit_code);
      setParsedJson(res.parsed_json);
      
      if (res.parsed_json) {
        setConsoleTab("json");
      } else if (res.stderr) {
        setConsoleTab("stderr");
      } else {
        setConsoleTab("stdout");
      }
      
      // Refresh workflows
      const wfs = await fetch(`http://127.0.0.1:8000/repositories/${selectedRepoId}/webcmd/workflows`)
        .then(r => r.json() as Promise<WorkflowItem[]>);
      setWorkflows(wfs);

    } catch (err: any) {
      setStderr(err.message || "Failed to execute command");
      setExitCode(-1);
      setConsoleTab("stderr");
    } finally {
      setExecuting(false);
    }
  }

  return (
    <div className="space-y-8 animate-fade-in pr-2 h-[calc(100vh-4rem)] flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-cyan-500/10 shrink-0">
        <div>
          <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Debug console</span>
          <h1 className="text-3xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-0.5">Webcmd Explorer</h1>
        </div>

        <div className="flex items-center gap-3">
          <select 
            value={selectedRepoId || ""} 
            onChange={(e) => setSelectedRepoId(Number(e.target.value))}
            className="bg-slate-950/80 border border-cyan-500/30 text-white font-mono text-xs rounded-lg px-3 py-2 outline-none focus:border-cyan-400 focus:glow-border-cyan"
          >
            {repositories.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20 font-mono text-slate-400 text-sm">
          Inspecting Webcmd environment metadata...
        </div>
      ) : !status ? (
        <div className="text-center py-20 glass-panel rounded-xl">
          <XCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
          <h3 className="text-lg font-mono text-white font-semibold">Webcmd Connection Error</h3>
        </div>
      ) : (
        <div className="space-y-8 flex-1 flex flex-col min-h-0">
          {/* Top Status Indicators Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 shrink-0">
            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Bridge Status</span>
                <span className={`text-sm font-bold font-mono ${status.installed ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {status.installed ? "ACTIVE" : "NOT FOUND"}
                </span>
              </div>
              {status.installed ? <CheckCircle className="w-6 h-6 text-emerald-400/30" /> : <XCircle className="w-6 h-6 text-rose-500/30" />}
            </div>

            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">CLI Version</span>
                <span className="text-sm font-bold font-mono text-white">{status.version}</span>
              </div>
              <Settings className="w-6 h-6 text-cyan-500/20" />
            </div>

            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Site Adapters</span>
                <span className="text-sm font-bold font-mono text-white">{status.adapters.join(", ")}</span>
              </div>
              <FileCode className="w-6 h-6 text-cyan-500/20" />
            </div>

            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Workflow Memory</span>
                <span className="text-sm font-bold font-mono text-white">{workflows.length} stored</span>
              </div>
              <Workflow className="w-6 h-6 text-cyan-500/20" />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
            {/* Left Col: Commands & Reusable Workflows */}
            <div className="space-y-6 flex flex-col min-h-0 overflow-y-auto lg:h-[450px]">
              {/* Commands Catalog list */}
              <div className="glass-panel p-4 rounded-xl border-cyan-500/10 space-y-4 shrink-0">
                <h3 className="font-mono text-sm text-white font-semibold flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  <span>CLI Commands Catalog</span>
                </h3>
                <div className="space-y-3 font-mono text-xs">
                  <div>
                    <div className="text-slate-400 font-semibold">Site commands:</div>
                    <div className="pl-3 mt-1 space-y-1 text-slate-300">
                      <div>hackernews: ask, best, jobs, new, read, search, show, top, user</div>
                      <div>web: fetch</div>
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold">External CLI integrations:</div>
                    <div className="pl-3 mt-1 text-slate-300 truncate">
                      {status.external_clis.join(", ")}
                    </div>
                  </div>
                </div>
              </div>

              {/* Reusable Workflows history */}
              <div className="glass-panel p-4 rounded-xl border-cyan-500/10 flex-1 flex flex-col min-h-0 overflow-y-auto">
                <h3 className="font-mono text-sm text-white font-semibold flex items-center gap-2 pb-3 border-b border-cyan-500/5 shrink-0">
                  <Workflow className="w-4 h-4 text-cyan-400" />
                  <span>Reusable Workflows</span>
                </h3>
                <div className="flex-1 overflow-y-auto space-y-3 mt-3 pr-1">
                  {workflows.length === 0 ? (
                    <div className="text-center py-8 text-slate-500 font-mono text-[10px]">
                      No workflows verified in memory yet.
                    </div>
                  ) : (
                    workflows.map((wf, idx) => (
                      <div key={idx} className="p-3 bg-slate-950 border border-slate-900 rounded font-mono text-[10px] space-y-2">
                        <div className="flex justify-between items-center text-slate-400">
                          <span className="font-semibold text-cyan-400">wf-{wf.workflow_id.slice(-8)}</span>
                          <span className="flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Verified
                          </span>
                        </div>
                        <p className="text-slate-300 font-semibold leading-normal">Goal: {wf.goal}</p>
                        <div className="p-1.5 bg-black rounded text-[9px] text-slate-400 truncate">
                          webcmd {wf.command.join(" ")}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Right: Console Terminal Execution panel */}
            <div className="lg:col-span-2 glass-panel p-6 rounded-xl flex flex-col border border-cyan-500/10 min-h-0 lg:h-[450px]">
              <h3 className="font-mono text-sm text-white font-semibold flex items-center gap-2 mb-4 shrink-0">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>Webcmd Shell Executor Console</span>
              </h3>

              {/* Form Input fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 shrink-0">
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-1.5">CLI Arguments (Safe Array)</label>
                  <input
                    type="text"
                    value={argsInput}
                    onChange={(e) => setArgsInput(e.target.value)}
                    className="w-full bg-slate-950/80 border border-cyan-500/20 text-white font-mono text-xs rounded px-3 py-2 outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-1.5">Research Goal Context</label>
                  <input
                    type="text"
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    className="w-full bg-slate-950/80 border border-cyan-500/20 text-white font-mono text-xs rounded px-3 py-2 outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center mb-4 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Execute Prefix:</span>
                  <span className="text-xs font-mono font-bold text-cyan-400">webcmd</span>
                </div>
                <button
                  onClick={runConsoleCommand}
                  disabled={executing || selectedRepoId === null}
                  className="flex items-center gap-1.5 bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-400 font-mono text-xs px-4 py-2 rounded transition-all disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-cyan-400" />
                  {executing ? "Running..." : "Run Command"}
                </button>
              </div>

              {/* Terminal Output screen */}
              <div className="flex-1 bg-black/80 border border-slate-900 rounded overflow-hidden flex flex-col font-mono text-xs min-h-0">
                {/* Tabs */}
                <div className="flex bg-slate-950 border-b border-slate-900 shrink-0">
                  <button
                    onClick={() => setConsoleTab("stdout")}
                    className={`px-4 py-2 border-r border-slate-900 transition-all ${consoleTab === "stdout" ? "bg-slate-900 text-cyan-400" : "text-slate-500"}`}
                  >
                    stdout
                  </button>
                  <button
                    onClick={() => setConsoleTab("stderr")}
                    className={`px-4 py-2 border-r border-slate-900 transition-all ${consoleTab === "stderr" ? "bg-slate-900 text-rose-400" : "text-slate-500"}`}
                  >
                    stderr
                  </button>
                  <button
                    onClick={() => setConsoleTab("json")}
                    className={`px-4 py-2 border-r border-slate-900 transition-all ${consoleTab === "json" ? "bg-slate-900 text-emerald-400" : "text-slate-500"}`}
                  >
                    Parsed JSON
                  </button>
                  {exitCode !== null && (
                    <span className="ml-auto px-4 py-2 text-slate-400 text-[10px]">
                      Exit Code: <span className={exitCode === 0 ? "text-emerald-400" : "text-rose-400"}>{exitCode}</span>
                    </span>
                  )}
                </div>

                {/* Console Log viewer */}
                <div className="flex-1 p-4 overflow-y-auto whitespace-pre leading-relaxed text-slate-300">
                  {consoleTab === "stdout" && (stdout || "[No stdout output]")}
                  {consoleTab === "stderr" && (stderr || "[No stderr output]")}
                  {consoleTab === "json" && (
                    parsedJson ? JSON.stringify(parsedJson, null, 2) : "[No parsed JSON structure available]"
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
