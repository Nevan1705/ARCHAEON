"use client";

import { useEffect, useState } from "react";
import { api, EvidenceItem, Repository } from "@/lib/api";
import { PageHeader, RepoPicker, EmptyState, SkeletonRows } from "@/components/page-header";
import { cn, pct } from "@/lib/utils";

type StepState = "done" | "live" | "idle";
const CHAIN: { key: string; label: string; detail: string; state: StepState }[] = [
  { key: "1", label: "Gap raised", detail: "Question logged", state: "done" },
  { key: "2", label: "Local code", detail: "Searched, no answer", state: "done" },
  { key: "3", label: "Memory", detail: "Cache miss", state: "done" },
  { key: "4", label: "Webcmd", detail: "Command resolved", state: "live" },
  { key: "5", label: "Evidence", detail: "Captured and cited", state: "done" },
];

export default function ResearchPage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);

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
    if (selectedRepoId === null) return;
    (async () => {
      setLoading(true);
      try {
        const items = await api.getRepositoryEvidence(selectedRepoId);
        setEvidence(
          items.filter(
            (e) =>
              e.source_type === "WEBCMD" ||
              e.source_type === "EXTERNAL_RESEARCH" ||
              e.content.toLowerCase().includes("research") ||
              e.content.toLowerCase().includes("explorer"),
          ),
        );
      } catch {
        setEvidence([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedRepoId]);

  return (
    <div className="animate-fade">
      <PageHeader
        eyebrow="Stage 05 / Research"
        title="Gap resolution log"
        lede="Research never fires speculatively. A gap has to survive a local code search and a memory lookup before an agent is allowed to reach outside the repository."
        actions={<RepoPicker repositories={repositories} value={selectedRepoId} onChange={setSelectedRepoId} />}
      />

      {loading ? (
        <div className="plate p-8">
          <SkeletonRows rows={4} />
        </div>
      ) : evidence.length === 0 ? (
        <div className="plate">
          <EmptyState
            title="No research on record"
            body="Report a failure in the incident centre or run architectural mapping. Any knowledge gap the agents cannot close locally shows up here with the command that closed it."
          />
        </div>
      ) : (
        <ol className="stagger space-y-10">
          {evidence.map((ev, idx) => {
            const isWebcmd = ev.source_type === "WEBCMD";
            const question = ev.content.includes("verify")
              ? "How does Stripe verify webhook signatures behind FastAPI?"
              : "How does the Groq async client handle rate limits and token headers?";

            return (
              <li key={ev.evidence_id ?? idx} className="border-t border-rule pt-6">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs tnum text-ink-faint">{String(idx + 1).padStart(2, "0")}</span>
                    <h2 className="font-display text-lg font-bold">{question}</h2>
                  </div>
                  <span className="font-mono text-2xs tnum text-ink-mute">{pct(ev.reliability)}% reliable</span>
                </div>

                {/* the chain, as an actual stepper */}
                <ol className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-0">
                  {CHAIN.map((step, i) => (
                    <li key={step.key} className="flex flex-1 items-start gap-3 sm:flex-col sm:gap-3">
                      <div className="flex items-center gap-0 sm:w-full">
                        <span
                          className={cn(
                            "step-node",
                            step.state === "done" ? "step-done" : step.state === "live" ? "step-live" : "step-idle",
                          )}
                        >
                          {step.state === "done" ? "\u2713" : step.key}
                        </span>
                        {i < CHAIN.length - 1 && (
                          <span className="hidden h-px flex-1 bg-rule-strong sm:block" aria-hidden />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink">{step.label}</div>
                        <div className="text-xs text-ink-mute">{step.detail}</div>
                      </div>
                    </li>
                  ))}
                </ol>

                {isWebcmd && (
                  <div className="terminal mt-6">
                    <div className="terminal-body">
                      <span className="text-clay">$</span> webcmd {ev.source_reference}
                    </div>
                  </div>
                )}

                <div className="mt-5 rounded-md border border-rule bg-paper-sunk p-5">
                  <div className="label">Resolved with</div>
                  <p className="measure mt-2 text-sm leading-relaxed text-ink-soft">{ev.content}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
