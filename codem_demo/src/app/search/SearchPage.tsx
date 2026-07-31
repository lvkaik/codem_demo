"use client";

import { useState, useCallback, useRef } from "react";
import Link from "next/link";

interface FolderOption { id: string; name: string }
interface TagOption { id: string; name: string }
interface SearchResultItem {
  documentId: string;
  title: string;
  snippet: string;
  score: number;
  chunkIndex: number;
  highlightedSnippet: string;
  folderId: string | null;
}

interface SearchPageProps {
  folders: FolderOption[];
  tags: TagOption[];
}

export function SearchPage({ folders, tags }: SearchPageProps) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"fulltext" | "semantic" | "hybrid">("hybrid");
  const [folderId, setFolderId] = useState("");
  const [tag, setTag] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doSearch = useCallback(async (q: string, m: string, f: string, t: string) => {
    if (!q.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const params = new URLSearchParams({
        q,
        mode: m,
        limit: "10",
      });
      if (f) params.set("folder_id", f);
      if (t) params.set("tag", t);

      const res = await fetch(`/api/search?${params}`);
      const data = await res.json();
      setResults(data.results || []);
      setElapsed(data.elapsed || 0);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(value, mode, folderId, tag), 300);
  };

  const handleModeChange = (m: "fulltext" | "semantic" | "hybrid") => {
    setMode(m);
    if (query.trim()) doSearch(query, m, folderId, tag);
  };

  const handleFilterChange = (f: string, t: string) => {
    setFolderId(f);
    setTag(t);
    if (query.trim()) doSearch(query, mode, f, t);
  };

  return (
    <div className="space-y-6">
      {/* 搜索栏 */}
      <div className="space-y-3">
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="输入关键词搜索..."
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 pl-10 text-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
            autoFocus
          />
          <span className="absolute left-3 top-3 text-gray-400">🔍</span>
        </div>

        {/* 模式 + 过滤 */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-md border border-gray-200 overflow-hidden">
            {([
              { key: "fulltext", label: "全文" },
              { key: "semantic", label: "语义" },
              { key: "hybrid", label: "混合" },
            ] as const).map((m) => (
              <button
                key={m.key}
                onClick={() => handleModeChange(m.key)}
                className={`px-3 py-1 text-sm transition-colors ${
                  mode === m.key
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            value={folderId}
            onChange={(e) => handleFilterChange(e.target.value, tag)}
            className="rounded-md border border-gray-200 px-2 py-1 text-sm text-gray-600"
          >
            <option value="">全部文件夹</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>

          <select
            value={tag}
            onChange={(e) => handleFilterChange(folderId, e.target.value)}
            className="rounded-md border border-gray-200 px-2 py-1 text-sm text-gray-600"
          >
            <option value="">全部标签</option>
            {tags.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 搜索结果 */}
      {searched && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm text-gray-500">
              {loading ? "搜索中..." : `找到 ${results.length} 条结果`}
            </span>
            {!loading && results.length > 0 && (
              <span className="text-xs text-gray-400">耗时 {elapsed}ms</span>
            )}
          </div>

          {results.length === 0 && !loading ? (
            <div className="rounded-lg border border-dashed border-gray-300 py-12 text-center text-sm text-gray-400">
              未找到匹配结果
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((r) => (
                <Link
                  key={`${r.documentId}-${r.chunkIndex}`}
                  href={`/documents/${r.documentId}#chunk-${r.chunkIndex}`}
                  className="block rounded-lg border border-gray-200 bg-white px-5 py-4 hover:border-blue-300 hover:shadow-sm transition-all"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium text-gray-900">{r.title}</h3>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-600">
                        {(r.score * 100).toFixed(1)}%
                      </span>
                      <span className="text-xs text-gray-400">#{r.chunkIndex}</span>
                    </div>
                  </div>
                  <p
                    className="mt-1 text-sm text-gray-600"
                    dangerouslySetInnerHTML={{ __html: r.highlightedSnippet || r.snippet }}
                  />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
