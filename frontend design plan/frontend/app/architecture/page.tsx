"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ArchitectureNode, Repository } from "@/lib/api";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { PageHeader, RepoPicker, EmptyState } from "@/components/page-header";
import { ConfidenceRing } from "@/components/ui/confidence-ring";
import { cn } from "@/lib/utils";
import { RotateCw } from "lucide-react";

/** Tier -> vertical band + edge colour. Paper nodes, ink type, no neon. */
const TIERS: Record<string, { row: number; edge: string; fill: string }> = {
  frontend: { row: 0, edge: "oklch(53% 0.085 178)", fill: "oklch(94% 0.028 178)" },
  backend: { row: 1, edge: "oklch(55% 0.155 42)", fill: "oklch(93.5% 0.035 58)" },
  services: { row: 2, edge: "oklch(48% 0.125 258)", fill: "oklch(94.5% 0.03 258)" },
  modules: { row: 2, edge: "oklch(48% 0.125 258)", fill: "oklch(94.5% 0.03 258)" },
  databases: { row: 3, edge: "oklch(52% 0.12 72)", fill: "oklch(95% 0.042 84)" },
  queues: { row: 3, edge: "oklch(52% 0.12 72)", fill: "oklch(95% 0.042 84)" },
  workers: { row: 3, edge: "oklch(52% 0.12 72)", fill: "oklch(95% 0.042 84)" },
};
const FALLBACK_TIER = { row: 4, edge: "oklch(54% 0.014 55)", fill: "oklch(94.4% 0.013 80)" };

