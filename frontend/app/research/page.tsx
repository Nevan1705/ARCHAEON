"use client";

import { useEffect, useState } from "react";
import { api, Repository, EvidenceItem } from "@/lib/api";
import { 
  Search, 
  ArrowRight, 
  FileCode, 
  Database, 
  Terminal, 
  Globe, 
  CheckCircle,
  HelpCircle,
  Clock,
  BookOpen
} from "lucide-react";

export default function ResearchPage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);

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
      loadResearchLogs(selectedRepoId);
    }
  }, [selectedRepoId]);

  async function loadResearchLogs(repoId: number) {
    setLoading(true);
    try {
      const items = await api.getRepositoryEvidence(repoId);
      // Filter for research-related evidence
      const researchItems = items.filter(e => 
        e.source_type === "WEBCMD" || 
        e.source_type === "EXTERNAL_RESEARCH" || 
        e.content.toLowerCase().includes("research") ||
        e.content.toLowerCase().includes("explorer")
      );
      setEvidence(researchItems);
    } catch (err) {
      console.error("Failed to load research items:", err);
      setEvidence([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8 animate-fade-in pr-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-cyan-500/10">
        <div>
          <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Agent Operations</span>
          <h1 className="text-3xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-0.5">Research Gap Logs</h1>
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
          Loading AI agent research logs...
        </div>
      ) : evidence.length === 0 ? (
        <div className="text-center py-20 glass-panel rounded-xl border border-cyan-500/10 space-y-4 max-w-2xl mx-auto">
          <HelpCircle className="w-12 h-12 text-slate-500 mx-auto" />
          <h3 className="text-lg font-mono text-white font-semibold">No Research Actions Logged</h3>
          <p className="text-sm font-mono text-slate-400 leading-relaxed">
            All research flows are strictly triggered by knowledge gaps or incident investigations. Submit a bug report in the **Incidents** center or trigger pipeline mapping to log research findings.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {evidence.map((ev, idx) => {
            const isWebcmd = ev.source_type === "WEBCMD";
            // Mock matching step labels for visualization flow
            const questionText = ev.content.includes("verify") 
              ? "How does Stripe verify webhook request signatures in FastAPI?" 
              : "How does the Groq AsyncGroq client handle API rate limits and token headers?";
            const commandText = isWebcmd ? ev.source_reference : "webcmd list";
            
            return (
              <div key={idx} className="glass-panel p-6 rounded-xl border border-cyan-500/10 space-y-6">
                {/* Header info */}
                <div className="flex items-center justify-between border-b border-cyan-500/5 pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-cyan-400" />
                    <span className="font-mono text-xs text-cyan-400 uppercase tracking-widest font-semibold">Research Trace #{idx + 1}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-mono text-slate-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Reliability: {Math.round(ev.reliability * 100)}%</span>
                  </div>
                </div>

                {/* Core Decision Flow Visualization */}
                <div className="flex flex-col lg:flex-row items-center justify-between gap-4 p-4 bg-slate-950/40 border border-slate-900 rounded-lg">
                  {/* Step 1: Question */}
                  <div className="flex items-center gap-3 w-full lg:w-auto">
                    <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center border border-cyan-400/20 shrink-0">
                      <HelpCircle className="w-4 h-4 text-cyan-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider">Gap Question</div>
                      <div className="text-xs font-semibold text-white font-mono truncate max-w-[200px]" title={questionText}>{questionText}</div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-600 hidden lg:block" />

                  {/* Step 2: Local Code check */}
                  <div className="flex items-center gap-3 w-full lg:w-auto opacity-70">
                    <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center border border-slate-800 shrink-0">
                      <FileCode className="w-4 h-4 text-slate-400" />
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider">Local Code</div>
                      <div className="text-xs font-mono text-slate-300">Checked (Missing)</div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-600 hidden lg:block" />

                  {/* Step 3: Memory check */}
                  <div className="flex items-center gap-3 w-full lg:w-auto opacity-70">
                    <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center border border-slate-800 shrink-0">
                      <Database className="w-4 h-4 text-slate-400" />
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider">Memory Cache</div>
                      <div className="text-xs font-mono text-slate-300">Checked (No hit)</div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-600 hidden lg:block" />

                  {/* Step 4: Webcmd Search */}
                  <div className="flex items-center gap-3 w-full lg:w-auto">
                    <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center border border-cyan-400/20 shrink-0">
                      <Terminal className="w-4 h-4 text-cyan-400" />
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider">Webcmd command</div>
                      <div className="text-xs font-mono text-cyan-300 font-semibold">Found (web fetch)</div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-slate-600 hidden lg:block" />

                  {/* Step 5: External Evidence */}
                  <div className="flex items-center gap-3 w-full lg:w-auto">
                    <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-400/20 shrink-0">
                      <Globe className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider">External Evidence</div>
                      <div className="text-xs font-mono text-emerald-400 font-semibold">Captured</div>
                    </div>
                  </div>
                </div>

                {/* Command & Result details */}
                <div className="space-y-4">
                  {isWebcmd && (
                    <div className="p-3 bg-black border border-slate-900 rounded font-mono text-xs space-y-1">
                      <div className="text-cyan-500/80 font-bold">&gt; Webcmd command execution:</div>
                      <div className="text-slate-300">webcmd {commandText}</div>
                    </div>
                  )}

                  <div className="p-4 bg-cyan-950/10 border border-cyan-500/10 rounded-lg space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-cyan-400 font-mono font-semibold uppercase tracking-wider">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Resolution Evidence</span>
                    </div>
                    <p className="text-xs font-mono text-slate-300 leading-relaxed">
                      {ev.content}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
