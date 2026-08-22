"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, Incident, Repository } from "@/lib/api";
import { PageHeader, RepoPicker, EmptyState } from "@/components/page-header";
import { Dot } from "@/components/ui/status-pill";
import { cn, clockTime, pct } from "@/lib/utils";
import { Check, Play, Send, X } from "lucide-react";

interface LogEvent {
  event: string;
  status?: string;
  message?: string;
  timestamp: string;
}

const SSE_EVENTS = [
  "CONNECTED", "AGENT_STARTED", "AGENT_COMPLETED", "AGENT_FAILED",
  "EVIDENCE_ADDED", "RESEARCH_REQUIRED", "HYPOTHESIS_CREATED",
  "HYPOTHESIS_REJECTED", "ROOT_CAUSE_FOUND", "FIX_AWAITING_APPROVAL",
  "TEST_STARTED", "TEST_COMPLETED",
];

const LIFECYCLE = ["ANALYZING", "RESEARCHING", "DEBUGGING", "AWAITING_APPROVAL", "TESTING", "COMPLETED"] as const;

export default function IncidentCenter() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const esRef = useRef<EventSource | null>(null);

  const [form, setForm] = useState({
    title: "",
    description: "",
    logs: "",
    stack_trace: "",
    test_output: "",
  });

  const loadIncidents = useCallback(async () => {
    try {
      const list = await api.listIncidents();
      setIncidents(list);
      setSelectedId((current) => current ?? (list.length ? list[list.length - 1].id : null));
    } catch {
      /* empty state handles it */
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const repos = await api.listRepositories();
        setRepositories(repos);
        if (repos.length) setSelectedRepoId(repos[repos.length - 1].id);
      } catch {
        /* noop */
      }
      await loadIncidents();
      setLoading(false);
    })();
  }, [loadIncidents]);

  const selected = incidents.find((i) => i.id === selectedId) ?? null;

  // SSE stream, scoped to the selected incident.
  useEffect(() => {
    if (selectedId === null) return;
    esRef.current?.close();
    setEvents([]);

    const es = new EventSource(api.workflowStreamUrl(selectedId));
    esRef.current = es;

    const push = (type: string, raw: string) => {
      try {
        const data = JSON.parse(raw) as { status?: string; message?: string };
        setEvents((prev) => [
          ...prev.slice(-80),
          { event: type, status: data.status, message: data.message, timestamp: new Date().toLocaleTimeString() },
        ]);
      } catch {
        /* ignore malformed frames */
      }
    };

    const handlers = SSE_EVENTS.map((type) => {
      const fn = (e: MessageEvent) => push(type, e.data);
      es.addEventListener(type, fn as EventListener);
      return { type, fn };
    });

    // A closed stream is normal once a workflow finishes: do not shout about it.
    es.onerror = () => es.close();

    return () => {
      handlers.forEach(({ type, fn }) => es.removeEventListener(type, fn as EventListener));
      es.close();
    };
  }, [selectedId]);

  const running = incidents.some((i) => i.status === "investigating" || i.workflow_status === "TESTING");
  useEffect(() => {
    if (!running) return;
    const id = setInterval(loadIncidents, 1200);
    return () => clearInterval(id);
  }, [running, loadIncidents]);

  const stage = useMemo(() => {
    if (!selected) return -1;
    const i = LIFECYCLE.indexOf(selected.workflow_status as (typeof LIFECYCLE)[number]);
    return selected.workflow_status === "IDLE" ? -1 : i;
  }, [selected]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedRepoId === null || !form.title.trim()) return;
    setSubmitting(true);
    try {
      const created = await api.createIncident({ repository_id: selectedRepoId, ...form });
      setForm({ title: "", description: "", logs: "", stack_trace: "", test_output: "" });
      setFormOpen(false);
      await loadIncidents();
      setSelectedId(created.id);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-fade">
      <PageHeader
        eyebrow="Stage 06 / Repair"
        title="Incident centre"
        lede="Every failure runs the same route: context, research, hypotheses, a proven root cause, then a fix plan no agent may apply without a human saying yes."
        actions={
          <>
            <RepoPicker repositories={repositories} value={selectedRepoId} onChange={setSelectedRepoId} />
            <button onClick={() => setFormOpen((o) => !o)} className="btn btn-primary btn-sm">
              {formOpen ? "Close report" : "Report failure"}
            </button>
          </>
        }
      />

      {/* Report form: inline and progressive, not a modal */}
      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-out-quart"
        style={{ gridTemplateRows: formOpen ? "1fr" : "0fr" }}
      >
        <div className="min-h-0">
          <form onSubmit={handleSubmit} className="mb-10 rounded-lg border border-rule bg-paper-raised p-6">
            <div className="grid gap-5 md:grid-cols-2">
              <label className="block md:col-span-2">
                <span className="label">Title</span>
                <input
                  className="field mt-2"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Stripe webhook verification returns 500"
                  required
                />
              </label>
              <label className="block md:col-span-2">
                <span className="label">What happens</span>
                <textarea
                  className="field-area mt-2 h-20"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Webhook route rejects every event from the test suite. Payments never settle."
                  required
                />
              </label>
              <label className="block">
                <span className="label">Logs</span>
                <textarea
                  className="field-area mt-2 h-28"
                  value={form.logs}
                  onChange={(e) => setForm({ ...form, logs: e.target.value })}
                  placeholder="SignatureVerificationError: Invalid signature"
                />
              </label>
              <label className="block">
                <span className="label">Stack trace</span>
                <textarea
                  className="field-area mt-2 h-28"
                  value={form.stack_trace}
                  onChange={(e) => setForm({ ...form, stack_trace: e.target.value })}
                  placeholder='File "app/main.py", line 124, in verify_event'
                />
              </label>
              <label className="block md:col-span-2">
                <span className="label">Test output</span>
                <textarea
                  className="field-area mt-2 h-16"
                  value={form.test_output}
                  onChange={(e) => setForm({ ...form, test_output: e.target.value })}
                  placeholder="FAILED tests/test_payment.py::test_stripe_webhook_flow"
                />
              </label>
            </div>
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-rule pt-5">
              <p className="text-xs text-ink-mute">Nothing is written to your repository. Fixes stay proposals until approved.</p>
              <button type="submit" disabled={submitting || selectedRepoId === null} className="btn btn-ink">
                <Send className="h-3.5 w-3.5" />
                {submitting ? "Filing" : "File incident"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        {/* Incident ledger */}
        <aside>
          <div className="label pb-3">Feed</div>
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-16 w-full rounded-md" />
              ))}
            </div>
          ) : incidents.length === 0 ? (
            <p className="border-t border-rule pt-4 text-sm text-ink-faint">Nothing reported yet.</p>
          ) : (
            <ul className="border-t border-rule">
              {incidents
                .slice()
                .reverse()
                .map((inc) => {
                  const active = inc.id === selectedId;
                  return (
                    <li key={inc.id} className="border-b border-rule">
                      <button
                        onClick={() => setSelectedId(inc.id)}
                        className={cn(
                          "w-full px-3 py-3.5 text-left transition-colors duration-150",
                          active ? "bg-paper-sunk" : "hover:bg-paper-sunk/60",
                        )}
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-1.5">
                            <Dot
                              tone={
                                inc.status === "resolved"
                                  ? "patina"
                                  : inc.status === "failed"
                                    ? "crimson"
                                    : inc.status === "investigating"
                                      ? "clay"
                                      : "mute"
                              }
                              live={inc.status === "investigating"}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("block truncate text-sm", active ? "font-semibold text-ink" : "text-ink-soft")}>
                              {inc.title}
                            </span>
                            <span className="mt-1 flex items-center gap-2 font-mono text-2xs text-ink-faint">
                              <span>#{inc.id}</span>
                              <span>{clockTime(inc.created_at)}</span>
                              <span className="truncate uppercase tracking-[0.08em]">{inc.workflow_status}</span>
                            </span>
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
        </aside>

        {/* Detail */}
        <section className="min-w-0">
          {!selected ? (
            <div className="plate">
              <EmptyState
                title="Pick an incident"
                body="Select a report from the feed, or file a new failure. The full agent lifecycle streams in here as it happens."
              />
            </div>
          ) : (
            <div className="space-y-10">
              <header className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-6">
                <div className="min-w-0">
                  <span className="font-mono text-2xs uppercase tracking-[0.1em] text-ink-faint">Incident #{selected.id}</span>
                  <h2 className="display mt-1.5 text-xl">{selected.title}</h2>
                  <p className="measure mt-2 text-sm text-ink-mute">{selected.description}</p>
                </div>
                {selected.status === "open" && (
                  <button onClick={() => api.investigateIncident(selected.id).then(loadIncidents)} className="btn btn-primary">
                    <Play className="h-3.5 w-3.5" />
                    Start lifecycle
                  </button>
                )}
              </header>

              {/* Lifecycle track */}
              <div>
                <div className="label pb-3">Lifecycle</div>
                <ol className="grid gap-3 sm:grid-cols-6">
                  {LIFECYCLE.map((s, i) => {
                    const state = stage < 0 ? "idle" : i < stage ? "done" : i === stage ? "live" : "idle";
                    return (
                      <li key={s}>
                        <div
                          className={cn(
                            "h-1 rounded-full transition-colors duration-300",
                            state === "done" ? "bg-patina" : state === "live" ? "bg-clay" : "bg-paper-deep",
                          )}
                        />
                        <div
                          className={cn(
                            "mt-2 font-mono text-2xs uppercase tracking-[0.08em]",
                            state === "idle" ? "text-ink-faint" : "text-ink-soft",
                          )}
                        >
                          {s.replace("_", " ").toLowerCase()}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {events.length > 0 && (
                <div>
                  <div className="label pb-3">Live agent feed</div>
                  <div className="terminal">
                    <div className="terminal-body max-h-44">
                      {events.map((evt, i) => (
                        <div key={i} className="flex gap-2">
                          <span style={{ color: "oklch(58% 0.014 58)" }}>{evt.timestamp}</span>
                          <span style={{ color: "oklch(72% 0.12 48)" }}>{evt.event}</span>
                          <span className="min-w-0 flex-1">{evt.message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {selected.affected_components?.length > 0 && (
                <div>
                  <div className="label pb-3">Affected components</div>
                  <div className="flex flex-wrap gap-2">
                    {selected.affected_components.map((c) => (
                      <span key={c} className="tag-accent tag">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selected.research_questions?.length > 0 && (
                <div>
                  <div className="label pb-3">Knowledge gaps</div>
                  <ol className="border-t border-rule">
                    {selected.research_questions.map((q, i) => (
                      <li key={i} className="grid grid-cols-[36px_1fr] gap-3 border-b border-rule py-3">
                        <span className="font-mono text-xs tnum text-ink-faint">{String(i + 1).padStart(2, "0")}</span>
                        <span className="text-sm text-ink-soft">{q}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {selected.hypotheses?.length > 0 && (
                <div>
                  <div className="label pb-3">Hypotheses</div>
                  <div className="space-y-6">
                    {selected.hypotheses.map((h) => (
                      <article key={h.hypothesis_id} className="rounded-lg border border-rule bg-paper-raised p-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-3">
                          <span className="font-mono text-2xs uppercase tracking-[0.1em] text-clay-deep">{h.hypothesis_id}</span>
                          <div className="flex items-center gap-2">
                            <div className="meter w-20">
                              <i style={{ width: `${pct(h.confidence)}%` }} />
                            </div>
                            <span className="font-mono text-xs tnum text-ink">{pct(h.confidence)}%</span>
                          </div>
                        </div>
                        <p className="measure mt-3 text-sm leading-relaxed text-ink">{h.description}</p>

                        <dl className="mt-4 grid gap-4 border-t border-rule pt-4 sm:grid-cols-2">
                          <div>
                            <dt className="font-mono text-2xs uppercase tracking-[0.1em] text-patina-deep">Supports</dt>
                            <dd className="mt-1 text-xs text-ink-soft">
                              {h.supporting_evidence.length ? h.supporting_evidence.join(", ") : "Nothing yet"}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-mono text-2xs uppercase tracking-[0.1em] text-crimson">Contradicts</dt>
                            <dd className="mt-1 text-xs text-ink-soft">
                              {h.contradicting_evidence.length ? h.contradicting_evidence.join(", ") : "Nothing yet"}
                            </dd>
                          </div>
                        </dl>
                        <p className="mt-4 border-t border-rule pt-3 text-xs text-ink-mute">
                          <span className="font-mono uppercase tracking-[0.1em] text-ink-faint">Verify by </span>
                          {h.verification_step}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {selected.root_cause_state && (
                <div className="rounded-lg border border-rule bg-paper-sunk p-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div className="label">Root cause verdict</div>
                    <span
                      className={cn(
                        "pill",
                        selected.root_cause_state === "VERIFIED"
                          ? "pill-done"
                          : selected.root_cause_state === "HIGH_CONFIDENCE"
                            ? "pill-info"
                            : selected.root_cause_state === "REJECTED"
                              ? "pill-fail"
                              : "pill-warn",
                      )}
                    >
                      {selected.root_cause_state.replace("_", " ")}
                    </span>
                  </div>
                  <p className="measure mt-3 text-sm leading-relaxed text-ink">{selected.root_cause_summary}</p>
                </div>
              )}

              {selected.fix_plan && (
                <div>
                  <div className="label pb-3">Proposed fix</div>
                  <div className="rounded-lg border border-rule bg-paper-raised p-6">
                    <div className="grid gap-6 sm:grid-cols-2">
                      <div>
                        <div className="label">Files touched</div>
                        <ul className="mt-2 space-y-1">
                          {selected.fix_plan.affected_files.map((f) => (
                            <li key={f} className="truncate font-mono text-xs text-ink" title={f}>
                              {f}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="label">Regression risk</div>
                        <ul className="mt-2 space-y-1">
                          {selected.fix_plan.regression_risks.map((r) => (
                            <li key={r} className="text-xs leading-relaxed text-ink-soft">
                              {r}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="mt-6">
                      <div className="label">Diff preview</div>
                      <div className="terminal mt-2">
                        <div className="terminal-body max-h-52 whitespace-pre-wrap">
                          {selected.fix_plan.proposed_changes.map((change, i) => (
                            <div key={i} style={{ color: change.trimStart().startsWith("-") ? "oklch(72% 0.12 22)" : "oklch(80% 0.09 165)" }}>
                              {change}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {selected.fix_plan_status === "AWAITING_APPROVAL" && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-clay/30 bg-clay-tint p-5">
                      <div>
                        <div className="text-sm font-semibold text-ink">Your call</div>
                        <p className="mt-1 text-xs text-ink-soft">Approving authorises a sandboxed verification run. Nothing ships either way.</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => api.approveFix(selected.id).then(loadIncidents)} className="btn btn-primary btn-sm">
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button onClick={() => api.rejectFix(selected.id).then(loadIncidents)} className="btn btn-outline btn-sm">
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {selected.fix_plan_status === "APPROVED" && (
                    <p className="mt-4 rounded-md bg-patina-tint px-4 py-3 text-xs text-patina-deep">
                      Approved. Sandboxed tests are scheduled.
                    </p>
                  )}
                  {selected.fix_plan_status === "REJECTED" && (
                    <p className="mt-4 rounded-md bg-crimson-tint px-4 py-3 text-xs text-crimson">
                      Rejected. Debugging stopped here.
                    </p>
                  )}
                </div>
              )}

              {selected.test_results && (
                <div>
                  <div className="flex items-baseline justify-between pb-3">
                    <div className="label">Test run</div>
                    <span className={cn("pill", selected.test_results.status === "PASS" ? "pill-done" : "pill-fail")}>
                      {selected.test_results.status}
                    </span>
                  </div>
                  <div className="terminal">
                    <div className="terminal-body max-h-52 whitespace-pre-wrap">
                      {selected.test_results.stdout || selected.test_results.stderr || "No output captured."}
                    </div>
                  </div>
                </div>
              )}

              {selected.status === "resolved" && selected.resolution_summary && (
                <div className="rounded-lg border border-patina/30 bg-patina-tint p-6">
                  <div className="label text-patina-deep">Resolved</div>
                  <p className="measure mt-2 text-sm leading-relaxed text-ink">{selected.resolution_summary}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
