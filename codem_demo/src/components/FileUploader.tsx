"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

const ACCEPTED_TYPES = ".pdf,.md,.markdown,.txt,.text";
const MAX_SIZE = 20 * 1024 * 1024; // 20MB

export function FileUploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const uploadFile = useCallback(async (file: File) => {
    setError(null);
    setSuccess(null);

    // 校验文件大小
    if (file.size > MAX_SIZE) {
      setError("文件大小不能超过 20MB");
      return;
    }

    // 校验文件类型
    const ext = file.name.toLowerCase().split(".").pop() || "";
    if (!["pdf", "md", "markdown", "txt", "text"].includes(ext)) {
      setError("仅支持 PDF、Markdown、纯文本格式");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const { document } = await res.json();
        setSuccess(`「${document.title}」导入成功！正在跳转...`);
        setTimeout(() => router.push(`/documents/${document.id}`), 1500);
      } else {
        const err = await res.json().catch(() => ({}));
        setError(`导入失败: ${err.error?.message || res.statusText}`);
      }
    } catch (err) {
      setError(`上传失败: ${err instanceof Error ? err.message : "网络错误"}`);
    } finally {
      setUploading(false);
    }
  }, [router]);

  // 拖拽处理
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      uploadFile(file);
    }
  }, [uploadFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
  }, []);

  // 文件选择
  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFile(file);
    }
    // 重置 input 以允许重复选择同一文件
    if (inputRef.current) inputRef.current.value = "";
  }, [uploadFile]);

  return (
    <div className="space-y-4">
      {/* 拖拽区 */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-12 text-center transition-colors ${
          dragging
            ? "border-blue-400 bg-blue-50"
            : "border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100"
        }`}
      >
        <div className="text-4xl mb-3">📄</div>
        <p className="text-gray-600 font-medium mb-1">
          {uploading ? "正在导入..." : "点击或拖拽文件到此处"}
        </p>
        <p className="text-sm text-gray-400">
          支持 PDF、Markdown、纯文本格式，最大 20MB
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          onChange={handleChange}
          className="hidden"
          disabled={uploading}
        />
      </div>

      {/* 状态提示 */}
      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          ❌ {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
          ✅ {success}
        </div>
      )}

      {/* 功能说明 */}
      <div className="rounded-lg border border-gray-200 bg-white px-5 py-4">
        <h3 className="text-sm font-medium text-gray-700 mb-2">支持的文件格式</h3>
        <ul className="space-y-1.5 text-sm text-gray-500">
          <li>
            <span className="font-medium text-gray-600">PDF</span> — 自动提取文本，保留章节结构（标题/段落层级）
          </li>
          <li>
            <span className="font-medium text-gray-600">Markdown</span> — 完整 GFM 语法渲染为 HTML
          </li>
          <li>
            <span className="font-medium text-gray-600">纯文本</span> — 自动识别章节标题，按段落结构化
          </li>
        </ul>
      </div>
    </div>
  );
}
