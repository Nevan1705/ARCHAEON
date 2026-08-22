/**
 * Backend bridge. Base URL is env-driven so the app is not welded to
 * localhost, and every raw fetch in the UI now routes through here.
 */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";

export interface Repository {
  id: number;
  name: string;
  path: string;
  status: string;
  file_count: number;
  languages: Record<string, number>;
  configuration_files: string[];
  test_directories: string[];
  created_at: string;
  error_message?: string;
  scanner_status?: string;
  explorer_status?: string;
  analyzer_status?: string;
  mapper_status?: string;
  intent_status?: string;
  agent_activity_summary?: string;
}

export interface TreeNode {
  name: string;
  path: string;
  is_dir: boolean;
  size: number;
  children?: TreeNode[];
}

export interface FileAnalysis {
  imports: string[];
  functions: string[];
  classes: string[];
  exports: string[];
  lines_of_code: number;
  entry_point_score: number;
}

export interface EvidenceItem {
  evidence_id: string;
  source_type: string;
  source_reference: string;
  content: string;
  reliability: number;
}

export interface ArchitectureNode {
  id: string;
  name: string;
  type: string;
  responsibility: string;
  confidence: number;
  verified_facts: string[];
  inferences: string[];
  assumptions: string[];
  unknowns: string[];
  dependencies: string[];
  callers: string[];
  callees: string[];
  evidence: EvidenceItem[];
}

export interface ArchitectureEdge {
  id: string;
  source: string;
  target: string;
  source_name: string;
  target_name: string;
  type: string;
  confidence: number;
  evidence: EvidenceItem[];
}

export interface ArchitectureData {
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
}

export interface KnowledgeComponent {
  name: string;
  type: string;
  responsibility: string;
  verified_facts: string[];
  inferences: string[];
  confidence: number;
}

export interface KnowledgeRelationship {
  source_component_name: string;
  target_component_name: string;
  type: string;
  confidence: number;
}

export interface KnowledgeDependency {
  source_file: string;
  target_file: string;
  type: string;
  confidence: number;
}

export interface KnowledgeItemDetail {
  key: string;
  value: unknown;
  type: string;
}

export interface KnowledgeData {
  components: KnowledgeComponent[];
  relationships: KnowledgeRelationship[];
  dependencies: KnowledgeDependency[];
  evidence: EvidenceItem[];
  knowledge_items: KnowledgeItemDetail[];
  confidence: number;
}

export type WorkflowStatus =
  | "IDLE" | "ANALYZING" | "RESEARCHING" | "DEBUGGING"
  | "TESTING" | "AWAITING_APPROVAL" | "COMPLETED" | "FAILED";

export interface Hypothesis {
  hypothesis_id: string;
  description: string;
  supporting_evidence: string[];
  contradicting_evidence: string[];
  confidence: number;
  verification_step: string;
}

export interface FixPlan {
  affected_files: string[];
  proposed_changes: string[];
  reason: string;
  expected_behavior: string;
  regression_risks: string[];
  tests_required: string[];
}

export interface TestResults {
  status: "PASS" | "FAIL" | "UNSTABLE" | "NOT_RUN";
  stdout: string;
  stderr: string;
  detected_regressions: string[];
  suggested_missing_tests: string[];
}

export interface Incident {
  id: number;
  repository_id: number;
  title: string;
  description: string;
  logs?: string;
  stack_trace?: string;
  test_output?: string;
  status: "open" | "investigating" | "resolved" | "failed";
  workflow_status: WorkflowStatus;
  affected_components: string[];
  architecture_context: Record<string, unknown>;
  dependencies: Array<{ source_file: string; target_file: string; type: string }>;
  evidence_collected: EvidenceItem[];
  research_questions: string[];
  hypotheses: Hypothesis[];
  root_cause_state?: "VERIFIED" | "HIGH_CONFIDENCE" | "INSUFFICIENT_EVIDENCE" | "REJECTED";
  root_cause_summary?: string;
  fix_plan?: FixPlan;
  fix_plan_status: "DRAFT" | "AWAITING_APPROVAL" | "APPROVED" | "REJECTED";
  test_results?: TestResults;
  resolution_summary?: string;
  created_at: string;
}

