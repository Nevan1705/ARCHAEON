"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Repository, WebcmdStatus, WorkflowItem, WebcmdExecution } from "@/lib/api";
import { PageHeader, RepoPicker, EmptyState } from "@/components/page-header";
import { Dot } from "@/components/ui/status-pill";
import { cn, clockTime } from "@/lib/utils";
import { Activity, BookOpen, CornerDownLeft, Database, RotateCw } from "lucide-react";

type Tab = "stdout" | "stderr" | "json";
type SidebarTab = "history" | "workflows" | "catalogue";

// All webcmd commands actually sourced and used in this project's backend code
const IDLE_TERMINAL_TEXT = `# Archaeon Backend — Live API Endpoints
# All routes served by this project at http://127.0.0.1:8000

─────────────────────────────────────────────────────────────────
SYSTEM
─────────────────────────────────────────────────────────────────
  GET  /health                          Service health check
  GET  /system/pipeline-overview        Full 12-stage pipeline status

─────────────────────────────────────────────────────────────────
REPOSITORIES
─────────────────────────────────────────────────────────────────
  GET  /repositories                    List all ingested repositories
  POST /repositories                    Ingest a new local repository path
  GET  /repositories/:id                Get repository metadata
  GET  /repositories/:id/tree           File tree (recursive directory structure)
  GET  /repositories/:id/file?path=     AST + signature analysis for a file
  POST /repositories/:id/analyze        Trigger full LLM analysis pipeline

─────────────────────────────────────────────────────────────────
ARCHITECTURE & KNOWLEDGE
─────────────────────────────────────────────────────────────────
  GET  /repositories/:id/architecture   Component graph (nodes + edges)
  GET  /repositories/:id/knowledge      Persistent knowledge store
  GET  /repositories/:id/evidence       All collected evidence records
  GET  /repositories/:id/research       Research gap resolution chain

─────────────────────────────────────────────────────────────────
WEBCMD SHELL
─────────────────────────────────────────────────────────────────
  GET  /repositories/:id/webcmd/status     CLI bridge status + adapters
  GET  /repositories/:id/webcmd/workflows  Verified workflow memory
  GET  /repositories/:id/webcmd/history    Live + past execution log
  POST /repositories/:id/webcmd/run        Execute a webcmd command

─────────────────────────────────────────────────────────────────
INCIDENTS
─────────────────────────────────────────────────────────────────
  GET  /incidents                       List all filed incidents
  POST /incidents                       File a new failure report
  GET  /incidents/:id                   Get incident detail
  POST /incidents/:id/investigate       Start the autonomous debug lifecycle
  POST /incidents/:id/approve-fix       Approve proposed patch plan
  POST /incidents/:id/reject-fix        Reject proposed patch plan

─────────────────────────────────────────────────────────────────
STREAMING
─────────────────────────────────────────────────────────────────
  GET  /workflows/:incident_id/stream   SSE live agent event stream

─────────────────────────────────────────────────────────────────
Docs: http://127.0.0.1:8000/docs
Type a webcmd command above and press Execute to run it.
─────────────────────────────────────────────────────────────────`;

