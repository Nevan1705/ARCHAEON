"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, Incident, Repository } from "@/lib/api";
import StrataObject from "@/components/strata-object";
import { Dot, StatusPill, type Phase } from "@/components/ui/status-pill";
import { EmptyState, SkeletonRows } from "@/components/page-header";
import { ArrowUpRight, Play, RotateCw } from "lucide-react";

type AgentRow = { index: string; phase: string; name: string; status: Phase };

export default function CommandCenter() {
  const [bridge, setBridge] = useState<"checking" | "up" | "down">("checking");
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  const refresh = useCallback(async () => {
    const [repos, incs] = await Promise.allSettled([api.listRepositories(), api.listIncidents()]);
    if (repos.status === "fulfilled") setRepositories(repos.value);
    if (incs.status === "fulfilled") setIncidents(incs.value);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const health = await api.getHealth();
        setBridge(health.status === "healthy" ? "up" : "down");
      } catch {
        setBridge("down");
      }
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const activeRepo = repositories.length ? repositories[repositories.length - 1] : null;
  const activeInc = incidents.length ? incidents[incidents.length - 1] : null;

  const busy =
    repositories.some((r) => r.status === "analyzing") ||
    incidents.some((i) => i.status === "investigating" || i.workflow_status === "TESTING");

  // Poll only while something is genuinely in flight.
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, [busy, refresh]);

  const agents: AgentRow[] = useMemo(
    () => [
      { index: "01", phase: "Survey", name: "Repository scanner", status: activeRepo ? "COMPLETE" : "PENDING" },
      { index: "02", phase: "Survey", name: "Repository explorer", status: (activeRepo?.explorer_status as Phase) || "PENDING" },
      { index: "03", phase: "Survey", name: "Dependency analyzer", status: (activeRepo?.analyzer_status as Phase) || "PENDING" },
      { index: "04", phase: "Structure", name: "Architecture mapper", status: (activeRepo?.mapper_status as Phase) || "PENDING" },
      { index: "05", phase: "Structure", name: "Code intent", status: (activeRepo?.intent_status as Phase) || "PENDING" },
      { index: "06", phase: "Research", name: "Knowledge gap detector", status: activeInc ? "COMPLETE" : "PENDING" },
      { index: "07", phase: "Research", name: "Research planner", status: activeInc ? "COMPLETE" : "PENDING" },
      {
        index: "08",
        phase: "Research",
        name: "Webcmd researcher",
        status: activeInc?.evidence_collected?.some((e) => e.source_type === "WEBCMD")
          ? "COMPLETE"
          : activeInc?.workflow_status === "RESEARCHING"
            ? "IN_PROGRESS"
            : "PENDING",
      },
      {
        index: "09",
        phase: "Debug",
        name: "Incident agent",
        status: activeInc ? (activeInc.status === "resolved" ? "COMPLETE" : "IN_PROGRESS") : "PENDING",
      },
      {
        index: "10",
        phase: "Debug",
        name: "Hypothesis agent",
        status: (activeInc?.hypotheses?.length ?? 0) > 0
          ? "COMPLETE"
          : activeInc?.workflow_status === "DEBUGGING"
            ? "IN_PROGRESS"
            : "PENDING",
      },
      {
        index: "11",
        phase: "Debug",
        name: "Root cause agent",
        status: activeInc?.root_cause_state
          ? "COMPLETE"
          : activeInc?.workflow_status === "DEBUGGING"
            ? "IN_PROGRESS"
            : "PENDING",
      },
      {
        index: "12",
        phase: "Debug",
        name: "Test agent",
        status: activeInc?.test_results
          ? activeInc.test_results.status === "PASS"
            ? "COMPLETE"
            : "FAILED"
          : activeInc?.workflow_status === "TESTING"
            ? "IN_PROGRESS"
            : "PENDING",
      },
    ],
    [activeRepo, activeInc],
  );

  const done = agents.filter((a) => a.status === "COMPLETE").length;
  const langs = activeRepo ? Object.entries(activeRepo.languages ?? {}) : [];
  const langTotal = langs.reduce((s, [, n]) => s + n, 0) || 1;
  const tiersDone = [
    Boolean(activeRepo),
    activeRepo?.explorer_status === "COMPLETE",
    activeRepo?.intent_status === "COMPLETE",
    (activeInc?.evidence_collected?.length ?? 0) > 0,
    Boolean(activeInc?.root_cause_state),
  ].filter(Boolean).length;

  async function handleAnalyze() {
    if (!activeRepo) return;
    setAnalyzing(true);
    try {
      await api.analyzeRepository(activeRepo.id);
      await refresh();
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="animate-fade">
      {/* ---------------- Masthead + 3D model ---------------- */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <Dot tone={bridge === "up" ? "patina" : bridge === "down" ? "crimson" : "mute"} live={bridge === "up"} />
            <span className="label">
              {bridge === "checking" ? "Handshaking" : bridge === "up" ? "Bridge connected" : "Bridge unreachable"}
            </span>
          </div>

          <h1 className="display mt-4 text-3xl md:text-4xl">
            Read a codebase
            <br />
            like a dig site.
          </h1>
          <p className="measure mt-5 text-base text-ink-soft">
            Twelve agents work down through the layers: survey the files, map the structure, infer intent, gather
            outside evidence, then prove a root cause before touching a line.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {activeRepo ? (
              <button
                onClick={handleAnalyze}
                disabled={analyzing || activeRepo.status === "analyzing"}
                className="btn btn-primary btn-lg"
              >
                {activeRepo.status === "analyzing" || analyzing ? (
                  <RotateCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {activeRepo.status === "analyzing" ? "Analysis running" : "Run analysis"}
              </button>
            ) : (
              <Link href="/repository" className="btn btn-primary btn-lg">
                Ingest a repository
              </Link>
            )}
            <Link href="/architecture" className="btn btn-outline btn-lg">
              View graph
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <StrataObject activeLayers={Math.max(1, tiersDone)} />
      </section>

      {/* ---------------- Instrument strip: three unequal readouts ---------------- */}
      <section className="mt-14 grid gap-px overflow-hidden rounded-lg border border-rule bg-rule md:grid-cols-[0.8fr_1.3fr_0.9fr]">
        <div className="bg-paper-raised p-6">
          <div className="label">Backend bridge</div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-xl font-bold">
              {bridge === "checking" ? "\u2014" : bridge === "up" ? "Live" : "Down"}
            </span>
          </div>
          <p className="mt-2 text-xs text-ink-mute">
            {bridge === "up" ? "FastAPI core answering on port 8000" : "Start the core, then reload this view"}
          </p>
        </div>

        <div className="bg-paper-raised p-6">
          <div className="label">Current target</div>
          <div className="mt-3 truncate font-display text-xl font-bold">{activeRepo?.name ?? "None ingested"}</div>
          <p className="mt-2 truncate font-mono text-xs text-ink-mute" title={activeRepo?.path}>
            {activeRepo?.path ?? "Point the scanner at a local directory to begin"}
          </p>
        </div>

        <div className="bg-paper-raised p-6">
          <div className="label">Indexed files</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-extrabold tnum leading-none">{activeRepo?.file_count ?? 0}</span>
            <span className="text-xs text-ink-mute">{langs.length} languages</span>
          </div>
          {langs.length > 0 && (
            <div className="mt-4 flex h-1.5 gap-px overflow-hidden rounded-full">
              {langs.slice(0, 6).map(([lang, n], i) => (
                <span
                  key={lang}
                  title={`${lang}: ${n}`}
                  style={{
                    width: `${(n / langTotal) * 100}%`,
                    background: [
                      "oklch(55% 0.155 42)",
                      "oklch(53% 0.085 178)",
                      "oklch(66% 0.135 76)",
                      "oklch(48% 0.125 258)",
                      "oklch(54% 0.014 55)",
                      "oklch(70% 0.012 60)",
                    ][i],
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ---------------- Pipeline ledger ---------------- */}
      <section className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
          <div>
            <div className="eyebrow">Agent pipeline</div>
            <h2 className="display mt-2 text-xl">Twelve stages, one ledger</h2>
          </div>
          <div className="w-full max-w-[220px]">
            <div className="flex items-baseline justify-between">
              <span className="label">Complete</span>
              <span className="font-mono text-sm tnum text-ink">
                {done}
                <span className="text-ink-faint">/12</span>
              </span>
            </div>
            <div className="meter meter-track-patina mt-2">
              <i style={{ width: `${(done / 12) * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="ledger min-w-[560px]">
            <thead>
              <tr>
                <th className="w-10">#</th>
                <th className="w-28">Phase</th>
                <th>Agent</th>
                <th className="w-32 text-right">State</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.index}>
                  <td className="idx">{a.index}</td>
                  <td className="font-mono text-2xs uppercase tracking-[0.1em] text-ink-mute">{a.phase}</td>
                  <td className="font-medium text-ink">{a.name}</td>
                  <td className="text-right">
                    <StatusPill phase={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {activeRepo && (
          <div className="mt-6 rounded-md border border-rule bg-paper-sunk p-5">
            <div className="label">Field notes</div>
            <p className="measure mt-2 font-mono text-xs leading-relaxed text-ink-soft">
              {activeRepo.agent_activity_summary ||
                "Scan complete. Structure indexed and ready for architectural mapping."}
            </p>
          </div>
        )}
      </section>

      {/* ---------------- Repository index ---------------- */}
      <section className="mt-14 pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
          <div>
            <div className="eyebrow">Catalogue</div>
            <h2 className="display mt-2 text-xl">Ingested repositories</h2>
          </div>
          <Link href="/repository" className="btn btn-outline btn-sm">
            Ingest new
          </Link>
        </div>

        {loading ? (
          <SkeletonRows rows={3} />
        ) : repositories.length === 0 ? (
          <div className="plate">
            <EmptyState
              title="Nothing catalogued yet"
              body="Archaeon works on a local directory. Give it a path and it will index the filesystem, then start layering interpretation on top."
              action={
                <Link href="/repository" className="btn btn-primary">
                  Configure ingestion path
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="ledger min-w-[600px]">
              <thead>
                <tr>
                  <th className="w-10">#</th>
                  <th>Repository</th>
                  <th className="w-24 text-right">Files</th>
                  <th className="w-28 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {repositories.map((repo, i) => (
                  <tr key={repo.id}>
                    <td className="idx">{String(i + 1).padStart(2, "0")}</td>
                    <td>
                      <div className="font-medium text-ink">{repo.name}</div>
                      <div className="truncate font-mono text-xs text-ink-faint" title={repo.path}>
                        {repo.path}
                      </div>
                    </td>
                    <td className="text-right font-mono text-sm tnum">{repo.file_count}</td>
                    <td className="text-right">
                      <span
                        className={
                          repo.status === "ready"
                            ? "pill pill-done"
                            : repo.status === "analyzing" || repo.status === "scanning"
                              ? "pill pill-live"
                              : "pill pill-fail"
                        }
                      >
                        {repo.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