export interface WebcmdStatus {
  installed: boolean;
  version: string;
  adapters: string[];
  external_clis: string[];
  commands: Record<string, string[]>;
}

export interface WorkflowItem {
  workflow_id: string;
  surface: string;
  goal: string;
  command: string[];
  verification_status: string;
  last_used_at: string;
}

export interface WebcmdExecution {
  id: string;
  repository_id: number | null;
  command: string[];
  goal: string;
  caller: string;
  status: "RUNNING" | "SUCCESS" | "FAILED";
  started_at: string;
  finished_at: string | null;
  exit_code: number | null;
  duration_ms: number;
  stdout_preview: string;
  stderr_preview: string;
}

export interface WebcmdRunResult {
  stdout?: string;
  stderr?: string;
  exit_code: number;
  parsed_json?: unknown;
  duration_ms?: number;
  caller?: string;
}

export async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) },
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}) as { detail?: string });
    throw new Error(errData.detail || `Request failed (${res.status})`);
  }

  return (await res.json()) as T;
}

export const api = {
  getHealth: () => fetchApi<{ status: string; service: string }>("/health"),

  listRepositories: () => fetchApi<Repository[]>("/repositories"),
  getRepository: (id: number) => fetchApi<Repository>(`/repositories/${id}`),
  getRepositoryTree: (id: number) => fetchApi<TreeNode>(`/repositories/${id}/tree`),
  getFileAnalysis: (id: number, filePath: string) =>
    fetchApi<FileAnalysis>(`/repositories/${id}/file?path=${encodeURIComponent(filePath)}`),
  ingestRepository: (path: string) =>
    fetchApi<Repository>("/repositories", { method: "POST", body: JSON.stringify({ path }) }),
  analyzeRepository: (id: number) =>
    fetchApi<{ status: string }>(`/repositories/${id}/analyze`, { method: "POST" }),

  getRepositoryArchitecture: (id: number) => fetchApi<ArchitectureData>(`/repositories/${id}/architecture`),
  getRepositoryKnowledge: (id: number) => fetchApi<KnowledgeData>(`/repositories/${id}/knowledge`),
  getRepositoryEvidence: (id: number) => fetchApi<EvidenceItem[]>(`/repositories/${id}/evidence`),

  listIncidents: () => fetchApi<Incident[]>("/incidents"),
  createIncident: (payload: {
    repository_id: number;
    title: string;
    description: string;
    logs?: string;
    stack_trace?: string;
    test_output?: string;
  }) => fetchApi<Incident>("/incidents", { method: "POST", body: JSON.stringify(payload) }),
  investigateIncident: (id: number) => fetchApi<unknown>(`/incidents/${id}/investigate`, { method: "POST" }),
  approveFix: (id: number) => fetchApi<unknown>(`/incidents/${id}/approve-fix`, { method: "POST" }),
  rejectFix: (id: number) => fetchApi<unknown>(`/incidents/${id}/reject-fix`, { method: "POST" }),

  getWebcmdStatus: (repoId: number) => fetchApi<WebcmdStatus>(`/repositories/${repoId}/webcmd/status`),
  getWebcmdWorkflows: (repoId: number) => fetchApi<WorkflowItem[]>(`/repositories/${repoId}/webcmd/workflows`),
  getWebcmdHistory: (repoId: number) => fetchApi<WebcmdExecution[]>(`/repositories/${repoId}/webcmd/history`),
  runWebcmd: (repoId: number, args: string[], goal: string) =>
    fetchApi<WebcmdRunResult>(`/repositories/${repoId}/webcmd/run`, {
      method: "POST",
      body: JSON.stringify({ args, goal }),
    }),

  workflowStreamUrl: (incidentId: number) => `${API_BASE_URL}/workflows/${incidentId}/stream`,
};
