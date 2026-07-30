"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { MarkdownEditor } from "@/components/editor/MarkdownEditor";

interface DocumentEditorProps {
  mode: "create" | "edit";
  documentId?: string;
  initialTitle?: string;
  initialContent?: string;
}

/**
 * 文档编辑器客户端组件
 * 负责标题/内容管理、自动保存（编辑模式）、创建提交（新建模式）
 */
export function DocumentEditor({
  mode,
  documentId,
  initialTitle = "",
  initialContent = "",
}: DocumentEditorProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleContentChange = useCallback((html: string) => {
    setContent(html);
  }, []);

  /** 自动保存（仅编辑模式，防抖 3 秒） */
  const autoSave = useCallback(async () => {
    if (mode !== "edit" || !documentId) return;
    setSaving(true);
    try {
      await fetch(`/api/documents/${documentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      setSavedAt(new Date());
    } catch {
      // 静默失败，不打断编辑
    } finally {
      setSaving(false);
    }
  }, [mode, documentId, title, content]);

  // 防抖自动保存
  useEffect(() => {
    if (mode !== "edit") return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      autoSave();
    }, 3000);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [title, content, mode, autoSave]);

  /** 创建文档 */
  const handleCreate = async () => {
    if (!title.trim()) {
      alert("请输入标题");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      if (res.ok) {
        const { document } = await res.json();
        router.push(`/documents/${document.id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 标题输入 */}
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="文档标题..."
        className="w-full rounded-lg border border-gray-200 px-4 py-2.5 text-lg font-medium text-gray-900 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
      />

      {/* 编辑器 */}
      <MarkdownEditor content={content} onChange={handleContentChange} />

      {/* 操作栏 */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-gray-400">
          {saving ? "保存中..." : savedAt ? `已保存于 ${savedAt.toLocaleTimeString("zh-CN")}` : ""}
        </div>
        <div className="flex gap-2">
          {mode === "create" ? (
            <button
              onClick={handleCreate}
              disabled={saving}
              className="rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              创建文档
            </button>
          ) : (
            <button
              onClick={autoSave}
              disabled={saving}
              className="rounded-md bg-gray-600 px-5 py-2 text-sm font-medium text-white hover:bg-gray-700 transition-colors disabled:opacity-50"
            >
              立即保存
            </button>
          )}
          <button
            onClick={() => router.push("/documents")}
            className="rounded-md border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            返回列表
          </button>
        </div>
      </div>
    </div>
  );
}
