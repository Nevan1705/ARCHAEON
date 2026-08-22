"use client";

import { useEffect, useState } from "react";
import { api, KnowledgeData, Repository } from "@/lib/api";
import { PageHeader, RepoPicker, EmptyState, SkeletonRows } from "@/components/page-header";
import { cn, pct } from "@/lib/utils";

type TabName = "components" | "relationships" | "dependencies" | "evidence";
const TABS: TabName[] = ["components", "relationships", "dependencies", "evidence"];

export default function KnowledgePage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<KnowledgeData | null>(null);
  const [tab, setTab] = useState<TabName>("components");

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
        setData(await api.getRepositoryKnowledge(selectedRepoId));
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedRepoId]);

  const counts: [string, number | string][] = data
    ? [
        ["Components", data.components.length],
        ["Relationships", data.relationships.length],
        ["Dependencies", data.dependencies.length],
        ["Evidence items", data.evidence.length],
        ["Store confidence", `${pct(data.confidence)}%`],
      ]
    : [];

  return (
    <div className="animate-fade">
      <PageHeader
        eyebrow="Stage 04 / Memory"
        title="Persistent knowledge"
        lede="Everything the agents concluded, kept with the evidence and confidence that produced it. Facts, inferences and dependencies stay separable on purpose."
        actions={<RepoPicker repositories={repositories} value={selectedRepoId} onChange={setSelectedRepoId} />}
      />

      {loading ? (
        <div className="plate p-8">
          <SkeletonRows rows={6} />
        </div>
      ) : !data || data.components.length === 0 ? (
        <div className="plate">
          <EmptyState
            title="Store is empty"
            body="Run the analysis pipeline from the command view or the architecture explorer. Knowledge is only written once an agent can cite something for it."
          />
        </div>
      ) : (
        <>
          {/* readout row, hairline separated, no card grid */}
          <section className="grid grid-cols-2 gap-y-6 border-y border-rule py-6 sm:grid-cols-3 lg:grid-cols-5">
            {counts.map(([label, value], i) => (
              <div key={label} className={cn("px-1", i > 0 && "lg:border-l lg:border-rule lg:pl-6")}>
                <div className="label">{label}</div>
                <div
                  className={cn(
                    "mt-1.5 font-display text-2xl font-extrabold tnum",
                    label === "Store confidence" && "text-patina-deep",
                  )}
                >
                  {value}
                </div>
              </div>
            ))}
          </section>

          <nav className="mt-10 flex gap-7 border-b border-rule">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  "relative -mb-px pb-3 font-mono text-2xs uppercase tracking-[0.12em] transition-colors duration-150",
                  tab === t ? "text-ink" : "text-ink-faint hover:text-ink-soft",
                )}
              >
                {t}
                {tab === t && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-clay" />}
              </button>
            ))}
          </nav>

          <div className="mt-7 overflow-x-auto pb-8">
            {tab === "components" && (
              <table className="ledger min-w-[820px]">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th className="w-48">Component</th>
                    <th className="w-28">Type</th>
                    <th>Responsibility</th>
                    <th className="w-64">Basis</th>
                    <th className="w-20 text-right">Conf.</th>
                  </tr>
                </thead>
                <tbody>
                  {data.components.map((c, i) => (
                    <tr key={`${c.name}-${i}`}>
                      <td className="idx">{String(i + 1).padStart(2, "0")}</td>
                      <td className="font-medium text-ink">{c.name}</td>
                      <td>
                        <span className="tag">{c.type}</span>
                      </td>
                      <td className="text-sm leading-relaxed">{c.responsibility}</td>
                      <td>
                        <ul className="space-y-1">
                          {c.verified_facts?.slice(0, 2).map((f, k) => (
                            <li key={`f${k}`} className="grid grid-cols-[54px_1fr] gap-2 text-xs">
                              <span className="font-mono text-2xs uppercase tracking-[0.08em] text-patina-deep">fact</span>
                              <span className="truncate" title={f}>
                                {f}
                              </span>
                            </li>
                          ))}
                          {c.inferences?.slice(0, 2).map((f, k) => (
                            <li key={`i${k}`} className="grid grid-cols-[54px_1fr] gap-2 text-xs">
                              <span className="font-mono text-2xs uppercase tracking-[0.08em] text-lapis">infer</span>
                              <span className="truncate" title={f}>
                                {f}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="text-right font-mono text-sm tnum text-ink">{pct(c.confidence)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === "relationships" && (
              <table className="ledger min-w-[680px]">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th>Source</th>
                    <th className="w-40">Relationship</th>
                    <th>Target</th>
                    <th className="w-20 text-right">Conf.</th>
                  </tr>
                </thead>
                <tbody>
                  {data.relationships.map((r, i) => (
                    <tr key={i}>
                      <td className="idx">{String(i + 1).padStart(2, "0")}</td>
                      <td className="font-medium text-ink">{r.source_component_name}</td>
                      <td>
                        <span className="font-mono text-2xs uppercase tracking-[0.1em] text-clay-deep">{r.type}</span>
                      </td>
                      <td className="font-medium text-ink">{r.target_component_name}</td>
                      <td className="text-right font-mono text-sm tnum text-ink">{pct(r.confidence)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === "dependencies" && (
              <table className="ledger min-w-[760px]">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th>Source file</th>
                    <th className="w-28">Kind</th>
                    <th>Target</th>
                    <th className="w-20 text-right">Conf.</th>
                  </tr>
                </thead>
                <tbody>
                  {data.dependencies.map((d, i) => (
                    <tr key={i}>
                      <td className="idx">{String(i + 1).padStart(2, "0")}</td>
                      <td className="max-w-[260px] truncate font-mono text-xs" title={d.source_file}>
                        {d.source_file}
                      </td>
                      <td>
                        <span className={cn("tag", d.type !== "import" && "tag-accent")}>{d.type}</span>
                      </td>
                      <td className="max-w-[260px] truncate font-mono text-xs text-ink" title={d.target_file}>
                        {d.target_file}
                      </td>
                      <td className="text-right font-mono text-sm tnum text-ink">{pct(d.confidence)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === "evidence" && (
              <ol className="grid gap-x-10 gap-y-7 md:grid-cols-2">
                {data.evidence.map((ev, i) => (
                  <li key={ev.evidence_id ?? i} className="border-t border-rule pt-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-mono text-2xs uppercase tracking-[0.1em] text-clay-deep">{ev.source_type}</span>
                      <span className="font-mono text-2xs tnum text-ink-faint">{pct(ev.reliability)}% reliable</span>
                    </div>
                    <p className="measure mt-2 text-sm leading-relaxed text-ink-soft">{ev.content}</p>
                    <p className="mt-2 truncate font-mono text-2xs text-ink-faint" title={ev.source_reference}>
                      {ev.source_reference}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </div>
  );
}
