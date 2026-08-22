const API_BASE_URL = "http://127.0.0.1:8000";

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

export async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || `HTTP error ${res.status}`);
    }

    return await res.json() as T;
  } catch (error) {
    console.error(`API Error in ${endpoint}:`, error);
    throw error;
  }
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

export interface EvidenceItem {
  evidence_id: string;
  source_type: string;
  source_reference: string;
  content: string;
  reliability: number;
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
  value: any;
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

export const api = {
  getHealth: () => fetchApi<{ status: string; service: string }>("/health"),
  
  listRepositories: () => fetchApi<Repository[]>("/repositories"),
  
  getRepository: (id: number) => fetchApi<Repository>(`/repositories/${id}`),
  
  getRepositoryTree: (id: number) => fetchApi<TreeNode>(`/repositories/${id}/tree`),
  
  getFileAnalysis: (id: number, filePath: string) => 
    fetchApi<FileAnalysis>(`/repositories/${id}/file?path=${encodeURIComponent(filePath)}`),
    
  ingestRepository: (path: string) => 
    fetchApi<Repository>("/repositories", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),

  analyzeRepository: (id: number) => 
    fetchApi<{ status: string }>(`/repositories/${id}/analyze`, {
      method: "POST",
    }),

  getRepositoryArchitecture: (id: number) => 
    fetchApi<ArchitectureData>(`/repositories/${id}/architecture`),

  getRepositoryKnowledge: (id: number) => 
    fetchApi<KnowledgeData>(`/repositories/${id}/knowledge`),

  getRepositoryEvidence: (id: number) => 
    fetchApi<EvidenceItem[]>(`/repositories/${id}/evidence`),
};
