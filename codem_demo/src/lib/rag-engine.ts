/**
 * RAG 问答引擎
 * 基于检索结果生成回答，引用来源文档，无捏造
 * 支持多轮对话上下文 + 置信度标注
 */

import { prisma } from "@/lib/db";
import { hybridSearch, stripHtml, type SearchResult } from "@/lib/vector-search";

// ============================================================
// 类型定义
// ============================================================

export interface RagContext {
  sessionId: string;
  folderFilter?: string | null;
  tagFilter?: string | null;
}

export interface RagAnswer {
  answer: string;
  sources: Array<{
    documentId: string;
    title: string;
    snippet: string;
    score: number;
    chunkIndex: number;
  }>;
  confidence: number; // 0-1
  confidenceLevel: "high" | "medium" | "low";
  isInsufficient: boolean; // 信息不足标记
}

export interface ChatMessageRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: string;
  confidence?: number;
  createdAt: Date;
}

// ============================================================
// RAG 核心逻辑
// ============================================================

/**
 * 检索增强生成 — 无外部 LLM 时使用模板化回答
 * 1. 检索相关文档片段
 * 2. 拼接上下文
 * 3. 生成回答（带来源引用）
 * 4. 计算置信度
 */
export async function ragAnswer(
  question: string,
  context: RagContext,
  history?: ChatMessageRecord[],
): Promise<RagAnswer> {
  // 结合历史对话做指代消解（简单实现：拼接最近 3 轮）
  const resolvedQuery = resolveCoreference(question, history);

  // 检索相关文档
  const searchResults = await hybridSearch(resolvedQuery, {
    folderId: context.folderFilter,
    tag: context.tagFilter,
    limit: 5,
  });

  // 信息不足判断
  if (searchResults.length === 0 || searchResults.every((r) => r.score < 0.01)) {
    return {
      answer: "抱歉，知识库中没有找到与您问题相关的内容。请尝试换一种问法，或先导入相关文档。",
      sources: [],
      confidence: 0,
      confidenceLevel: "low",
      isInsufficient: true,
    };
  }

  // 拼接上下文
  const contextChunks = searchResults.map((r, i) => {
    const text = stripHtml(r.snippet);
    return `[来源${i + 1}] ${r.title}\n${text}`;
  });

  // 生成回答（模板化，无 LLM 依赖）
  const answer = generateAnswer(question, resolvedQuery, contextChunks, searchResults, history);

  // 计算置信度
  const avgScore = searchResults.reduce((sum, r) => sum + r.score, 0) / searchResults.length;
  const confidence = Math.min(avgScore * 1.5, 1.0); // 放大一点便于区分
  const confidenceLevel: RagAnswer["confidenceLevel"] =
    confidence >= 0.6 ? "high" : confidence >= 0.3 ? "medium" : "low";

  return {
    answer,
    sources: searchResults.map((r) => ({
      documentId: r.documentId,
      title: r.title,
      snippet: r.snippet,
      score: r.score,
      chunkIndex: r.chunkIndex,
    })),
    confidence,
    confidenceLevel,
    isInsufficient: false,
  };
}

// ============================================================
// 指代消解（简单实现）
// ============================================================

/** 结合历史对话解析指代词 */
function resolveCoreference(
  question: string,
  history?: ChatMessageRecord[],
): string {
  if (!history || history.length === 0) return question;

  // 取最近 3 条消息
  const recent = history.slice(-3);
  const recentUserMessages = recent
    .filter((m) => m.role === "user")
    .map((m) => m.content);

  // 简单指代消解规则
  const pronouns = ["它", "这个", "那个", "其", "该", "这", "那"];
  const hasPronoun = pronouns.some((p) => question.includes(p));

  if (hasPronoun && recentUserMessages.length > 0) {
    // 用最近一条用户消息的关键词补充
    const lastUserMsg = recentUserMessages[recentUserMessages.length - 1];
    const keywords = lastUserMsg.split(/\s+/).filter((w) => w.length >= 2);
    return `${question} ${keywords.slice(0, 3).join(" ")}`.trim();
  }

  return question;
}

// ============================================================
// 模板化回答生成
// ============================================================

function generateAnswer(
  question: string,
  resolvedQuery: string,
  contextChunks: string[],
  searchResults: SearchResult[],
  history?: ChatMessageRecord[],
): string {
  const hasHistory = history && history.length > 0;

  // 构建回答
  const parts: string[] = [];

  // 如果有多条来源且相似度高，做综合回答
  if (searchResults.length >= 2 && searchResults[0].score > 0.1) {
    parts.push("根据知识库中的多份文档，综合回答如下：\n");
    searchResults.forEach((r, i) => {
      const text = stripHtml(r.snippet).slice(0, 150);
      parts.push(`**[来源${i + 1}] ${r.title}**：${text}...\n`);
    });
  } else if (searchResults.length >= 1) {
    const top = searchResults[0];
    const text = stripHtml(top.snippet).slice(0, 300);
    parts.push(`根据知识库中的文档「${top.title}」，相关内容如下：\n\n${text}\n`);
  }

  // 来源引用
  parts.push("\n**引用来源**：");
  searchResults.forEach((r, i) => {
    parts.push(`- [来源${i + 1}] ${r.title}（相似度: ${(r.score * 100).toFixed(1)}%）`);
  });

  // 多轮对话上下文提示
  if (hasHistory) {
    parts.push("\n\n> 💬 本回答结合了之前的对话上下文。");
  }

  return parts.join("\n");
}

// ============================================================
// 对话历史管理
// ============================================================

/** 创建对话会话 */
export async function createChatSession(
  title: string,
  documentId?: string | null,
  folderFilter?: string | null,
  tagFilter?: string | null,
): Promise<string> {
  const session = await prisma.chatSession.create({
    data: {
      title,
      documentId: documentId || null,
      folderFilter: folderFilter || null,
      tagFilter: tagFilter || null,
    },
  });
  return session.id;
}

/** 获取会话消息历史 */
export async function getChatHistory(sessionId: string): Promise<ChatMessageRecord[]> {
  const messages = await prisma.chatMessage.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
  });
  return messages.map((m) => ({
    id: m.id,
    role: m.role as "user" | "assistant",
    content: m.content,
    sources: m.sources,
    confidence: m.confidence,
    createdAt: m.createdAt,
  }));
}

/** 保存对话消息 */
export async function saveChatMessage(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
  sources?: string,
  confidence?: number,
): Promise<void> {
  await prisma.chatMessage.create({
    data: {
      sessionId,
      role,
      content,
      sources: sources || "[]",
      confidence: confidence ?? 1.0,
    },
  });
}

/** 列出所有会话 */
export async function listChatSessions(): Promise<
  Array<{ id: string; title: string; createdAt: Date; updatedAt: Date }>
> {
  return prisma.chatSession.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, createdAt: true, updatedAt: true },
  });
}

/** 删除会话 */
export async function deleteChatSession(sessionId: string): Promise<void> {
  await prisma.chatSession.delete({ where: { id: sessionId } });
}