export default function WebcmdShell() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [status, setStatus] = useState<WebcmdStatus | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [history, setHistory] = useState<WebcmdExecution[]>([]);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("history");
  const [loading, setLoading] = useState(true);

  const [argsInput, setArgsInput] = useState("web fetch --url https://stripe.com/docs/webhooks/signatures -f json");
  const [goalInput, setGoalInput] = useState("Retrieve Stripe webhook signature verification docs");
  const [executing, setExecuting] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [parsedJson, setParsedJson] = useState<unknown>(null);
  const [tab, setTab] = useState<Tab>("stdout");
  const [hasRun, setHasRun] = useState(false);

  const loadWebcmd = useCallback(async (repoId: number) => {
    try {
      const [s, w, h] = await Promise.all([
        api.getWebcmdStatus(repoId),
        api.getWebcmdWorkflows(repoId),
        api.getWebcmdHistory(repoId).catch(() => []),
      ]);
      setStatus(s);
      setWorkflows(w);
      setHistory(h);
    } catch {
      setStatus(null);
      setWorkflows([]);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const repos = await api.listRepositories();
        setRepositories(repos);
        if (repos.length) setSelectedRepoId(repos[repos.length - 1].id);
        else setLoading(false);
      } catch {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (selectedRepoId !== null) {
      loadWebcmd(selectedRepoId);
      const timer = setInterval(() => loadWebcmd(selectedRepoId), 2500);
      return () => clearInterval(timer);
    }
  }, [selectedRepoId, loadWebcmd]);

  async function run() {
    if (selectedRepoId === null) return;
    setExecuting(true);
    setStdout("");
    setStderr("");
    setExitCode(null);
    setParsedJson(null);
    setHasRun(false);
    try {
      const res = await api.runWebcmd(selectedRepoId, argsInput.trim().split(/\s+/).filter(Boolean), goalInput);
      setStdout(res.stdout ?? "");
      setStderr(res.stderr ?? "");
      setExitCode(res.exit_code);
      setParsedJson(res.parsed_json ?? null);
      setTab(res.parsed_json ? "json" : res.stderr ? "stderr" : "stdout");
      setHasRun(true);
      await loadWebcmd(selectedRepoId);
    } catch (err) {
      setStderr(err instanceof Error ? err.message : "Execution failed");
      setExitCode(-1);
      setTab("stderr");
      setHasRun(true);
    } finally {
      setExecuting(false);
    }
  }

  function loadCommand(args: string[], goal: string) {
    setArgsInput(args.join(" "));
    setGoalInput(goal);
  }

  const runningCount = history.filter((h) => h.status === "RUNNING").length;

  // Show project command registry when idle, actual output after running
  const terminalBody = executing
    ? null
    : !hasRun
      ? IDLE_TERMINAL_TEXT
      : tab === "stdout"
        ? stdout || "(no output)"
        : tab === "stderr"
          ? stderr || "(no errors)"
          : parsedJson
            ? JSON.stringify(parsedJson, null, 2)
            : "(no structured payload)";

  return (
    <div className="animate-fade">
      <PageHeader
        eyebrow="Stage 07 / Shell"
        title="Webcmd executor"
        lede="Arguments are passed as an array, never a shell string, so nothing gets interpolated into a subshell. Verified command sequences are kept as reusable workflows."
        actions={<RepoPicker repositories={repositories} value={selectedRepoId} onChange={setSelectedRepoId} />}
      />

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <div className="skeleton h-64 rounded-lg" />
          <div className="skeleton h-64 rounded-lg" />
        </div>
      ) : !status ? (
        <div className="plate">
          <EmptyState
            title="Webcmd not reachable"
            body="The backend could not report a Webcmd installation for this repository. Check the CLI is on PATH where the core runs."
            action={
              <button className="btn btn-outline" onClick={() => selectedRepoId !== null && loadWebcmd(selectedRepoId)}>
                <RotateCw className="h-4 w-4" />
                Retry
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* Environment readout */}
          <section className="grid gap-x-10 gap-y-6 border-y border-rule py-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="label">CLI Bridge</div>
              <div className="mt-2 flex items-center gap-2">
                <Dot tone={status.installed ? "patina" : "crimson"} live={status.installed} />
                <span className="font-display text-lg font-bold">{status.installed ? "Active" : "Missing"}</span>
              </div>
            </div>
            <div className="lg:border-l lg:border-rule lg:pl-6">
              <div className="label">CLI Version</div>
              <div className="mt-2 font-display text-lg font-bold tnum">{status.version || "unknown"}</div>
            </div>
            <div className="lg:border-l lg:border-rule lg:pl-6">
              <div className="label">Site Adapters</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(status.adapters ?? []).map((a) => (
                  <span key={a} className="tag">{a}</span>
                ))}
              </div>
            </div>
            <div className="lg:border-l lg:border-rule lg:pl-6">
              <div className="label">Executions / Workflows</div>
              <div className="mt-2 flex items-center gap-2">
                <span className="font-display text-lg font-bold tnum">{history.length}</span>
                {runningCount > 0 && (
                  <span className="pill pill-live flex items-center gap-1 text-2xs">
                    <Dot tone="clay" live /> {runningCount} live
                  </span>
                )}
              </div>
            </div>
          </section>

          <div className="mt-10 grid gap-8 lg:grid-cols-[380px_1fr]">
            {/* Left Column: Tabs */}
            <aside className="space-y-6">
              {/* Tab bar */}
              <div className="flex border-b border-rule">
                <button
                  onClick={() => setSidebarTab("history")}
                  className={cn(
                    "flex items-center gap-1.5 border-b-2 px-3 pb-2 text-xs font-medium transition-colors",
                    sidebarTab === "history" ? "border-clay text-ink font-semibold" : "border-transparent text-ink-mute hover:text-ink-soft",
                  )}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Live Activity ({history.length})
                </button>
                <button
                  onClick={() => setSidebarTab("workflows")}
                  className={cn(
                    "flex items-center gap-1.5 border-b-2 px-3 pb-2 text-xs font-medium transition-colors",
                    sidebarTab === "workflows" ? "border-clay text-ink font-semibold" : "border-transparent text-ink-mute hover:text-ink-soft",
                  )}
                >
                  <Database className="h-3.5 w-3.5" />
                  Workflows ({workflows.length})
                </button>
                <button
                  onClick={() => setSidebarTab("catalogue")}
                  className={cn(
                    "flex items-center gap-1.5 border-b-2 px-3 pb-2 text-xs font-medium transition-colors",
                    sidebarTab === "catalogue" ? "border-clay text-ink font-semibold" : "border-transparent text-ink-mute hover:text-ink-soft",
                  )}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Catalogue
                </button>
              </div>

              {/* Live Activity */}
              {sidebarTab === "history" && (
                <div>
                  <div className="flex items-center justify-between pb-2">
                    <span className="font-mono text-2xs uppercase tracking-[0.08em] text-ink-faint">
                      Project Executions — Live & Recent
                    </span>
                    <button onClick={() => selectedRepoId !== null && loadWebcmd(selectedRepoId)} className="text-2xs text-clay hover:underline">
                      Refresh
                    </button>
                  </div>
                  {history.length === 0 ? (
                    <p className="border-t border-rule pt-4 text-sm text-ink-faint">
                      No commands executed yet. Run a query or trigger an incident investigation.
                    </p>
                  ) : (
                    <ul className="divide-y divide-rule border-t border-b border-rule max-h-[560px] overflow-y-auto">
                      {history.map((item) => (
                        <li key={item.id} className="py-3.5 px-1 transition-colors hover:bg-paper-sunk/40">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Dot
                                tone={item.status === "RUNNING" ? "clay" : item.status === "SUCCESS" ? "patina" : "crimson"}
                                live={item.status === "RUNNING"}
                              />
                              <span className="font-mono text-2xs uppercase tracking-wider font-semibold text-ink-soft">
                                {item.caller || "Shell"}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 font-mono text-2xs text-ink-faint">
                              {item.duration_ms > 0 && <span>{item.duration_ms}ms</span>}
                              <span>·</span>
                              <span>{clockTime(item.started_at)}</span>
                            </div>
                          </div>
                          <p className="mt-1 text-xs text-ink-soft line-clamp-1">{item.goal}</p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <button
                              onClick={() => loadCommand(item.command, item.goal)}
                              className="truncate font-mono text-2xs text-clay-deep underline-offset-4 hover:underline text-left"
                            >
                              webcmd {item.command.join(" ")}
                            </button>
                            <span className={cn("pill text-3xs shrink-0", item.status === "RUNNING" ? "pill-live" : item.status === "SUCCESS" ? "pill-done" : "pill-fail")}>
                              {item.status}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Verified Workflows */}
              {sidebarTab === "workflows" && (
                <div>
                  <div className="font-mono text-2xs uppercase tracking-[0.08em] text-ink-faint pb-2">
                    Verified Agent Workflows
                  </div>
                  {workflows.length === 0 ? (
                    <p className="border-t border-rule pt-4 text-sm text-ink-faint">
                      Nothing memorised yet. Commands that exit 0 are preserved for reuse.
                    </p>
                  ) : (
                    <ul className="divide-y divide-rule border-t border-b border-rule max-h-[560px] overflow-y-auto">
                      {workflows.map((wf) => (
                        <li key={wf.workflow_id} className="py-3.5 px-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono text-2xs text-ink-faint">wf-{wf.workflow_id.slice(-8)}</span>
                            <span className="font-mono text-2xs uppercase tracking-[0.08em] text-patina-deep font-semibold">verified</span>
                          </div>
                          <p className="mt-1 text-sm text-ink-soft">{wf.goal}</p>
                          <button
                            onClick={() => loadCommand(wf.command, wf.goal)}
                            className="mt-1.5 truncate font-mono text-2xs text-clay-deep underline-offset-4 hover:underline block text-left"
                          >
                            webcmd {wf.command.join(" ")}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Catalogue */}
              {sidebarTab === "catalogue" && (
                <div>
                  <div className="font-mono text-2xs uppercase tracking-[0.08em] text-ink-faint pb-2">
                    Available CLI Tools & Adapters
                  </div>
                  <dl className="border-t border-rule">
                    {Object.entries(status.commands ?? {}).map(([surface, cmds]) => (
                      <div key={surface} className="border-b border-rule py-3">
                        <dt className="font-mono text-xs font-semibold text-ink uppercase tracking-wider">{surface}</dt>
                        <dd className="mt-1 font-mono text-xs leading-relaxed text-ink-mute">{cmds.join("  ·  ")}</dd>
                      </div>
                    ))}
                    {(status.external_clis ?? []).length > 0 && (
                      <div className="border-b border-rule py-3">
                        <dt className="font-mono text-xs font-semibold text-ink uppercase tracking-wider">external clis</dt>
                        <dd className="mt-1 font-mono text-xs leading-relaxed text-ink-mute">{status.external_clis.join("  ·  ")}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
            </aside>

            {/* Right Column: Executor + Terminal */}
            <section className="min-w-0">
              {/* Executor Card */}
              <div className="rounded-lg border border-rule bg-paper-raised p-6 shadow-sm">
                <div className="grid gap-5 md:grid-cols-2">
                  <label className="block">
                    <span className="label">Arguments</span>
                    <div className="mt-2 flex items-center rounded border border-rule-strong bg-paper-raised transition-[border-color,box-shadow] duration-150 focus-within:border-clay focus-within:shadow-ring">
                      <span className="pl-3 font-mono text-xs text-clay-deep font-semibold shrink-0">webcmd</span>
                      <input
                        className="h-10 w-full bg-transparent px-2 font-mono text-xs text-ink outline-none"
                        value={argsInput}
                        onChange={(e) => setArgsInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && !executing && run()}
                        spellCheck={false}
                      />
                    </div>
                  </label>
                  <label className="block">
                    <span className="label">Research Goal</span>
                    <input className="field mt-2" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
                  </label>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink-mute">
                    Split into{" "}
                    <span className="font-mono font-medium text-ink">
                      {argsInput.trim().split(/\s+/).filter(Boolean).length}
                    </span>{" "}
                    tokens. No shell interpolation.
                  </p>
                  <button onClick={run} disabled={executing || selectedRepoId === null} className="btn btn-ink">
                    {executing ? <RotateCw className="h-3.5 w-3.5 animate-spin" /> : <CornerDownLeft className="h-3.5 w-3.5" />}
                    {executing ? "Running..." : "Execute"}
                  </button>
                </div>
              </div>

              {/* Terminal */}
              <div className="terminal mt-6">
                <div className="flex items-center border-b" style={{ borderColor: "oklch(34% 0.014 58)" }}>
                  {(["stdout", "stderr", "json"] as Tab[]).map((t) => (
                    <button key={t} onClick={() => { if (hasRun) setTab(t); }} data-active={tab === t && hasRun} className="terminal-tab">
                      {t}
                    </button>
                  ))}
                  {exitCode !== null && hasRun && (
                    <span className="ml-auto pr-4 font-mono text-2xs tnum" style={{ color: "oklch(62% 0.014 58)" }}>
                      exit{" "}
                      <span style={{ color: exitCode === 0 ? "oklch(78% 0.09 165)" : "oklch(72% 0.12 22)" }}>{exitCode}</span>
                    </span>
                  )}
                  {!hasRun && (
                    <span className="ml-auto pr-4 font-mono text-2xs" style={{ color: "oklch(48% 0.014 58)" }}>
                      project registry
                    </span>
                  )}
                </div>
                <div className="terminal-body h-80 whitespace-pre-wrap font-mono text-xs">
                  {executing ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-1.5 animate-breathe bg-clay" />
                      executing...
                    </span>
                  ) : (
                    terminalBody
                  )}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
