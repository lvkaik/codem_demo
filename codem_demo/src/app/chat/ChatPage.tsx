"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";

interface ChatSource {
  documentId: string;
  title: string;
  snippet: string;
  score: number;
  chunkIndex: number;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  confidence?: number;
  confidenceLevel?: "high" | "medium" | "low";
  isInsufficient?: boolean;
}

interface Session {
  id: string;
  title: string;
  updatedAt: string;
}

export function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [folderFilter, setFolderFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 加载会话列表
  useEffect(() => {
    fetch("/api/chat?action=list")
      .then((r) => r.json())
      .then((d) => setSessions(d.sessions || []))
      .catch(() => {});
  }, []);

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // 发送消息
  const handleSend = useCallback(async () => {
    const q = input.trim();
    if (!q || loading) return;

    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId || undefined,
          question: q,
          folder_filter: folderFilter || undefined,
          tag_filter: tagFilter || undefined,
        }),
      });
      const data = await res.json();

      setSessionId(data.sessionId);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer,
          sources: data.sources || [],
          confidence: data.confidence,
          confidenceLevel: data.confidenceLevel,
          isInsufficient: data.isInsufficient,
        },
      ]);

      // 刷新会话列表
      fetch("/api/chat?action=list")
        .then((r) => r.json())
        .then((d) => setSessions(d.sessions || []))
        .catch(() => {});
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "抱歉，出错了，请稍后重试。" },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, loading, sessionId, folderFilter, tagFilter]);

  // 加载历史会话
  const handleLoadSession = useCallback(async (sid: string) => {
    setSessionId(sid);
    try {
      const res = await fetch(`/api/chat?action=history&session_id=${sid}`);
      const data = await res.json();
      setMessages(
        (data.messages || []).map((m: { role: string; content: string; sources?: string; confidence?: number }) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
          sources: m.sources ? JSON.parse(m.sources) : [],
          confidence: m.confidence,
        })),
      );
    } catch {
      setMessages([]);
    }
  }, []);

  // 新建对话
  const handleNewChat = () => {
    setSessionId(null);
    setMessages([]);
  };

  const confidenceColors: Record<string, string> = {
    high: "bg-green-50 text-green-700",
    medium: "bg-yellow-50 text-yellow-700",
    low: "bg-red-50 text-red-700",
  };
  const confidenceLabels: Record<string, string> = {
    high: "高置信度",
    medium: "中置信度",
    low: "低置信度",
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
      {/* 左侧：会话列表 */}
      <div className="lg:col-span-1">
        <button
          onClick={handleNewChat}
          className="mb-3 w-full rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
        >
          + 新对话
        </button>
        <div className="space-y-1">
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => handleLoadSession(s.id)}
              className={`block w-full truncate rounded-md px-3 py-2 text-left text-sm transition-colors ${
                sessionId === s.id
                  ? "bg-blue-50 text-blue-700"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
      </div>

      {/* 右侧：对话区 */}
      <div className="lg:col-span-3">
        <div className="flex flex-col rounded-lg border border-gray-200 bg-white" style={{ minHeight: "500px" }}>
          {/* 过滤栏 */}
          <div className="border-b border-gray-100 px-4 py-2">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="text-xs text-gray-500 hover:text-gray-700"
            >
              ⚙️ 回答范围过滤 {showFilters ? "▲" : "▼"}
            </button>
            {showFilters && (
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={folderFilter}
                  onChange={(e) => setFolderFilter(e.target.value)}
                  placeholder="文件夹 ID"
                  className="w-32 rounded border border-gray-200 px-2 py-1 text-xs"
                />
                <input
                  type="text"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  placeholder="标签名"
                  className="w-32 rounded border border-gray-200 px-2 py-1 text-xs"
                />
              </div>
            )}
          </div>

          {/* 消息列表 */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4" style={{ maxHeight: "400px" }}>
            {messages.length === 0 && (
              <div className="py-12 text-center text-sm text-gray-400">
                向知识库提问吧！回答会引用来源文档。
              </div>
            )}
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-lg px-4 py-2 text-sm ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {/* 置信度标注 */}
                  {msg.role === "assistant" && msg.confidenceLevel && (
                    <div className="mb-1">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${confidenceColors[msg.confidenceLevel]}`}
                      >
                        {confidenceLabels[msg.confidenceLevel]}
                      </span>
                      {msg.isInsufficient && (
                        <span className="ml-1 text-xs text-red-500">⚠️ 信息不足</span>
                      )}
                    </div>
                  )}

                  {/* 回答内容 */}
                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {/* 来源引用 */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 border-t border-gray-200 pt-2">
                      <p className="mb-1 text-xs text-gray-500">📚 引用来源：</p>
                      {msg.sources.map((src, j) => (
                        <Link
                          key={j}
                          href={`/documents/${src.documentId}#chunk-${src.chunkIndex}`}
                          className="mb-1 block text-xs text-blue-500 hover:underline"
                        >
                          [{j + 1}] {src.title} ({(src.score * 100).toFixed(1)}%)
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-lg bg-gray-100 px-4 py-2 text-sm text-gray-500">
                  思考中...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入框 */}
          <div className="border-t border-gray-100 p-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder="提问..."
                className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
                disabled={loading}
              />
              <button
                onClick={handleSend}
                disabled={loading || !input.trim()}
                className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                发送
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
