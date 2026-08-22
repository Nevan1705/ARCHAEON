"use client";

import { useEffect, useState } from "react";
import { api, FileAnalysis, Repository, TreeNode } from "@/lib/api";
import { PageHeader, EmptyState } from "@/components/page-header";
import { cn, compactBytes } from "@/lib/utils";
import { ChevronRight, Folder, Loader2, TriangleAlert } from "lucide-react";

export default function RepositoryPage() {
  const [repoPath, setRepoPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<Repository[]>([]);
  const [activeRepo, setActiveRepo] = useState<Repository | null>(null);
  const [treeData, setTreeData] = useState<TreeNode | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileAnalysis, setFileAnalysis] = useState<FileAnalysis | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const list = await api.listRepositories();
        setHistory(list);
        if (list.length) await selectRepo(list[list.length - 1]);
      } catch {
        /* surfaced by the empty state */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function selectRepo(repo: Repository) {
    setActiveRepo(repo);
    setSelectedFile(null);
    setFileAnalysis(null);
    try {
      setTreeData(await api.getRepositoryTree(repo.id));
    } catch {
      setTreeData(null);
    }
  }

  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    if (!repoPath.trim()) return;
    setBusy(true);
    setError(null);
    setSelectedFile(null);
    setFileAnalysis(null);
    try {
      const repo = await api.ingestRepository(repoPath.trim());
      setActiveRepo(repo);
      setHistory(await api.listRepositories());
      setTreeData(await api.getRepositoryTree(repo.id));
      setRepoPath("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ingestion failed. Check the path exists and is a directory.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(filePath: string) {
    if (!activeRepo) return;
    setSelectedFile(filePath);
    setLoadingFile(true);
    setFileAnalysis(null);
    try {
      setFileAnalysis(await api.getFileAnalysis(activeRepo.id, filePath));
    } catch {
      setFileAnalysis(null);
    } finally {
      setLoadingFile(false);
    }
  }

  const langs = Object.entries(activeRepo?.languages ?? {}).sort((a, b) => b[1] - a[1]);
  const langTotal = langs.reduce((s, [, n]) => s + n, 0) || 1;

  return (
    <div className="animate-fade">
      <PageHeader
        eyebrow="Stage 02 / Ingestion"
        title="Repository survey"
        lede="Point the scanner at a local directory. It walks the filesystem, classifies languages, finds configuration and test surfaces, then exposes every file for signature-level inspection."
      />

      {/* Path bar: one wide input, one committed action */}
      <form onSubmit={handleIngest} className="rounded-lg border border-rule bg-paper-raised p-5">
        <label className="label" htmlFor="repo-path">
          Source path
        </label>
        <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
          <input
            id="repo-path"
            className="field flex-1 font-mono text-xs"
            value={repoPath}
            onChange={(e) => setRepoPath(e.target.value)}
            placeholder="/Users/you/projects/payments-api"
            disabled={busy}
            spellCheck={false}
          />
          <button type="submit" disabled={busy || !repoPath.trim()} className="btn btn-primary sm:w-36">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? "Indexing" : "Ingest"}
          </button>
        </div>

        {error && (
          <p className="mt-3 flex items-start gap-2 rounded-sm bg-crimson-tint px-3 py-2 text-xs text-crimson">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}

        {history.length > 0 && (
          <div className="mt-5 border-t border-rule pt-4">
            <div className="label">Previously indexed</div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {history.map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  onClick={() => selectRepo(repo)}
                  className={cn(
                    "font-mono text-xs underline-offset-4 transition-colors duration-150",
                    activeRepo?.id === repo.id
                      ? "text-clay-deep underline decoration-clay decoration-2"
                      : "text-ink-mute hover:text-ink hover:underline",
                  )}
                >
                  {repo.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>

      {!activeRepo ? (
        <div className="mt-10 plate">
          <EmptyState
            title="No survey on record"
            body="Once a directory is ingested you get a language breakdown, the configuration surface, test directories and a browsable file tree."
          />
        </div>
      ) : (
        <>
          {/* Survey readouts, inline row rather than a card grid */}
          <section className="mt-12">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
              <div>
                <div className="eyebrow">Survey record</div>
                <h2 className="display mt-2 text-xl">{activeRepo.name}</h2>
                <p className="mt-1 font-mono text-xs text-ink-mute">{activeRepo.path}</p>
              </div>
              <span
                className={cn(
                  "pill",
                  activeRepo.status === "ready"
                    ? "pill-done"
                    : activeRepo.status === "scanning" || activeRepo.status === "analyzing"
                      ? "pill-live"
                      : "pill-fail",
                )}
              >
                {activeRepo.status}
              </span>
            </div>

            <div className="grid gap-x-10 gap-y-8 border-t border-rule pt-6 md:grid-cols-3">
              <div>
                <div className="label">Files indexed</div>
                <div className="mt-1 font-display text-2xl font-extrabold tnum">{activeRepo.file_count}</div>
              </div>
              <div className="md:col-span-2">
                <div className="label">Language distribution</div>
                {langs.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-faint">Nothing parsed yet.</p>
                ) : (
                  <>
                    <div className="mt-3 flex h-2 gap-px overflow-hidden rounded-full">
                      {langs.slice(0, 6).map(([lang, n], i) => (
                        <span
                          key={lang}
                          title={`${lang}: ${n}`}
                          style={{
                            width: `${(n / langTotal) * 100}%`,
                            background: [
                              "oklch(55% 0.155 42)",
                              "oklch(53% 0.085 178)",
                              "oklch(66% 0.135 76)",
                              "oklch(48% 0.125 258)",
                              "oklch(54% 0.014 55)",
                              "oklch(70% 0.012 60)",
                            ][i],
                          }}
                        />
                      ))}
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1.5 sm:grid-cols-3">
                      {langs.slice(0, 6).map(([lang, n]) => (
                        <div key={lang} className="flex items-baseline justify-between gap-2 border-b border-rule pb-1">
                          <dt className="font-mono text-xs text-ink-soft">{lang}</dt>
                          <dd className="font-mono text-xs tnum text-ink-mute">{n}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </div>
            </div>

            <div className="mt-8 grid gap-8 border-t border-rule pt-6 md:grid-cols-2">
              <div>
                <div className="label">Configuration surface</div>
                {activeRepo.configuration_files.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-faint">None discovered.</p>
                ) : (
                  <ul className="mt-2.5 max-h-40 space-y-1 overflow-y-auto pr-2">
                    {activeRepo.configuration_files.map((file) => (
                      <li key={file}>
                        <button
                          onClick={() => handleFileSelect(file)}
                          className="w-full truncate text-left font-mono text-xs text-ink-soft underline-offset-4 transition-colors duration-150 hover:text-clay-deep hover:underline"
                        >
                          {file}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <div className="label">Test directories</div>
                {activeRepo.test_directories.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-faint">None discovered.</p>
                ) : (
                  <ul className="mt-2.5 flex flex-wrap gap-2">
                    {activeRepo.test_directories.map((dir) => (
                      <li key={dir} className="tag">
                        {dir}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* Tree + inspector */}
          {treeData && (
            <section className="mt-14 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
              <div className="flex h-[520px] flex-col rounded-lg border border-rule bg-paper-raised">
                <header className="flex items-center gap-2 border-b border-rule px-5 py-3.5">
                  <Folder className="h-3.5 w-3.5 text-ink-mute" />
                  <span className="label">Filesystem</span>
                </header>
                <div className="flex-1 overflow-auto p-3">
                  <FileTree node={treeData} onSelect={handleFileSelect} selected={selectedFile} depth={0} />
                </div>
              </div>

              <div className="flex h-[520px] flex-col rounded-lg border border-rule bg-paper-raised">
                <header className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
                  <span className="label">Signature inspector</span>
                  {selectedFile && (
                    <span className="truncate font-mono text-xs text-ink-mute" title={selectedFile}>
                      {selectedFile}
                    </span>
                  )}
                </header>

                <div className="flex-1 overflow-auto">
                  {loadingFile ? (
                    <div className="space-y-3 p-6">
                      <div className="skeleton h-4 w-1/3" />
                      <div className="skeleton h-3 w-2/3" />
                      <div className="skeleton h-3 w-1/2" />
                      <div className="skeleton h-24 w-full" />
                    </div>
                  ) : selectedFile && fileAnalysis ? (
                    <div className="p-6">
                      <div className="flex flex-wrap gap-x-10 gap-y-4 border-b border-rule pb-5">
                        <div>
                          <div className="label">Lines of code</div>
                          <div className="mt-1 font-display text-xl font-bold tnum">{fileAnalysis.lines_of_code}</div>
                        </div>
                        {fileAnalysis.entry_point_score > 0 && (
                          <div>
                            <div className="label">Entry point score</div>
                            <div className="mt-1 font-display text-xl font-bold tnum text-clay-deep">
                              {fileAnalysis.entry_point_score}
                            </div>
                          </div>
                        )}
                      </div>

                      <SignatureList title="Imports" items={fileAnalysis.imports} mono />
                      <SignatureList title="Classes" items={fileAnalysis.classes} prefix="class " accent="lapis" />
                      <SignatureList title="Functions" items={fileAnalysis.functions} suffix="()" accent="patina" />
                      {fileAnalysis.exports.length > 0 && (
                        <SignatureList title="Exports" items={fileAnalysis.exports} prefix="export " accent="clay" />
                      )}
                    </div>
                  ) : (
                    <EmptyState
                      title="No asset selected"
                      body="Open the tree and pick a Python, JavaScript or TypeScript file to read its imports, classes, functions and exports."
                    />
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function SignatureList({
  title,
  items,
  prefix = "",
  suffix = "",
  accent,
  mono,
}: {
  title: string;
  items: string[];
  prefix?: string;
  suffix?: string;
  accent?: "clay" | "patina" | "lapis";
  mono?: boolean;
}) {
  const tone =
    accent === "clay" ? "text-clay-deep" : accent === "patina" ? "text-patina-deep" : accent === "lapis" ? "text-lapis" : "text-ink-soft";
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between border-b border-rule pb-1.5">
        <span className="label">{title}</span>
        <span className="font-mono text-2xs tnum text-ink-faint">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-ink-faint">None found.</p>
      ) : (
        <ul className="mt-2 max-h-32 space-y-0.5 overflow-y-auto pr-2">
          {items.map((item, i) => (
            <li key={`${item}-${i}`} className={cn("truncate font-mono text-xs", mono ? "text-ink-soft" : tone)} title={item}>
              {prefix}
              {item}
              {suffix}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FileTree({
  node,
  onSelect,
  selected,
  depth,
}: {
  node: TreeNode;
  onSelect: (path: string) => void;
  selected: string | null;
  depth: number;
}) {
  const [open, setOpen] = useState(depth < 1);

  if (node.is_dir) {
    return (
      <div>
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-1.5 rounded-xs px-1.5 py-1 text-left transition-colors duration-150 hover:bg-paper-sunk"
        >
          <ChevronRight
            className={cn("h-3 w-3 shrink-0 text-ink-faint transition-transform duration-200 ease-out-quart", open && "rotate-90")}
          />
          <span className="truncate font-mono text-xs font-medium text-ink-soft">{node.name || "root"}</span>
        </button>
        {open && node.children && (
          <div className="ml-[9px] border-l border-rule pl-2">
            {node.children.map((child, i) => (
              <FileTree key={`${child.path}-${i}`} node={child} onSelect={onSelect} selected={selected} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = selected === node.path;
  return (
    <button
      onClick={() => onSelect(node.path)}
      className={cn(
        "flex w-full items-center gap-2 rounded-xs px-1.5 py-1 pl-[18px] text-left transition-colors duration-150",
        isSelected ? "bg-clay-tint" : "hover:bg-paper-sunk",
      )}
    >
      <span className={cn("flex-1 truncate font-mono text-xs", isSelected ? "font-medium text-clay-deep" : "text-ink-mute")}>
        {node.name}
      </span>
      {node.size > 0 && <span className="shrink-0 font-mono text-[10px] tnum text-ink-faint">{compactBytes(node.size)}</span>}
    </button>
  );
}
