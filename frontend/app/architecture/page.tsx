"use client";

import { useEffect, useState } from "react";
import { api, Repository, ArchitectureNode, ArchitectureEdge } from "@/lib/api";
import { 
  ReactFlow, 
  Background, 
  Controls, 
  useNodesState, 
  useEdgesState,
  MarkerType
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { 
  Server, 
  Database, 
  Code, 
  ExternalLink,
  ShieldCheck,
  CheckCircle,
  HelpCircle,
  AlertTriangle,
  Info
} from "lucide-react";

export default function ArchitecturePage() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [selectedNode, setSelectedNode] = useState<ArchitectureNode | null>(null);
  
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  useEffect(() => {
    async function loadRepos() {
      try {
        const repos = await api.listRepositories();
        setRepositories(repos);
        if (repos.length > 0) {
          // Select last active repository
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
      loadArchitecture(selectedRepoId);
    }
  }, [selectedRepoId]);

  async function loadArchitecture(repoId: number) {
    setLoading(true);
    try {
      const data = await api.getRepositoryArchitecture(repoId);
      
      // Calculate coordinates dynamically
      const typeCounts: Record<string, number> = {};
      const formattedNodes = data.nodes.map((node) => {
        const type = node.type.toLowerCase();
        let y = 300;
        if (type === "frontend") y = 60;
        else if (type === "backend") y = 200;
        else if (type === "services" || type === "modules") y = 340;
        else if (type === "databases" || type === "queues" || type === "workers") y = 480;
        else y = 620; // external APIs or others
        
        const count = typeCounts[type] || 0;
        typeCounts[type] = count + 1;
        const x = 100 + count * 260;
        
        // Pick badge color based on node type
        let borderColor = "rgba(6, 182, 212, 0.4)";
        let glowColor = "0 0 10px rgba(6, 182, 212, 0.25)";
        if (type === "databases") {
          borderColor = "rgba(245, 158, 11, 0.5)";
          glowColor = "0 0 10px rgba(245, 158, 11, 0.25)";
        } else if (type === "frontend") {
          borderColor = "rgba(16, 185, 129, 0.5)";
          glowColor = "0 0 10px rgba(16, 185, 129, 0.25)";
        } else if (type === "external apis") {
          borderColor = "rgba(139, 92, 246, 0.5)";
          glowColor = "0 0 10px rgba(139, 92, 246, 0.25)";
        }

        return {
          id: node.id,
          position: { x, y },
          data: { label: node.name, ...node },
          style: {
            background: "rgba(10, 15, 30, 0.95)",
            color: "#ffffff",
            border: `1px solid ${borderColor}`,
            borderRadius: "10px",
            boxShadow: glowColor,
            padding: "12px",
            fontFamily: "monospace",
            fontSize: "12px",
            width: "220px",
            cursor: "pointer",
            transition: "all 0.2s"
          },
        };
      });

      const formattedEdges = data.edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.type,
        animated: true,
        style: { stroke: "rgba(6, 182, 212, 0.5)", strokeWidth: 1.5 },
        labelStyle: { fill: "#a5f3fc", fontSize: 9, fontFamily: "monospace", fillOpacity: 0.8 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "rgba(6, 182, 212, 0.5)",
        },
        data: edge
      }));

      setNodes(formattedNodes);
      setEdges(formattedEdges);
      
      // Auto-select first node if available
      if (data.nodes.length > 0) {
        setSelectedNode(data.nodes[0]);
      } else {
        setSelectedNode(null);
      }
    } catch (err) {
      console.error("Failed to load architecture graph:", err);
      setNodes([]);
      setEdges([]);
      setSelectedNode(null);
    } finally {
      setLoading(false);
    }
  }

  async function triggerAnalysis() {
    if (selectedRepoId === null) return;
    setAnalyzing(true);
    try {
      await api.analyzeRepository(selectedRepoId);
      // Wait a moment then reload
      setTimeout(() => {
        loadArchitecture(selectedRepoId);
        setAnalyzing(false);
      }, 3000);
    } catch (err) {
      console.error("Analysis trigger failed:", err);
      setAnalyzing(false);
    }
  }

  const activeRepo = repositories.find(r => r.id === selectedRepoId);

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] space-y-6 animate-fade-in pr-2">
      {/* Top Controls Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-cyan-500/10">
        <div>
          <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Visualization</span>
          <h1 className="text-3xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-0.5">Architecture Explorer</h1>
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

          <button
            onClick={triggerAnalysis}
            disabled={analyzing || selectedRepoId === null}
            className="flex items-center gap-2 bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/30 hover:border-cyan-400 text-cyan-400 font-mono text-xs px-4 py-2 rounded-lg transition-all duration-200 glow-border-cyan disabled:opacity-50"
          >
            {analyzing ? "ANALYZING..." : "RE-ANALYZE REPO"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center font-mono text-slate-400 text-sm">
          Generating architecture graph...
        </div>
      ) : nodes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 p-8 glass-panel rounded-xl">
          <AlertTriangle className="w-12 h-12 text-amber-500" />
          <h3 className="text-lg font-mono text-white font-semibold">No Architecture Data Persisted</h3>
          <p className="text-sm font-mono text-slate-400 max-w-md">
            This repository has not been processed through the Phase 2 AI Agents mapping pipeline. Click Analyze below to start.
          </p>
          <button
            onClick={triggerAnalysis}
            disabled={analyzing}
            className="bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 px-5 py-2.5 rounded-lg font-mono text-xs glow-border-cyan"
          >
            {analyzing ? "Analyzing Codebase..." : "Trigger AI Agents Analysis"}
          </button>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-0">
          {/* React Flow Box */}
          <div className="lg:col-span-2 relative glass-panel rounded-xl overflow-hidden h-[550px] lg:h-full border border-cyan-500/10">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={(_, node) => {
                setSelectedNode(node.data as ArchitectureNode);
              }}
              fitView
              minZoom={0.2}
              maxZoom={1.5}
            >
              <Background color="#22d3ee" opacity={0.05} gap={16} />
              <Controls className="!bg-slate-950 !border-cyan-500/30 !text-white [&>button]:!border-cyan-500/10 hover:[&>button]:!bg-cyan-500/10" />
            </ReactFlow>
            <div className="absolute top-4 left-4 p-2 bg-slate-950/80 border border-cyan-500/20 rounded font-mono text-[10px] text-cyan-400 pointer-events-none">
              Tiers: Frontend → Backend → Modules/Services → Databases
            </div>
          </div>

          {/* Node detail side panel */}
          <div className="glass-panel p-6 rounded-xl flex flex-col min-h-0 overflow-y-auto border border-cyan-500/10 space-y-6">
            {selectedNode ? (
              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-950/40 text-cyan-400 uppercase tracking-widest">
                      {selectedNode.type}
                    </span>
                    <div className="flex items-center gap-1.5 text-xs font-mono text-slate-400">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{Math.round(selectedNode.confidence * 100)}% confidence</span>
                    </div>
                  </div>
                  <h2 className="text-xl font-bold font-mono text-white mt-2 truncate">{selectedNode.name}</h2>
                </div>

                {/* Responsibility description */}
                <div className="p-3 bg-cyan-950/15 border border-cyan-500/10 rounded-lg">
                  <h4 className="text-xs font-mono text-cyan-400 font-semibold uppercase tracking-wider mb-1">Core Responsibility</h4>
                  <p className="text-xs font-mono text-slate-300 leading-relaxed">
                    {selectedNode.responsibility}
                  </p>
                </div>

                {/* Grid: Callers, Callees & Dependencies */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-1.5">Callers</h4>
                    {selectedNode.callers && selectedNode.callers.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.callers.map(c => (
                          <span key={c} className="text-[9px] font-mono bg-slate-900 border border-slate-800 text-slate-300 px-1.5 py-0.5 rounded">
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-600">None detected</span>
                    )}
                  </div>

                  <div>
                    <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-1.5">Callees</h4>
                    {selectedNode.callees && selectedNode.callees.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.callees.map(c => (
                          <span key={c} className="text-[9px] font-mono bg-slate-900 border border-slate-800 text-slate-300 px-1.5 py-0.5 rounded">
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-600">None detected</span>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-1.5">Package Dependencies</h4>
                  {selectedNode.dependencies && selectedNode.dependencies.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {selectedNode.dependencies.map(d => (
                        <span key={d} className="text-[9px] font-mono bg-cyan-950/20 border border-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded">
                          {d}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] font-mono text-slate-600">No external dependencies</span>
                  )}
                </div>

                {/* Intent Details: Facts, Inferences, etc. */}
                {(selectedNode.verified_facts?.length > 0 || selectedNode.inferences?.length > 0) && (
                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <h4 className="text-xs font-mono text-slate-400 font-semibold uppercase tracking-wider">Subsystem Intel</h4>
                    
                    {selectedNode.verified_facts?.map((fact, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs font-mono text-slate-300">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                        <span>{fact}</span>
                      </div>
                    ))}

                    {selectedNode.inferences?.map((inf, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs font-mono text-slate-300">
                        <Info className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                        <span>{inf}</span>
                      </div>
                    ))}

                    {selectedNode.assumptions?.map((ass, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs font-mono text-slate-400">
                        <HelpCircle className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span className="italic">Assumption: {ass}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Evidence Tracking */}
                {selectedNode.evidence && selectedNode.evidence.length > 0 && (
                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <h4 className="text-xs font-mono text-slate-400 font-semibold uppercase tracking-wider">Supporting Evidence</h4>
                    <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
                      {selectedNode.evidence.map((ev, idx) => (
                        <div key={idx} className="p-2 bg-slate-950 border border-slate-800 rounded font-mono text-[10px] space-y-1">
                          <div className="flex justify-between items-center text-slate-500">
                            <span className="text-cyan-500/80">{ev.source_type}</span>
                            <span>{ev.source_reference}</span>
                          </div>
                          <p className="text-slate-300 leading-normal">{ev.content}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center font-mono text-slate-500 text-xs">
                Select a component node to view detailing intelligence
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
