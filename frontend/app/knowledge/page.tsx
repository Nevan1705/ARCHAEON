"use client";

import { useEffect, useState } from "react";
import { api, Repository, KnowledgeData } from "@/lib/api";
import { 
  Cpu, 
  Layers, 
  GitMerge, 
  GitBranch, 
  FileText, 
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  Info,
  Database
} from "lucide-react";

type TabName = "components" | "relationships" | "dependencies" | "evidence";

export default function KnowledgePage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<KnowledgeData | null>(null);
  const [activeTab, setActiveTab] = useState<TabName>("components");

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
      loadKnowledge(selectedRepoId);
    }
  }, [selectedRepoId]);

  async function loadKnowledge(repoId: number) {
    setLoading(true);
    try {
      const res = await api.getRepositoryKnowledge(repoId);
      setData(res);
    } catch (err) {
      console.error("Failed to load repository knowledge:", err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  const activeRepo = repositories.find(r => r.id === selectedRepoId);

  return (
    <div className="space-y-8 animate-fade-in pr-2">
      {/* Header controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-cyan-500/10">
        <div>
          <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Memory Service</span>
          <h1 className="text-3xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-0.5">Persistent Knowledge</h1>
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
          Retrieving knowledge models from persistent store...
        </div>
      ) : !data || data.components.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-xl border border-cyan-500/10 space-y-4">
          <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto" />
          <h3 className="text-lg font-mono text-white font-semibold">No Knowledge Cache Found</h3>
          <p className="text-sm font-mono text-slate-400 max-w-md mx-auto">
            Please run the AI agents analysis in the dashboard or architecture page to generate persistent knowledge elements.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Summary Matrix Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5 hover:border-cyan-500/20 transition-all duration-200">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Components</span>
                <span className="text-2xl font-bold font-mono text-white">{data.components.length}</span>
              </div>
              <Cpu className="w-8 h-8 text-cyan-500/20" />
            </div>

            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5 hover:border-cyan-500/20 transition-all duration-200">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Relationships</span>
                <span className="text-2xl font-bold font-mono text-white">{data.relationships.length}</span>
              </div>
              <GitMerge className="w-8 h-8 text-cyan-500/20" />
            </div>

            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5 hover:border-cyan-500/20 transition-all duration-200">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Dependencies</span>
                <span className="text-2xl font-bold font-mono text-white">{data.dependencies.length}</span>
              </div>
              <GitBranch className="w-8 h-8 text-cyan-500/20" />
            </div>

            <div className="glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5 hover:border-cyan-500/20 transition-all duration-200">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Evidence Layers</span>
                <span className="text-2xl font-bold font-mono text-white">{data.evidence.length}</span>
              </div>
              <FileText className="w-8 h-8 text-cyan-500/20" />
            </div>

            <div className="col-span-2 lg:col-span-1 glass-panel p-4 rounded-xl flex items-center justify-between border-cyan-500/5 hover:border-cyan-500/20 transition-all duration-200">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">Confidence Dial</span>
                <span className="text-2xl font-bold font-mono text-emerald-400">{Math.round(data.confidence * 100)}%</span>
              </div>
              <ShieldCheck className="w-8 h-8 text-emerald-400/20" />
            </div>
          </div>

          {/* Interactive Navigation Tabs */}
          <div className="glass-panel rounded-xl overflow-hidden border border-cyan-500/10 flex flex-col">
            <div className="flex border-b border-cyan-500/10 bg-slate-950/40">
              {(["components", "relationships", "dependencies", "evidence"] as TabName[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-6 py-4 font-mono text-xs font-semibold uppercase tracking-wider transition-all duration-200 border-r border-cyan-500/5 ${
                    activeTab === tab 
                      ? "text-cyan-400 bg-cyan-950/15 border-b-2 border-b-cyan-500" 
                      : "text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/5"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-x-auto">
              {activeTab === "components" && (
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-cyan-500/10 text-slate-400 text-[10px] uppercase tracking-wider">
                      <th className="pb-3 pr-4">Name</th>
                      <th className="pb-3 pr-4">Type</th>
                      <th className="pb-3 pr-4">Responsibility</th>
                      <th className="pb-3 pr-4">Facts / Inferences</th>
                      <th className="pb-3 text-right">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.components.map((c, idx) => (
                      <tr key={idx} className="border-b border-slate-900 last:border-0 hover:bg-cyan-950/5">
                        <td className="py-4 pr-4 font-semibold text-white truncate max-w-[180px]">{c.name}</td>
                        <td className="py-4 pr-4">
                          <span className="px-2 py-0.5 rounded border border-cyan-500/20 bg-cyan-950/20 text-cyan-400 text-[10px] uppercase">
                            {c.type}
                          </span>
                        </td>
                        <td className="py-4 pr-4 text-slate-300 leading-normal max-w-sm">{c.responsibility}</td>
                        <td className="py-4 pr-4 space-y-1 max-w-xs">
                          {c.verified_facts?.slice(0, 2).map((f, i) => (
                            <div key={i} className="flex items-center gap-1.5 text-slate-400 text-[10px]">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                              <span className="truncate">{f}</span>
                            </div>
                          ))}
                          {c.inferences?.slice(0, 2).map((inf, i) => (
                            <div key={i} className="flex items-center gap-1.5 text-slate-400 text-[10px]">
                              <Info className="w-3 h-3 text-cyan-400 shrink-0" />
                              <span className="truncate">{inf}</span>
                            </div>
                          ))}
                        </td>
                        <td className="py-4 text-right text-emerald-400 font-semibold">{Math.round(c.confidence * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === "relationships" && (
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-cyan-500/10 text-slate-400 text-[10px] uppercase tracking-wider">
                      <th className="pb-3 pr-4">Source Component</th>
                      <th className="pb-3 pr-4 text-center">Relationship Type</th>
                      <th className="pb-3 pr-4">Target Component</th>
                      <th className="pb-3 text-right">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.relationships.map((r, idx) => (
                      <tr key={idx} className="border-b border-slate-900 last:border-0 hover:bg-cyan-950/5">
                        <td className="py-4 pr-4 font-semibold text-white">{r.source_component_name}</td>
                        <td className="py-4 pr-4 text-center">
                          <span className="px-2 py-0.5 rounded border border-cyan-500/20 bg-cyan-950/20 text-cyan-400 text-[10px] uppercase">
                            {r.type}
                          </span>
                        </td>
                        <td className="py-4 pr-4 font-semibold text-white">{r.target_component_name}</td>
                        <td className="py-4 text-right text-emerald-400 font-semibold">{Math.round(r.confidence * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === "dependencies" && (
                <table className="w-full text-left font-mono text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-cyan-500/10 text-slate-400 text-[10px] uppercase tracking-wider">
                      <th className="pb-3 pr-4">Source File</th>
                      <th className="pb-3 pr-4">Dependency Type</th>
                      <th className="pb-3 pr-4">Target (Import/Package/Service/DB)</th>
                      <th className="pb-3 text-right">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.dependencies.map((d, idx) => (
                      <tr key={idx} className="border-b border-slate-900 last:border-0 hover:bg-cyan-950/5">
                        <td className="py-4 pr-4 text-slate-300 truncate max-w-[250px]">{d.source_file}</td>
                        <td className="py-4 pr-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] uppercase ${
                            d.type === "import" 
                              ? "bg-slate-900 border border-slate-800 text-slate-400"
                              : "bg-cyan-950/20 border border-cyan-500/20 text-cyan-300"
                          }`}>
                            {d.type}
                          </span>
                        </td>
                        <td className="py-4 pr-4 text-white font-semibold truncate max-w-[250px]">{d.target_file}</td>
                        <td className="py-4 text-right text-emerald-400 font-semibold">{Math.round(d.confidence * 100)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === "evidence" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-2">
                  {data.evidence.map((ev, idx) => (
                    <div key={idx} className="p-4 bg-slate-950 border border-slate-900 rounded-xl space-y-3">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="font-semibold text-cyan-400">{ev.source_type}</span>
                        <span className="text-slate-500">{ev.evidence_id}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed font-mono">{ev.content}</p>
                      <div className="flex justify-between items-center text-[10px] text-slate-500 pt-2 border-t border-slate-900/60">
                        <span>Reference: {ev.source_reference}</span>
                        <span>Reliability: {Math.round(ev.reliability * 100)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
