"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Repository, WebcmdStatus, WorkflowItem } from "@/lib/api";
import { PageHeader, RepoPicker, EmptyState } from "@/components/page-header";
import { Dot } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { CornerDownLeft, RotateCw } from "lucide-react";

type Tab = "stdout" | "stderr" | "json";

export default function WebcmdShell() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [status, setStatus] = useState<WebcmdStatus | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [argsInput, setArgsInput] = useState("web fetch --url https://news.ycombinator.com/news -f json");
  const [goalInput, setGoalInput] = useState("Scan Hacker News front page");
  const [executing, setExecuting] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [parsedJson, setParsedJson] = useState<unknown>(null);
  const [tab, setTab] = useState<Tab>("stdout");

  const loadWebcmd = useCallback(async (repoId: number) => {
    setLoading(true);
    try {
      const [s, w] = await Promise.all([api.getWebcmdStatus(repoId), api.getWebcmdWorkflows(repoId)]);
      setStatus(s);
      setWorkflows(w);
    } catch {
      setStatus(null);
      setWorkflows([]);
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
    if (selectedRepoId !== null) loadWebcmd(selectedRepoId);
  }, [selectedRepoId, loadWebcmd]);

  async function run() {
    if (selectedRepoId === null) return;
    setExecuting(true);
    setStdout("");
    setStderr("");
    setExitCode(null);
    setParsedJson(null);
    try {
      const res = await api.runWebcmd(selectedRepoId, argsInput.trim().split(/\s+/).filter(Boolean), goalInput);
      setStdout(res.stdout ?? "");
      setStderr(res.stderr ?? "");
      setExitCode(res.exit_code);
      setParsedJson(res.parsed_json ?? null);
      setTab(res.parsed_json ? "json" : res.stderr ? "stderr" : "stdout");
      setWorkflows(await api.getWebcmdWorkflows(selectedRepoId));
    } catch (err) {
      setStderr(err instanceof Error ? err.message : "Execution failed");
      setExitCode(-1);
      setTab("stderr");
    } finally {
      setExecuting(false);
    }
  }

  const body =
    tab === "stdout"
      ? stdout || "Waiting for a command."
      : tab === "stderr"
        ? stderr || "No errors."
        : parsedJson
          ? JSON.stringify(parsedJson, null, 2)
          : "No structured payload returned.";

  return (
    <div className="animate-fade">
      <PageHeader
        eyebrow="Stage 07 / Shell"
        title="Webcmd executor"
        lede="Arguments are passed as an array, never a shell string, so nothing gets interpolated into a subshell. Verified command sequences are kept as reusable workflows."
        actions={<RepoPicker repositories={repositories} value={selectedRepoId} onChange={setSelectedRepoId} />}
      />

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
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
          {/* environment readout */}
          <section className="grid gap-x-10 gap-y-6 border-y border-rule py-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="label">Bridge</div>
              <div className="mt-2 flex items-center gap-2">
                <Dot tone={status.installed ? "patina" : "crimson"} live={status.installed} />
                <span className="font-display text-lg font-bold">{status.installed ? "Active" : "Missing"}</span>
              </div>
            </div>
            <div className="lg:border-l lg:border-rule lg:pl-6">
              <div className="label">CLI version</div>
              <div className="mt-2 font-display text-lg font-bold tnum">{status.version || "unknown"}</div>
            </div>
            <div className="lg:border-l lg:border-rule lg:pl-6">
              <div className="label">Site adapters</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(status.adapters ?? []).map((a) => (
                  <span key={a} className="tag">
                    {a}
                  </span>
                ))}
              </div>
            </div>
            <div className="lg:border-l lg:border-rule lg:pl-6">
              <div className="label">Stored workflows</div>
              <div className="mt-2 font-display text-lg font-bold tnum">{workflows.length}</div>
            </div>
          </section>

          <div className="mt-10 grid gap-8 lg:grid-cols-[320px_1fr]">
            {/* catalogue + memory */}
            <aside className="space-y-10">
              <div>
                <div className="label pb-3">Command catalogue</div>
                <dl className="border-t border-rule">
                  {Object.entries(status.commands ?? {}).map(([surface, cmds]) => (
                    <div key={surface} className="border-b border-rule py-3">
                      <dt className="font-mono text-xs font-medium text-ink">{surface}</dt>
                      <dd className="mt-1 font-mono text-xs leading-relaxed text-ink-mute">{cmds.join("  \u00B7  ")}</dd>
                    </div>
                  ))}
                  {(status.external_clis ?? []).length > 0 && (
                    <div className="border-b border-rule py-3">
                      <dt className="font-mono text-xs font-medium text-ink">external</dt>
                      <dd className="mt-1 font-mono text-xs leading-relaxed text-ink-mute">{status.external_clis.join("  \u00B7  ")}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div>
                <div className="label pb-3">Verified workflows</div>
                {workflows.length === 0 ? (
                  <p className="border-t border-rule pt-4 text-sm text-ink-faint">
                    Nothing memorised yet. A command that exits clean becomes reusable.
                  </p>
                ) : (
                  <ul className="border-t border-rule">
                    {workflows.map((wf) => (
                      <li key={wf.workflow_id} className="border-b border-rule py-3.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-2xs text-ink-faint">wf-{wf.workflow_id.slice(-8)}</span>
                          <span className="font-mono text-2xs uppercase tracking-[0.08em] text-patina-deep">verified</span>
                        </div>
                        <p className="mt-1 text-sm text-ink-soft">{wf.goal}</p>
                        <button
                          onClick={() => {
                            setArgsInput(wf.command.join(" "));
                            setGoalInput(wf.goal);
                          }}
                          className="mt-1.5 truncate font-mono text-2xs text-clay-deep underline-offset-4 hover:underline"
                          title="Load into the executor"
                        >
                          webcmd {wf.command.join(" ")}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>

            {/* executor */}
            <section className="min-w-0">
              <div className="rounded-lg border border-rule bg-paper-raised p-6">
                <div className="grid gap-5 md:grid-cols-2">
                  <label className="block">
                    <span className="label">Arguments</span>
                    <div className="mt-2 flex items-center rounded border border-rule-strong bg-paper-raised transition-[border-color,box-shadow] duration-150 focus-within:border-clay focus-within:shadow-ring">
                      <span className="pl-3 font-mono text-xs text-clay-deep">webcmd</span>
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
                    <span className="label">Research goal</span>
                    <input className="field mt-2" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
                  </label>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-ink-mute">
                    Split into {argsInput.trim().split(/\s+/).filter(Boolean).length} tokens before execution.
                  </p>
                  <button onClick={run} disabled={executing || selectedRepoId === null} className="btn btn-ink">
                    {executing ? <RotateCw className="h-3.5 w-3.5 animate-spin" /> : <CornerDownLeft className="h-3.5 w-3.5" />}
                    {executing ? "Running" : "Execute"}
                  </button>
                </div>
              </div>

              <div className="terminal mt-6">
                <div className="flex items-center border-b" style={{ borderColor: "oklch(34% 0.014 58)" }}>
                  {(["stdout", "stderr", "json"] as Tab[]).map((t) => (
                    <button key={t} onClick={() => setTab(t)} data-active={tab === t} className="terminal-tab">
                      {t}
                    </button>
                  ))}
                  {exitCode !== null && (
                    <span className="ml-auto pr-4 font-mono text-2xs tnum" style={{ color: "oklch(62% 0.014 58)" }}>
                      exit{" "}
                      <span style={{ color: exitCode === 0 ? "oklch(78% 0.09 165)" : "oklch(72% 0.12 22)" }}>{exitCode}</span>
                    </span>
                  )}
                </div>
                <div className={cn("terminal-body h-80 whitespace-pre-wrap")}>
                  {executing ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-1.5 animate-breathe bg-clay" />
                      executing
                    </span>
                  ) : (
                    body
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
