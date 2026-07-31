"use client";

import { useState, useCallback } from "react";

/** 文件夹树节点类型 */
interface FolderNode {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  documentCount: number;
  children: FolderNode[];
}

interface FolderTreeProps {
  folders: FolderNode[];
}

/** 文件夹树组件 — 展示层级结构，支持创建/重命名/删除/拖拽移动 */
export function FolderTree({ folders: initialFolders }: FolderTreeProps) {
  const [folders, setFolders] = useState(initialFolders);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState<{ parentId: string | null; name: string } | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const toggleExpand = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /** 创建文件夹 */
  const handleCreate = useCallback(async (parentId: string | null, name: string) => {
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parent_id: parentId || undefined }),
    });
    if (res.ok) {
      const { folder } = await res.json();
      setFolders((prev) => [...prev, { ...folder, children: [], documentCount: 0 }]);
      if (parentId) setExpanded((prev) => new Set(prev).add(parentId));
    }
    setCreating(null);
  }, []);

  /** 重命名文件夹 */
  const handleRename = useCallback(async (id: string, name: string) => {
    await fetch(`/api/folders/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
    setEditing(null);
  }, []);

  /** 删除文件夹 */
  const handleDelete = useCallback(async (id: string) => {
    if (!confirm("确认删除该文件夹？子文件夹将一并删除，文档将变为未分类。")) return;
    await fetch(`/api/folders/${id}`, { method: "DELETE" });
    setFolders((prev) => prev.filter((f) => f.id !== id));
  }, []);

  /** 拖拽移动文件夹 */
  const handleDrop = useCallback(async (dragId: string, targetId: string | null) => {
    setDragOverId(null);
    if (dragId === targetId) return;

    const res = await fetch(`/api/folders/${dragId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parent_id: targetId }),
    });

    if (res.ok) {
      // 更新本地状态
      setFolders((prev) =>
        prev.map((f) => (f.id === dragId ? { ...f, parentId: targetId } : f)),
      );
      if (targetId) setExpanded((prev) => new Set(prev).add(targetId));
    }
  }, []);

  /** 渲染单个节点 */
  function renderNode(node: FolderNode, level: number) {
    const isExpanded = expanded.has(node.id);
    const hasChildren = node.children.length > 0;

    return (
      <div key={node.id}>
        <div
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/folder-id", node.id)}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverId(node.id);
          }}
          onDragLeave={() => setDragOverId(null)}
          onDrop={(e) => {
            e.preventDefault();
            const dragId = e.dataTransfer.getData("text/folder-id");
            if (dragId) handleDrop(dragId, node.id);
          }}
          className={`flex items-center gap-1 rounded px-1 py-1 text-sm transition-colors ${
            dragOverId === node.id ? "bg-blue-100 ring-1 ring-blue-300" : "hover:bg-gray-100"
          }`}
          style={{ paddingLeft: `${level * 16 + 4}px` }}
        >
          {/* 展开/折叠 */}
          {hasChildren ? (
            <button
              onClick={() => toggleExpand(node.id)}
              className="w-4 h-4 flex items-center justify-center text-gray-400 hover:text-gray-600"
            >
              {isExpanded ? "▼" : "▶"}
            </button>
          ) : (
            <span className="w-4" />
          )}

          {/* 文件夹图标 */}
          <span className="text-xs">{isExpanded && hasChildren ? "📂" : "📁"}</span>

          {/* 名称 / 编辑框 */}
          {editing?.id === node.id ? (
            <input
              autoFocus
              defaultValue={editing.name}
              onBlur={(e) => handleRename(node.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRename(node.id, (e.target as HTMLInputElement).value);
                if (e.key === "Escape") setEditing(null);
              }}
              className="flex-1 rounded border border-blue-400 px-1 py-0.5 text-sm outline-none"
            />
          ) : (
            <span
              className="flex-1 cursor-pointer text-gray-700"
              onClick={() => toggleExpand(node.id)}
            >
              {node.name}
              <span className="ml-1 text-xs text-gray-400">({node.documentCount})</span>
            </span>
          )}

          {/* 操作按钮 */}
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => setCreating({ parentId: node.id, name: "" })}
              title="新建子文件夹"
              className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600"
            >
              +
            </button>
            <button
              onClick={() => setEditing({ id: node.id, name: node.name })}
              title="重命名"
              className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600"
            >
              ✎
            </button>
            <button
              onClick={() => handleDelete(node.id)}
              title="删除"
              className="rounded p-0.5 text-gray-400 hover:bg-red-100 hover:text-red-600"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 子文件夹 */}
        {isExpanded && hasChildren && (
          <div>
            {node.children.map((child) => renderNode(child, level + 1))}
          </div>
        )}

        {/* 子级创建输入框 */}
        {creating?.parentId === node.id && (
          <div style={{ paddingLeft: `${(level + 1) * 16 + 4}px` }}>
            <input
              autoFocus
              placeholder="文件夹名称"
              onBlur={(e) => {
                if (e.target.value.trim()) handleCreate(node.id, e.target.value.trim());
                else setCreating(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.target as HTMLInputElement).value.trim()) {
                  handleCreate(node.id, (e.target as HTMLInputElement).value.trim());
                }
                if (e.key === "Escape") setCreating(null);
              }}
              className="my-1 rounded border border-blue-400 px-2 py-0.5 text-sm outline-none"
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {/* 根级创建 */}
      {creating?.parentId === null && (
        <input
          autoFocus
          placeholder="文件夹名称"
          onBlur={(e) => {
            if (e.target.value.trim()) handleCreate(null, e.target.value.trim());
            else setCreating(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.target as HTMLInputElement).value.trim()) {
              handleCreate(null, (e.target as HTMLInputElement).value.trim());
            }
            if (e.key === "Escape") setCreating(null);
          }}
          className="mb-2 w-full rounded border border-blue-400 px-2 py-1 text-sm outline-none"
        />
      )}

      {/* 拖拽到根级的 drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverId("__root__");
        }}
        onDragLeave={() => setDragOverId(null)}
        onDrop={(e) => {
          e.preventDefault();
          const dragId = e.dataTransfer.getData("text/folder-id");
          if (dragId) handleDrop(dragId, null);
        }}
        className={`min-h-[200px] rounded-md p-1 ${
          dragOverId === "__root__" ? "bg-blue-50 ring-1 ring-blue-300" : ""
        }`}
      >
        {folders.filter((f) => !f.parentId).length === 0 && !creating ? (
          <p className="py-8 text-center text-xs text-gray-400">暂无文件夹</p>
        ) : (
          folders
            .filter((f) => !f.parentId)
            .map((node) => renderNode(node, 0))
        )}

        {/* 所有节点（用于 flat map 查找 children） */}
        {folders
          .filter((f) => f.parentId)
          .map((f) => (
            <span key={f.id} className="hidden" data-folder-id={f.id} />
          ))}
      </div>

      {/* 新建根文件夹按钮 */}
      <button
        onClick={() => setCreating({ parentId: null, name: "" })}
        className="mt-2 w-full rounded-md border border-dashed border-gray-300 py-1.5 text-sm text-gray-500 hover:border-gray-400 hover:bg-gray-50 transition-colors"
      >
        + 新建文件夹
      </button>
    </div>
  );
}
