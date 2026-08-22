"use client";

import { useEffect, useState, useRef } from "react";
import { api, Repository } from "@/lib/api";
import { 
  AlertTriangle, 
  Send, 
  Cpu, 
  FileText, 
  Activity, 
  CheckCircle,
  HelpCircle,
  Clock,
  Layers,
  ArrowRight,
  ShieldCheck,
  ShieldX,
  RefreshCw,
  Terminal,
  BookOpen,
  Eye,
  Check,
  X
} from "lucide-react";

interface Incident {
  id: number;
  repository_id: number;
  title: string;
  description: string;
  logs?: string;
  stack_trace?: string;
  test_output?: string;
  status: "open" | "investigating" | "resolved" | "failed";
  workflow_status: "IDLE" | "ANALYZING" | "RESEARCHING" | "DEBUGGING" | "TESTING" | "AWAITING_APPROVAL" | "COMPLETED" | "FAILED";
  affected_components: string[];
  architecture_context: Record<string, any>;
  dependencies: Array<{ source_file: string; target_file: string; type: string }>;
  evidence_collected: Array<{ evidence_id: string; source_type: string; content: string }>;
  research_questions: string[];
  hypotheses: Array<{
    hypothesis_id: str;
    description: string;
    supporting_evidence: string[];
    contradicting_evidence: string[];
    confidence: number;
    verification_step: string;
  }>;
  root_cause_state?: "VERIFIED" | "HIGH_CONFIDENCE" | "INSUFFICIENT_EVIDENCE" | "REJECTED";
  root_cause_summary?: string;
  fix_plan?: {
    affected_files: string[];
    proposed_changes: string[];
    reason: string;
    expected_behavior: string;
    regression_risks: string[];
    tests_required: string[];
  };
  fix_plan_status: "DRAFT" | "AWAITING_APPROVAL" | "APPROVED" | "REJECTED";
  test_results?: {
    status: "PASS" | "FAIL" | "UNSTABLE" | "NOT_RUN";
    stdout: string;
    stderr: string;
    detected_regressions: string[];
    suggested_missing_tests: string[];
  };
  resolution_summary?: string;
  created_at: string;
}

interface LogEvent {
  event: string;
  status: string;
  message: string;
  timestamp: string;
}

