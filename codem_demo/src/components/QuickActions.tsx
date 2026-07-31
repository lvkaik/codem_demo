"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

interface QuickDoc {
  id: string;
  title: string;
  updatedAt: string;
  isFavorite: boolean;
  isPinned: boolean;
}

export function QuickActions() {
  const [favorites, setFavorites] = useState<QuickDoc[]>([]);
  const [pinned, setPinned] = useState<QuickDoc[]>([]);
  const [recent, setRecent] = useState<QuickDoc[]>([]);

  const load = useCallback(async () => {
    const [favRes, pinRes, recRes] = await Promise.all([
      fetch("/api/documents/quick-actions?type=favorites").then((r) => r.json()),
      fetch("/api/documents/quick-actions?type=pinned").then((r) => r.json()),
      fetch("/api/documents/quick-actions?type=recent&limit=5").then((r) => r.json()),
    ]);
    setFavorites(favRes.documents || []);
    setPinned(pinRes.documents || []);
    setRecent(recRes.documents || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleFavorite = useCallback(async (id: string) => {
    await fetch(`/api/documents/${id}/quick-actions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "favorite" }),
    });
    load();
  }, [load]);

  const togglePin = useCallback(async (id: string) => {
    await fetch(`/api/documents/${id}/quick-actions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pin" }),
    });
    load();
  }, [load]);

  // 快捷键：⌘K 聚焦搜索 / ⌘N 新建 / ⌘F 收藏
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        window.location.href = "/search";
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "n") {
        e.preventDefault();
        window.location.href = "/documents/new";
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "f") {
        e.preventDefault();
        window.location.href = "/documents?filter=favorites";
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="space-y-6">
      {/* 置顶 */}
      <section>
        <h2 className="mb-2 text-sm font-medium text-gray-700">📌 置顶文档</h2>
        {pinned.length === 0 ? (
          <p className="text-xs text-gray-400">暂无置顶文档</p>
        ) : (
          <div className="space-y-1">
            {pinned.map((doc) => (
              <div key={doc.id} className="flex items-center gap-2 rounded-md px-3 py-1.5 hover:bg-gray-50 group">
                <Link href={`/documents/${doc.id}`} className="flex-1 text-sm text-gray-700">
                  {doc.title}
                </Link>
                <button onClick={() => togglePin(doc.id)} className="text-xs text-gray-400 opacity-0 group-hover:opacity-100 hover:text-gray-600">
                  取消置顶
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 收藏 */}
      <section>
        <h2 className="mb-2 text-sm font-medium text-gray-700">⭐ 收藏文档</h2>
        {favorites.length === 0 ? (
          <p className="text-xs text-gray-400">暂无收藏文档</p>
        ) : (
          <div className="space-y-1">
            {favorites.map((doc) => (
              <div key={doc.id} className="flex items-center gap-2 rounded-md px-3 py-1.5 hover:bg-gray-50 group">
                <Link href={`/documents/${doc.id}`} className="flex-1 text-sm text-gray-700">
                  {doc.title}
                </Link>
                <button onClick={() => toggleFavorite(doc.id)} className="text-xs text-gray-400 opacity-0 group-hover:opacity-100 hover:text-gray-600">
                  取消收藏
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 最近编辑 */}
      <section>
        <h2 className="mb-2 text-sm font-medium text-gray-700">🕐 最近编辑</h2>
        <div className="space-y-1">
          {recent.map((doc) => (
            <div key={doc.id} className="flex items-center gap-2 rounded-md px-3 py-1.5 hover:bg-gray-50 group">
              <Link href={`/documents/${doc.id}`} className="flex-1 text-sm text-gray-700">
                {doc.title}
              </Link>
              <span className="text-xs text-gray-400">{new Date(doc.updatedAt).toLocaleDateString()}</span>
              <button
                onClick={() => toggleFavorite(doc.id)}
                title="收藏"
                className="text-xs opacity-0 group-hover:opacity-100 hover:text-yellow-500"
              >
                {doc.isFavorite ? "⭐" : "☆"}
              </button>
              <button
                onClick={() => togglePin(doc.id)}
                title="置顶"
                className="text-xs opacity-0 group-hover:opacity-100 hover:text-blue-500"
              >
                {doc.isPinned ? "📌" : "📍"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 快捷键提示 */}
      <section className="border-t border-gray-100 pt-4">
        <h2 className="mb-2 text-sm font-medium text-gray-700">⌨️ 快捷键</h2>
        <div className="grid grid-cols-1 gap-1 text-xs text-gray-500">
          <div className="flex items-center justify-between">
            <span>搜索</span>
            <kbd className="rounded border border-gray-200 px-1.5 py-0.5 font-mono">⌘K</kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>新建文档</span>
            <kbd className="rounded border border-gray-200 px-1.5 py-0.5 font-mono">⌘N</kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>收藏列表</span>
            <kbd className="rounded border border-gray-200 px-1.5 py-0.5 font-mono">⌘F</kbd>
          </div>
        </div>
      </section>
    </div>
  );
}
