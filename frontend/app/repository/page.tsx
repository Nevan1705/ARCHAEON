"use client";

import { useState, useEffect } from "react";
import { api, Repository, TreeNode, FileAnalysis } from "@/lib/api";
import { 
  Folder, 
  FileCode, 
  Database, 
  Search, 
  Loader2, 
  CheckCircle, 
  XCircle, 
  FileText, 
  Compass, 
  Settings, 
  AlertTriangle,
  Flame,
  Binary
} from "lucide-react";

export default function RepositoryPage() {
  const [repoPath, setRepoPath] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [activeRepo, setActiveRepo] = useState<Repository | null>(null);
  const [treeData, setTreeData] = useState<TreeNode | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileAnalysis, setFileAnalysis] = useState<FileAnalysis | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [history, setHistory] = useState<Repository[]>([]);

  // Load existing repos on mount
  useEffect(() => {
    async function loadIndex() {
      try {
        const list = await api.listRepositories();
        setHistory(list);
        if (list.length > 0) {
          // Select most recently ingested by default
          selectRepo(list[list.length - 1]);
        }
      } catch (err) {
        console.error("Failed to load repositories index:", err);
      }
    }
    loadIndex();
  }, []);

  const selectRepo = async (repo: Repository) => {
    setActiveRepo(repo);
    setSelectedFile(null);
    setFileAnalysis(null);
    try {
      const tree = await api.getRepositoryTree(repo.id);
      setTreeData(tree);
    } catch (err) {
      console.error("Failed to load repo tree:", err);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoPath.trim()) return;

    setLoading(true);
    setError(null);
    setSelectedFile(null);
    setFileAnalysis(null);

    try {
      const repo = await api.ingestRepository(repoPath);
      setActiveRepo(repo);
      
      // Update history list
      const list = await api.listRepositories();
      setHistory(list);
      
      // Get tree
      const tree = await api.getRepositoryTree(repo.id);
      setTreeData(tree);
    } catch (err: any) {
      setError(err.message || "Failed to ingest repository. Verify that the path exists and is a directory.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = async (filePath: string) => {
    if (!activeRepo) return;
    setSelectedFile(filePath);
    setLoadingFile(true);
    setFileAnalysis(null);
    try {
      const analysis = await api.getFileAnalysis(activeRepo.id, filePath);
      setFileAnalysis(analysis);
    } catch (err) {
      console.error("Failed to load file analysis details:", err);
    } finally {
      setLoadingFile(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="pb-6 border-b border-cyan-500/10">
        <span className="text-cyan-400 font-mono text-xs tracking-widest uppercase">Workspace Ingestion</span>
        <h1 className="text-3xl font-extrabold tracking-wider font-mono text-white glow-text-cyan mt-1">
          REPOSITORY RESEARCHER
        </h1>
        <p className="text-slate-400 font-mono text-sm mt-1">
          Scan local code repositories to extract file systems and structural abstractions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Config, Status & Statistics (lg:col-span-5) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Path Form */}
          <div className="glass-panel p-6 rounded-xl space-y-4">
            <h2 className="font-mono text-sm font-semibold text-white tracking-widest uppercase flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-400" />
              Configure Source Path
            </h2>
            
            <form onSubmit={handleIngest} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={repoPath}
                  onChange={(e) => setRepoPath(e.target.value)}
                  placeholder="e.g. C:/Users/name/projects/my-repo"
                  className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 font-mono"
                  disabled={loading}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-cyan-500 text-black font-semibold font-mono text-sm hover:bg-cyan-400 active:bg-cyan-600 transition-all flex items-center gap-1.5 shrink-0"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Ingesting
                    </>
                  ) : (
                    "INGEST"
                  )}
                </button>
              </div>
              {error && (
                <div className="text-xs text-rose-400 font-mono flex items-center gap-1 bg-rose-950/20 border border-rose-900/30 p-2.5 rounded-md">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </form>

            {/* Ingestion History */}
            {history.length > 0 && (
              <div className="pt-2 border-t border-cyan-500/5">
                <label className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block mb-2">
                  Previously Ingested
                </label>
                <div className="flex flex-wrap gap-2">
                  {history.map((repo) => (
                    <button
                      key={repo.id}
                      onClick={() => selectRepo(repo)}
                      className={`text-xs font-mono px-3 py-1 rounded-full border transition-all ${
                        activeRepo?.id === repo.id
                          ? "border-cyan-400/50 bg-cyan-950/20 text-cyan-400"
                          : "border-slate-800 bg-slate-950/40 text-slate-400 hover:border-slate-700 hover:text-slate-300"
                      }`}
                    >
                      {repo.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Ingestion Details / Stats */}
          {activeRepo && (
            <div className="glass-panel p-6 rounded-xl space-y-6">
              <div className="flex items-center justify-between border-b border-cyan-500/10 pb-4">
                <h3 className="font-mono text-sm font-semibold text-white uppercase tracking-wider">
                  Target Information
                </h3>
                <div className="flex items-center gap-1.5 text-xs font-mono">
                  {activeRepo.status === "ready" ? (
                    <span className="text-emerald-400 flex items-center gap-1 bg-emerald-950/10 border border-emerald-900/30 px-2 py-0.5 rounded">
                      <CheckCircle className="w-3 h-3" /> READY
                    </span>
                  ) : activeRepo.status === "scanning" ? (
                    <span className="text-cyan-400 flex items-center gap-1 bg-cyan-950/10 border border-cyan-900/30 px-2 py-0.5 rounded">
                      <Loader2 className="w-3 h-3 animate-spin" /> SCANNING
                    </span>
                  ) : (
                    <span className="text-rose-400 flex items-center gap-1 bg-rose-950/10 border border-rose-900/30 px-2 py-0.5 rounded">
                      <XCircle className="w-3 h-3" /> FAILED
                    </span>
                  )}
                </div>
              </div>

              {/* Details List */}
              <div className="space-y-4 font-mono text-xs">
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-500">Root Directory</span>
                  <span className="text-slate-300 truncate max-w-[200px]" title={activeRepo.path}>
                    {activeRepo.path}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-900 pb-2">
                  <span className="text-slate-500">Total Indexed Files</span>
                  <span className="text-slate-300">{activeRepo.file_count}</span>
                </div>
                
                {/* Languages list */}
                <div className="border-b border-slate-900 pb-2 space-y-1">
                  <span className="text-slate-500">Language Assets</span>
                  <div className="grid grid-cols-2 gap-2 mt-2 bg-slate-950/50 p-2.5 rounded-lg border border-slate-900">
                    {Object.keys(activeRepo.languages).length === 0 ? (
                      <span className="col-span-2 text-slate-600 text-center">None parsed</span>
                    ) : (
                      Object.entries(activeRepo.languages).map(([lang, count]) => (
                        <div key={lang} className="flex justify-between pr-2">
                          <span className="text-cyan-400/80">{lang}</span>
                          <span className="text-slate-400">{count}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Configurations */}
                <div className="border-b border-slate-900 pb-2 space-y-1">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Settings className="w-3.5 h-3.5 text-cyan-500" />
                    Configuration Maps
                  </span>
                  <div className="bg-slate-950/50 p-2.5 rounded-lg border border-slate-900 space-y-1 text-[11px] max-h-[120px] overflow-y-auto">
                    {activeRepo.configuration_files.length === 0 ? (
                      <span className="text-slate-600 block text-center">None discovered</span>
                    ) : (
                      activeRepo.configuration_files.map((file) => (
                        <div 
                          key={file} 
                          className="flex items-center gap-1.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
                          onClick={() => handleFileSelect(file)}
                        >
                          <FileText className="w-3 h-3 text-cyan-400/60" />
                          <span className="truncate">{file}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Test Directories */}
                <div className="space-y-1">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Compass className="w-3.5 h-3.5 text-cyan-500" />
                    Test Suite Repositories
                  </span>
                  <div className="bg-slate-950/50 p-2.5 rounded-lg border border-slate-900 space-y-1 text-[11px] max-h-[100px] overflow-y-auto">
                    {activeRepo.test_directories.length === 0 ? (
                      <span className="text-slate-600 block text-center">None discovered</span>
                    ) : (
                      activeRepo.test_directories.map((dir) => (
                        <div key={dir} className="flex items-center gap-1.5 text-slate-400">
                          <Folder className="w-3 h-3 text-cyan-400/60" />
                          <span className="truncate">{dir}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Code Tree & AST Inspector (lg:col-span-7) */}
        <div className="lg:col-span-7 space-y-6">
          {treeData && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 min-h-[500px]">
              {/* Directory Tree Panel */}
              <div className="glass-panel p-6 rounded-xl flex flex-col h-[500px]">
                <h3 className="font-mono text-sm font-semibold text-white uppercase tracking-wider border-b border-cyan-500/10 pb-3 mb-4 flex items-center gap-1.5">
                  <Folder className="w-4 h-4 text-cyan-400" />
                  Filesystem Inquest
                </h3>
                
                <div className="flex-1 overflow-y-auto space-y-1 pr-2">
                  <FileTreeNodeView 
                    node={treeData} 
                    onFileSelect={handleFileSelect} 
                    selectedFilePath={selectedFile} 
                  />
                </div>
              </div>

              {/* AST Code Inspector Panel */}
              <div className="glass-panel p-6 rounded-xl flex flex-col h-[500px] bg-slate-950/45">
                <h3 className="font-mono text-sm font-semibold text-white uppercase tracking-wider border-b border-cyan-500/10 pb-3 mb-4 flex items-center gap-1.5">
                  <Binary className="w-4 h-4 text-cyan-400" />
                  Abstraction Inspector
                </h3>

                <div className="flex-1 overflow-y-auto pr-2">
                  {loadingFile ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 font-mono text-xs gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                      Analyzing code signatures...
                    </div>
                  ) : selectedFile && fileAnalysis ? (
                    <div className="space-y-5 font-mono text-xs">
                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase">Inspecting Asset</span>
                        <span className="text-cyan-400 break-all font-semibold">{selectedFile}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-4 border-y border-slate-900 py-3 my-2">
                        <div>
                          <span className="text-[10px] text-slate-500 block">LINES OF CODE</span>
                          <span className="text-lg font-bold text-slate-300">{fileAnalysis.lines_of_code}</span>
                        </div>
                        {fileAnalysis.entry_point_score > 0 && (
                          <div>
                            <span className="text-[10px] text-slate-500 block flex items-center gap-0.5">
                              <Flame className="w-3 h-3 text-cyan-500" />
                              ENTRY SCORE
                            </span>
                            <span className="text-lg font-bold text-cyan-400">
                              {fileAnalysis.entry_point_score} pts
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Imports list */}
                      <div className="space-y-2">
                        <h4 className="text-slate-400 border-b border-slate-900 pb-1 flex justify-between">
                          <span>Imports</span>
                          <span className="text-[10px] text-slate-600">{fileAnalysis.imports.length} detected</span>
                        </h4>
                        <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-900/80 max-h-[100px] overflow-y-auto space-y-1">
                          {fileAnalysis.imports.length === 0 ? (
                            <span className="text-slate-600 block text-center italic">No imports found</span>
                          ) : (
                            fileAnalysis.imports.map((imp, idx) => (
                              <div key={idx} className="text-slate-300 truncate text-[10px]" title={imp}>
                                {imp}
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Classes list */}
                      <div className="space-y-2">
                        <h4 className="text-slate-400 border-b border-slate-900 pb-1 flex justify-between">
                          <span>Classes</span>
                          <span className="text-[10px] text-slate-600">{fileAnalysis.classes.length} detected</span>
                        </h4>
                        <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-900/80 max-h-[100px] overflow-y-auto space-y-1">
                          {fileAnalysis.classes.length === 0 ? (
                            <span className="text-slate-600 block text-center italic">No classes found</span>
                          ) : (
                            fileAnalysis.classes.map((cls, idx) => (
                              <div key={idx} className="text-cyan-400/80 truncate font-semibold">
                                class {cls}
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Functions list */}
                      <div className="space-y-2">
                        <h4 className="text-slate-400 border-b border-slate-900 pb-1 flex justify-between">
                          <span>Functions</span>
                          <span className="text-[10px] text-slate-600">{fileAnalysis.functions.length} detected</span>
                        </h4>
                        <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-900/80 max-h-[120px] overflow-y-auto space-y-1">
                          {fileAnalysis.functions.length === 0 ? (
                            <span className="text-slate-600 block text-center italic">No functions found</span>
                          ) : (
                            fileAnalysis.functions.map((func, idx) => (
                              <div key={idx} className="text-emerald-400/80 truncate">
                                def {func}()
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Exports (for JS/TS) */}
                      {fileAnalysis.exports.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-slate-400 border-b border-slate-900 pb-1 flex justify-between">
                            <span>Exports</span>
                            <span className="text-[10px] text-slate-600">{fileAnalysis.exports.length} detected</span>
                          </h4>
                          <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-900/80 max-h-[100px] overflow-y-auto space-y-1">
                            {fileAnalysis.exports.map((exp, idx) => (
                              <div key={idx} className="text-cyan-300 truncate">
                                export {exp}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 font-mono text-xs text-center p-4">
                      No code asset selected.
                      <span className="block text-[10px] text-slate-600 mt-2">
                        Expand the filesystem tree and select a supported script (Python, JS, TS) to audit its elements.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface TreeViewProps {
  node: TreeNode;
  onFileSelect: (path: string) => void;
  selectedFilePath: string | null;
}

function FileTreeNodeView({ node, onFileSelect, selectedFilePath }: TreeViewProps) {
  const [expanded, setExpanded] = useState(node.name === "root" || node.name === "/" || node.name === "");

  if (node.is_dir) {
    return (
      <div className="pl-2">
        <div 
          onClick={() => setExpanded(!expanded)} 
          className="flex items-center gap-1.5 py-1 px-1.5 rounded hover:bg-cyan-500/5 cursor-pointer text-slate-300 select-none text-xs font-mono transition-all"
        >
          <span className="text-[8px] text-slate-600 w-2.5 text-center">
            {expanded ? "▼" : "▶"}
          </span>
          <Folder className="w-3.5 h-3.5 text-cyan-400/80 shrink-0" />
          <span className="truncate">{node.name || "root"}</span>
        </div>
        {expanded && node.children && (
          <div className="border-l border-cyan-500/10 ml-2.5 mt-0.5 space-y-0.5">
            {node.children.map((child, idx) => (
              <FileTreeNodeView 
                key={idx} 
                node={child} 
                onFileSelect={onFileSelect} 
                selectedFilePath={selectedFilePath} 
              />
            ))}
          </div>
        )}
      </div>
    );
  } else {
    const isSelected = selectedFilePath === node.path;
    return (
      <div 
        onClick={() => onFileSelect(node.path)}
        className={`flex items-center gap-2 py-1 px-3 rounded cursor-pointer select-none text-xs font-mono ml-4 truncate border-l transition-all ${
          isSelected 
            ? "bg-cyan-500/15 text-cyan-400 border-cyan-400/60 font-semibold" 
            : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/20 border-transparent"
        }`}
      >
        <FileCode className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-cyan-400" : "text-slate-500"}`} />
        <span className="truncate flex-1">{node.name}</span>
        {node.size > 0 && (
          <span className="text-[9px] text-slate-600 shrink-0 font-sans">
            {Math.round(node.size / 102.4) / 10} KB
          </span>
        )}
      </div>
    );
  }
}