export default function IncidentCenter() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Submit Form State
  const [title, setTitle] = useState("Stripe webhook verification crash");
  const [description, setDescription] = useState("Webhook route returns 500 when receiving event triggers from Stripe test suite. Cannot process payments.");
  const [logs, setLogs] = useState("stripe.error.SignatureVerificationError: Invalid signature\n  at webhook verification check in payment_service.py");
  const [stackTrace, setStackTrace] = useState("Traceback (most recent call last):\n  File \"app/main.py\", line 124, in verify_event\n    stripe.Webhook.construct_event(payload, sig, secret)\nstripe.error.SignatureVerificationError: Invalid signature");
  const [testOutput, setTestOutput] = useState("FAILED tests/test_payment.py::test_stripe_webhook_flow - Exception raised");
  
  const [submitting, setSubmitting] = useState(false);
  const [workflowEvents, setWorkflowEvents] = useState<LogEvent[]>([]);
  
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    async function loadInitial() {
      try {
        const repos = await api.listRepositories();
        setRepositories(repos);
        if (repos.length > 0) {
          setSelectedRepoId(repos[repos.length - 1].id);
        }
        await loadIncidents();
      } catch (err) {
        console.error("Failed to load initial data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadInitial();
  }, []);

  async function loadIncidents() {
    try {
      const list = await fetch("http://127.0.0.1:8000/incidents").then(r => r.json() as Promise<Incident[]>);
      setIncidents(list);
      if (list.length > 0 && selectedIncidentId === null) {
        setSelectedIncidentId(list[list.length - 1].id);
      }
    } catch (err) {
      console.error("Failed to load incidents:", err);
    }
  }

  const selectedIncident = incidents.find(i => i.id === selectedIncidentId);

  // Subscribe to SSE stream when selection changes or is running
  useEffect(() => {
    if (selectedIncidentId === null) return;
    
    // Close existing
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setWorkflowEvents([]);

    // Open connection
    const es = new EventSource(`http://127.0.0.1:8000/workflows/${selectedIncidentId}/stream`);
    eventSourceRef.current = es;

    const handleEvent = (event_type: string, dataStr: string) => {
      try {
        const data = JSON.parse(dataStr);
        setWorkflowEvents(prev => [
          ...prev, 
          {
            event: event_type,
            status: data.status,
            message: data.message,
            timestamp: new Date().toLocaleTimeString()
          }
        ]);
      } catch (err) {
        console.error("Failed parsing SSE event:", err);
      }
    };

    // Bind listener events
    const eventTypes = [
      "CONNECTED", "AGENT_STARTED", "AGENT_COMPLETED", "AGENT_FAILED",
      "EVIDENCE_ADDED", "RESEARCH_REQUIRED", "HYPOTHESIS_CREATED",
      "HYPOTHESIS_REJECTED", "ROOT_CAUSE_FOUND", "FIX_AWAITING_APPROVAL",
      "TEST_STARTED", "TEST_COMPLETED"
    ];
    eventTypes.forEach(et => {
      es.addEventListener(et, (e) => handleEvent(et, e.data));
    });

    es.onerror = () => {
      logger.warning("SSE Stream closed or disconnected.");
    };

    return () => {
      es.close();
    };
  }, [selectedIncidentId]);

  // General Status Polling
  useEffect(() => {
    const isRunning = incidents.some(i => i.status === "investigating" || i.workflow_status === "TESTING");
    let interval: NodeJS.Timeout;
    if (isRunning) {
      interval = setInterval(async () => {
        try {
          const list = await fetch("http://127.0.0.1:8000/incidents").then(r => r.json() as Promise<Incident[]>);
          setIncidents(list);
        } catch (err) {
          console.error("Incident polling error:", err);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [incidents]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedRepoId === null) return;
    setSubmitting(true);
    try {
      const res = await fetch("http://127.0.0.1:8000/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repository_id: selectedRepoId,
          title,
          description,
          logs,
          stack_trace: stackTrace,
          test_output: testOutput
        })
      }).then(r => r.json() as Promise<Incident>);
      
      setTitle("");
      setDescription("");
      setLogs("");
      setStackTrace("");
      setTestOutput("");
      
      await loadIncidents();
      setSelectedIncidentId(res.id);
    } catch (err) {
      console.error("Failed to submit incident:", err);
    } finally {
      setSubmitting(false);
    }
  }

  async function triggerInvestigation(id: number) {
    setWorkflowEvents([]);
    try {
      await fetch(`http://127.0.0.1:8000/incidents/${id}/investigate`, { method: "POST" });
      await loadIncidents();
    } catch (err) {
      console.error("Failed to start investigation:", err);
    }
  }

  async function approveFix(id: number) {
    try {
      await fetch(`http://127.0.0.1:8000/incidents/${id}/approve-fix`, { method: "POST" });
      await loadIncidents();
    } catch (err) {
      console.error("Failed to approve fix:", err);
    }
  }

  async function rejectFix(id: number) {
    try {
      await fetch(`http://127.0.0.1:8000/incidents/${id}/reject-fix`, { method: "POST" });
      await loadIncidents();
    } catch (err) {
      console.error("Failed to reject fix:", err);
    }
  }

  return (
    <div className="space-y-8 animate-fade-in pr-2 h-[calc(100vh-4rem)] flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-cyan-500/10 shrink-0">
        <div>
          <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Telemetry Control Center</span>
          <h1 className="text-3xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-0.5">Incident Center</h1>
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

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 flex-1 min-h-0">
        {/* Left col: Submit form & telemetry feed list */}
        <div className="space-y-6 flex flex-col min-h-0 overflow-y-auto lg:h-[calc(100vh-10rem)]">
          {/* Submit form */}
          <form onSubmit={handleSubmit} className="glass-panel p-4 rounded-xl border-cyan-500/10 space-y-3 shrink-0">
            <h3 className="font-mono text-sm text-white font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>Report Runtime Failure</span>
            </h3>

            <div className="space-y-2 font-mono text-[10px]">
              <div>
                <input
                  type="text"
                  placeholder="Incident Title..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-900 text-white rounded px-2.5 py-1.5 outline-none focus:border-cyan-500/40"
                  required
                />
              </div>
              <div>
                <textarea
                  placeholder="Bug description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-900 text-white rounded px-2.5 py-1.5 outline-none focus:border-cyan-500/40 h-16"
                  required
                />
              </div>
              <div>
                <textarea
                  placeholder="Logs..."
                  value={logs}
                  onChange={(e) => setLogs(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-900 text-white rounded px-2.5 py-1.5 outline-none focus:border-cyan-500/40 h-16"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || selectedRepoId === null}
              className="w-full flex items-center justify-center gap-1.5 bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-400 font-mono text-[10px] py-2 rounded transition-all disabled:opacity-50"
            >
              <Send className="w-3 h-3" />
              {submitting ? "SUBMITTING..." : "SUBMIT INCIDENT"}
            </button>
          </form>

          {/* Telemetry list */}
          <div className="glass-panel p-4 rounded-xl border border-cyan-500/10 flex-1 flex flex-col min-h-0 overflow-y-auto">
            <h3 className="font-mono text-sm text-white font-semibold flex items-center gap-2 pb-3 border-b border-cyan-500/5 shrink-0">
              <FileText className="w-4 h-4 text-cyan-400" />
              <span>Telemetry Feed</span>
            </h3>
            <div className="flex-1 overflow-y-auto space-y-3 mt-3 pr-1">
              {incidents.length === 0 ? (
                <div className="text-center py-8 text-slate-500 font-mono text-xs">
                  No telemetry logged.
                </div>
              ) : (
                incidents.map((inc) => (
                  <div
                    key={inc.id}
                    onClick={() => setSelectedIncidentId(inc.id)}
                    className={`p-3 rounded-lg border font-mono text-xs cursor-pointer transition-all ${
                      selectedIncidentId === inc.id
                        ? "bg-cyan-950/10 border-cyan-500/40 text-white glow-border-cyan"
                        : "bg-slate-950/20 border-slate-900 text-slate-400 hover:border-slate-800"
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <span className="font-semibold truncate max-w-[90px]">{inc.title}</span>
                      <span className={`text-[8px] font-semibold px-1 py-0.5 rounded uppercase ${
                        inc.status === "resolved" ? "bg-emerald-500/5 border border-emerald-500/20 text-emerald-400" :
                        inc.status === "investigating" ? "bg-cyan-500/5 border border-cyan-500/20 text-cyan-400 animate-pulse" :
                        inc.status === "failed" ? "bg-rose-500/5 border border-rose-500/20 text-rose-400" :
                        "bg-slate-900 border border-slate-800 text-slate-500"
                      }`}>
                        {inc.status}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-[8px] text-slate-500 mt-2">
                      <div className="flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{new Date(inc.created_at).toLocaleTimeString()}</span>
                      </div>
                      <span className="text-cyan-400/80">{inc.workflow_status}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right 3 cols: Full workflow timeline debugger details */}
        <div className="lg:col-span-3 glass-panel p-6 rounded-xl border border-cyan-500/10 flex flex-col min-h-0 lg:h-[calc(100vh-10rem)] overflow-y-auto">
          {selectedIncident ? (
            <div className="space-y-6">
              {/* Telemetry Header */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-cyan-500/5 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500">INCIDENT ID #{selectedIncident.id}</span>
                    <span className={`text-[9px] font-semibold px-2 py-0.5 rounded uppercase bg-cyan-950/40 border border-cyan-500/20 text-cyan-400`}>
                      Lifecycle: {selectedIncident.workflow_status}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold font-mono text-white mt-1">{selectedIncident.title}</h2>
                </div>

                {selectedIncident.status === "open" && (
                  <button
                    onClick={() => triggerInvestigation(selectedIncident.id)}
                    className="flex items-center gap-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 px-4 py-2 rounded font-mono text-xs uppercase"
                  >
                    <Activity className="w-4 h-4" />
                    Start Lifecycle
                  </button>
                )}
              </div>

              {/* Real-time Workflows console streaming log */}
              {workflowEvents.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Real-time Workflow Monitor Feed</span>
                  </h4>
                  <div className="bg-black/85 border border-slate-900 rounded p-3 font-mono text-[10px] space-y-1.5 max-h-[140px] overflow-y-auto leading-relaxed">
                    {workflowEvents.map((evt, idx) => (
                      <div key={idx} className="flex gap-2">
                        <span className="text-slate-500">[{evt.timestamp}]</span>
                        <span className="text-cyan-400 font-semibold">&gt; {evt.event}:</span>
                        <span className="text-slate-300">{evt.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mapped components */}
              {selectedIncident.affected_components && selectedIncident.affected_components.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Affected Architecture</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedIncident.affected_components.map(c => (
                      <span key={c} className="flex items-center gap-1 px-2.5 py-1 bg-cyan-950/20 border border-cyan-500/20 text-cyan-300 font-mono text-xs rounded-lg">
                        <Layers className="w-3.5 h-3.5 text-cyan-400" />
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Gaps detected */}
              {selectedIncident.research_questions && selectedIncident.research_questions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Identified Knowledge Gaps</h4>
                  <div className="space-y-2">
                    {selectedIncident.research_questions.map((q, idx) => (
                      <div key={idx} className="flex items-start gap-2 p-2 bg-slate-950 border border-slate-900 rounded font-mono text-xs text-slate-300">
                        <HelpCircle className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
                        <span>{q}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hypotheses Matrix */}
              {selectedIncident.hypotheses && selectedIncident.hypotheses.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Evidence-Based hypotheses matrix</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {selectedIncident.hypotheses.map((h) => (
                      <div key={h.hypothesis_id} className="p-4 bg-slate-950/60 border border-slate-900 rounded-xl space-y-3 font-mono text-xs">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-cyan-400 text-sm">{h.hypothesis_id}</span>
                          <span className="text-[10px] bg-cyan-500/10 text-cyan-400 px-2 py-0.5 rounded">
                            Confidence: {int(h.confidence * 100)}%
                          </span>
                        </div>
                        <p className="text-slate-300 leading-normal">{h.description}</p>
                        
                        <div className="space-y-1 text-[10px] text-slate-400">
                          <div>
                            <span className="text-emerald-400 font-semibold">Supporting:</span>{" "}
                            {h.supporting_evidence.length > 0 ? h.supporting_evidence.join(", ") : "None"}
                          </div>
                          <div>
                            <span className="text-rose-400 font-semibold">Contradicting:</span>{" "}
                            {h.contradicting_evidence.length > 0 ? h.contradicting_evidence.join(", ") : "None"}
                          </div>
                          <div className="pt-2 border-t border-slate-900 mt-2 text-slate-400">
                            <span className="text-cyan-400">Verify Action:</span> {h.verification_step}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Root Cause Verdict */}
              {selectedIncident.root_cause_state && (
                <div className="p-4 bg-slate-950 border border-slate-900 rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Root Cause evaluation Verdict</h4>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      selectedIncident.root_cause_state === "VERIFIED" ? "bg-emerald-500/10 text-emerald-400" :
                      selectedIncident.root_cause_state === "HIGH_CONFIDENCE" ? "bg-cyan-500/10 text-cyan-400" :
                      "bg-amber-500/10 text-amber-400"
                    }`}>
                      {selectedIncident.root_cause_state}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-slate-300 leading-relaxed">
                    {selectedIncident.root_cause_summary}
                  </p>
                </div>
              )}

              {/* Proposed Fix Plan patch preview */}
              {selectedIncident.fix_plan && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-950 border border-slate-900 rounded-xl space-y-3 font-mono text-xs">
                    <h4 className="text-[10px] text-slate-400 uppercase tracking-wider">Proposed non-destructive Fix Plan</h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <div className="text-[10px] text-slate-400">AFFECTED FILES</div>
                        <div className="pl-2 mt-1 space-y-1 text-slate-200">
                          {selectedIncident.fix_plan.affected_files.map(f => (
                            <div key={f} className="flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5 text-cyan-400" />
                              {f}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400 font-semibold text-rose-400">REGRESSION RISKS</div>
                        <div className="pl-2 mt-1 space-y-1 text-slate-300">
                          {selectedIncident.fix_plan.regression_risks.map(r => (
                            <div key={r}>• {r}</div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] text-slate-400">PROPOSED CHANGES DIFF PREVIEW</div>
                      <div className="bg-black/90 p-3 rounded text-[10px] space-y-1 text-emerald-400 border border-slate-900 max-h-[140px] overflow-y-auto">
                        {selectedIncident.fix_plan.proposed_changes.map((change, idx) => (
                          <div key={idx} className="whitespace-pre-wrap">{change}</div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Human approval system component */}
                  {selectedIncident.fix_plan_status === "AWAITING_APPROVAL" && (
                    <div className="p-4 bg-cyan-950/15 border border-cyan-500/20 rounded-xl flex flex-col md:flex-row items-center justify-between gap-4">
                      <div className="font-mono text-xs space-y-1">
                        <h4 className="font-bold text-cyan-400 flex items-center gap-1">
                          <ShieldCheck className="w-4 h-4 text-emerald-400" />
                          <span>Human-in-the-loop Approval required</span>
                        </h4>
                        <p className="text-slate-300">Review diff changes. Approve to authorize Test Agent verification run.</p>
                      </div>
                      <div className="flex gap-3 shrink-0">
                        <button
                          onClick={() => approveFix(selectedIncident.id)}
                          className="flex items-center gap-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-4 py-2 rounded font-mono text-xs uppercase"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve Fix
                        </button>
                        <button
                          onClick={() => rejectFix(selectedIncident.id)}
                          className="flex items-center gap-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 px-4 py-2 rounded font-mono text-xs uppercase"
                        >
                          <X className="w-3.5 h-3.5" /> Reject Fix
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedIncident.fix_plan_status === "APPROVED" && (
                    <div className="p-3 bg-emerald-950/10 border border-emerald-500/20 rounded-lg text-emerald-400 font-mono text-xs flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Proposed fix plan APPROVED by developer. Sandboxed tests scheduled.</span>
                    </div>
                  )}

                  {selectedIncident.fix_plan_status === "REJECTED" && (
                    <div className="p-3 bg-rose-950/10 border border-rose-500/20 rounded-lg text-rose-400 font-mono text-xs flex items-center gap-2">
                      <ShieldX className="w-4 h-4" />
                      <span>Proposed fix plan REJECTED by developer. Debugging stopped.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Test Agent verification results */}
              {selectedIncident.test_results && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-950 border border-slate-900 rounded-xl space-y-3 font-mono text-xs">
                    <div className="flex justify-between items-center">
                      <h4 className="text-[10px] text-slate-400 uppercase tracking-wider">Test Agent execution results</h4>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        selectedIncident.test_results.status === "PASS" ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"
                      }`}>
                        {selectedIncident.test_results.status}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] text-slate-400">Captured stdout/stderr Console logs</div>
                      <div className="bg-black/90 p-3 rounded text-[9px] text-slate-300 border border-slate-900 max-h-[140px] overflow-y-auto whitespace-pre font-mono leading-relaxed">
                        {selectedIncident.test_results.stdout || selectedIncident.test_results.stderr || "[No output captured]"}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Resolution Summary block */}
              {selectedIncident.status === "resolved" && selectedIncident.resolution_summary && (
                <div className="p-4 bg-cyan-950/15 border border-cyan-500/20 rounded-xl space-y-2">
                  <h3 className="font-mono text-xs font-semibold text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>Resolution Summary</span>
                  </h3>
                  <p className="font-mono text-xs text-slate-200 leading-relaxed">
                    {selectedIncident.resolution_summary}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center font-mono text-slate-500 text-xs">
              Select or submit an incident failure report to trace the autonomous debugging lifecycle
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Simple integer parser check
function int(val: any) {
  const parsed = parseInt(val, 10);
  return isNaN(parsed) ? 0 : parsed;
}