export default function ArchitecturePage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [selectedNode, setSelectedNode] = useState<ArchitectureNode | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<any>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<any>([]);

  const loadArchitecture = useCallback(
    async (repoId: number) => {
      setLoading(true);
      try {
        const data = await api.getRepositoryArchitecture(repoId);
        const perRow: Record<number, number> = {};

        const laid = data.nodes.map((node) => {
          const tier = TIERS[node.type.toLowerCase()] ?? FALLBACK_TIER;
          const col = perRow[tier.row] ?? 0;
          perRow[tier.row] = col + 1;
          return {
            id: node.id,
            position: { x: 60 + col * 250, y: 40 + tier.row * 160 },
            data: { label: node.name, ...node },
            style: {
              width: 214,
              padding: "12px 14px",
              background: "oklch(99.3% 0.005 85)",
              color: "oklch(20% 0.018 50)",
              border: `1.5px solid ${tier.edge}`,
              borderTop: `4px solid ${tier.edge}`,
              borderRadius: 10,
              boxShadow: "0 2px 4px oklch(20% 0.018 50 / 0.04), 0 12px 24px -14px oklch(20% 0.018 50 / 0.18)",
              fontFamily: "var(--font-sans)",
              fontSize: 13,
              fontWeight: 600,
              textAlign: "left" as const,
              cursor: "pointer",
            },
          };
        });

        const wired = data.edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: edge.type,
          animated: edge.confidence >= 0.7,
          style: { stroke: "oklch(70% 0.012 60)", strokeWidth: 1.4 },
          labelStyle: {
            fill: "oklch(54% 0.014 55)",
            fontSize: 10,
            fontFamily: "var(--font-mono)",
            letterSpacing: "0.06em",
          },
          labelBgStyle: { fill: "oklch(97.2% 0.009 82)" },
          labelBgPadding: [5, 3] as [number, number],
          labelBgBorderRadius: 3,
          markerEnd: { type: MarkerType.ArrowClosed, color: "oklch(70% 0.012 60)", width: 16, height: 16 },
          data: edge,
        }));

        setNodes(laid);
        setEdges(wired);
        setSelectedNode(data.nodes[0] ?? null);
      } catch {
        setNodes([]);
        setEdges([]);
        setSelectedNode(null);
      } finally {
        setLoading(false);
      }
    },
    [setEdges, setNodes],
  );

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
    if (selectedRepoId !== null) loadArchitecture(selectedRepoId);
  }, [selectedRepoId, loadArchitecture]);

  async function triggerAnalysis() {
    if (selectedRepoId === null) return;
    setAnalyzing(true);
    try {
      await api.analyzeRepository(selectedRepoId);
      await new Promise((r) => setTimeout(r, 3000));
      await loadArchitecture(selectedRepoId);
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-6rem)] flex-col animate-fade">
      <PageHeader
        eyebrow="Stage 03 / Structure"
        title="Architecture explorer"
        lede="Components are placed by tier, top to bottom: interface, service core, internal modules, then storage and anything external."
        actions={
          <>
            <RepoPicker repositories={repositories} value={selectedRepoId} onChange={setSelectedRepoId} />
            <button onClick={triggerAnalysis} disabled={analyzing || selectedRepoId === null} className="btn btn-outline btn-sm">
              {analyzing && <RotateCw className="h-3.5 w-3.5 animate-spin" />}
              {analyzing ? "Re-analysing" : "Re-analyse"}
            </button>
          </>
        }
      />

      {loading ? (
        <div className="grid flex-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="skeleton min-h-[520px] rounded-lg" />
          <div className="space-y-4 rounded-lg border border-rule bg-paper-raised p-6">
            <div className="skeleton h-6 w-24 rounded-xs" />
            <div className="skeleton h-7 w-2/3" />
            <div className="skeleton h-20 w-full" />
            <div className="skeleton h-3 w-1/2" />
            <div className="skeleton h-3 w-2/5" />
          </div>
        </div>
      ) : nodes.length === 0 ? (
        <div className="plate flex-1">
          <EmptyState
            title="No structure recovered yet"
            body="This repository has not been through the mapping pipeline. Run the agents and the component graph will be persisted with the evidence behind every edge."
            action={
              <button onClick={triggerAnalysis} disabled={analyzing} className="btn btn-primary">
                {analyzing ? "Analysing codebase" : "Run mapping agents"}
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid flex-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="relative min-h-[560px] overflow-hidden rounded-lg border border-rule bg-paper-raised">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={(_, node) => setSelectedNode(node.data as unknown as ArchitectureNode)}
              fitView
              minZoom={0.2}
              maxZoom={1.6}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="oklch(85% 0.012 70)" />
              <Controls showInteractive={false} position="bottom-right" />
            </ReactFlow>

            <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-x-4 gap-y-1.5 rounded-sm border border-rule bg-paper-raised/95 px-3 py-2">
              {[
                ["Interface", "oklch(53% 0.085 178)"],
                ["Service", "oklch(55% 0.155 42)"],
                ["Module", "oklch(48% 0.125 258)"],
                ["Storage", "oklch(52% 0.12 72)"],
              ].map(([label, colour]) => (
                <span key={label} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: colour }} />
                  <span className="font-mono text-2xs uppercase tracking-[0.1em] text-ink-mute">{label}</span>
                </span>
              ))}
            </div>
          </div>

          <aside className="max-h-[calc(100vh-14rem)] overflow-y-auto rounded-lg border border-rule bg-paper-raised">
            {selectedNode ? (
              <div>
                <header className="border-b border-rule p-6">
                  <span className="tag-accent tag">{selectedNode.type}</span>
                  <h2 className="display mt-3 break-words text-lg">{selectedNode.name}</h2>
                  <div className="mt-4">
                    <ConfidenceRing value={selectedNode.confidence} label="Confidence" />
                  </div>
                </header>

                <section className="border-b border-rule p-6">
                  <div className="label">Responsibility</div>
                  <p className="measure mt-2 text-sm leading-relaxed text-ink-soft">{selectedNode.responsibility}</p>
                </section>

                <section className="grid grid-cols-2 gap-6 border-b border-rule p-6">
                  <TagGroup title="Callers" items={selectedNode.callers} />
                  <TagGroup title="Callees" items={selectedNode.callees} />
                  <div className="col-span-2">
                    <TagGroup title="Dependencies" items={selectedNode.dependencies} accent />
                  </div>
                </section>

                {(selectedNode.verified_facts?.length ||
                  selectedNode.inferences?.length ||
                  selectedNode.assumptions?.length ||
                  selectedNode.unknowns?.length) ? (
                  <section className="border-b border-rule p-6">
                    <div className="label">Interpretation</div>
                    <ClaimList kind="Fact" tone="patina" items={selectedNode.verified_facts} />
                    <ClaimList kind="Inference" tone="lapis" items={selectedNode.inferences} />
                    <ClaimList kind="Assumption" tone="ochre" items={selectedNode.assumptions} />
                    <ClaimList kind="Unknown" tone="mute" items={selectedNode.unknowns} />
                  </section>
                ) : null}

                {selectedNode.evidence?.length > 0 && (
                  <section className="p-6">
                    <div className="label">Evidence</div>
                    <ol className="mt-3 space-y-4">
                      {selectedNode.evidence.map((ev, i) => (
                        <li key={ev.evidence_id ?? i} className="border-b border-rule pb-4 last:border-0 last:pb-0">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="font-mono text-2xs uppercase tracking-[0.1em] text-clay-deep">{ev.source_type}</span>
                            <span className="truncate font-mono text-2xs text-ink-faint" title={ev.source_reference}>
                              {ev.source_reference}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">{ev.content}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </div>
            ) : (
              <EmptyState title="Nothing selected" body="Click any component in the graph to read its responsibility, evidence and confidence." />
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function TagGroup({ title, items, accent }: { title: string; items?: string[]; accent?: boolean }) {
  return (
    <div>
      <div className="label">{title}</div>
      {!items || items.length === 0 ? (
        <p className="mt-1.5 text-xs text-ink-faint">None detected</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {items.map((item) => (
            <span key={item} className={cn("tag", accent && "tag-accent")}>
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ClaimList({
  kind,
  items,
  tone,
}: {
  kind: string;
  items?: string[];
  tone: "patina" | "lapis" | "ochre" | "mute";
}) {
  if (!items || items.length === 0) return null;
  const colour = {
    patina: "text-patina-deep",
    lapis: "text-lapis",
    ochre: "text-ochre-deep",
    mute: "text-ink-faint",
  }[tone];
  return (
    <ul className="mt-3 space-y-2">
      {items.map((item, i) => (
        <li key={i} className="grid grid-cols-[86px_1fr] gap-3 text-xs">
          <span className={cn("font-mono text-2xs uppercase tracking-[0.1em]", colour)}>{kind}</span>
          <span className="leading-relaxed text-ink-soft">{item}</span>
        </li>
      ))}
    </ul>
  );
}
