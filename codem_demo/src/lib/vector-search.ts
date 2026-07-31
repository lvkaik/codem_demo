/**
 * 向量语义搜索 / 关键词搜索 / 混合检索 / 结果高亮
 * 基于 TF-IDF 向量 + 余弦相似度，无需外部 embedding API
 */

import { prisma } from "@/lib/db";

// ============================================================
// 类型定义
// ============================================================

export interface SearchResult {
  documentId: string;
  title: string;
  snippet: string;
  score: number;
  chunkIndex: number;
  highlightedSnippet: string;
  folderId: string | null;
}

export interface SearchFilters {
  folderId?: string | null;
  tag?: string | null;
  limit?: number;
}

// ============================================================
// 文档分块
// ============================================================

/** 将文档内容按段落分块 */
export function chunkDocument(html: string, maxChunkSize = 500): string[] {
  const text = stripHtml(html);
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (current.length + para.length > maxChunkSize && current) {
      chunks.push(current);
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text.slice(0, maxChunkSize)];
}

// ============================================================
// TF-IDF 向量计算
// ============================================================

/** 分词：英文按空格/标点，中文按字 */
export function tokenize(text: string): string[] {
  const cleaned = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ");
  const tokens: string[] = [];
  for (const word of cleaned.split(/\s+/)) {
    if (word.length === 0) continue;
    // 英文词直接加入
    if (/^[a-z0-9]+$/.test(word) && word.length >= 2) {
      tokens.push(word);
    } else {
      // 中文按字切分
      for (const ch of word) {
        if (/\p{L}/u.test(ch)) tokens.push(ch);
      }
    }
  }
  return tokens;
}

/** 词频 */
function termFreq(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  const total = tokens.length || 1;
  for (const [k, v] of tf) tf.set(k, v / total);
  return tf;
}

/** 从所有文档块构建 IDF */
export function buildIdfMap(chunks: string[]): Map<string, number> {
  const df = new Map<string, number>();
  const N = chunks.length || 1;
  for (const chunk of chunks) {
    const tokens = new Set(tokenize(chunk));
    for (const t of tokens) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const idf = new Map<string, number>();
  for (const [term, freq] of df) {
    idf.set(term, Math.log(N / freq) + 1);
  }
  return idf;
}

/** 计算文本的 TF-IDF 向量 */
export function computeTfidfVector(text: string, idfMap: Map<string, number>): Map<string, number> {
  const tf = termFreq(tokenize(text));
  const vec = new Map<string, number>();
  for (const [term, freq] of tf) {
    const idf = idfMap.get(term);
    if (idf !== undefined) vec.set(term, freq * idf);
  }
  return vec;
}

/** 余弦相似度 */
export function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of a) {
    normA += v * v;
    const bv = b.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  for (const [, v] of b) normB += v * v;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

// ============================================================
// 搜索实现
// ============================================================

interface DocChunk {
  documentId: string;
  title: string;
  chunkIndex: number;
  text: string;
  folderId: string | null;
}

/** 从数据库加载所有文档分块 */
async function loadDocChunks(filters?: SearchFilters): Promise<DocChunk[]> {
  const where: Record<string, unknown> = {};
  if (filters?.folderId) where.folderId = filters.folderId;

  if (filters?.tag) {
    const docs = await prisma.document.findMany({
      where,
      select: {
        id: true,
        title: true,
        content: true,
        folderId: true,
        tags: { include: { tag: true } },
      },
    });
    return docs
      .filter((d) => d.tags.some((dt) => dt.tag.name === filters.tag))
      .flatMap((d) =>
        chunkDocument(d.content).map((text, i) => ({
          documentId: d.id,
          title: d.title,
          chunkIndex: i,
          text,
          folderId: d.folderId,
        })),
      );
  }

  const docs = await prisma.document.findMany({
    where,
    select: { id: true, title: true, content: true, folderId: true },
  });

  return docs.flatMap((d) =>
    chunkDocument(d.content).map((text, i) => ({
      documentId: d.id,
      title: d.title,
      chunkIndex: i,
      text,
      folderId: d.folderId,
    })),
  );
}

/** 语义搜索 — TF-IDF 向量 + 余弦相似度，Top-K 召回 */
export async function semanticSearch(
  query: string,
  filters?: SearchFilters,
  topK = 5,
): Promise<SearchResult[]> {
  const chunks = await loadDocChunks(filters);
  if (chunks.length === 0) return [];

  const idfMap = buildIdfMap(chunks.map((c) => c.text));
  const queryVec = computeTfidfVector(query, idfMap);

  const scored = chunks
    .map((c) => {
      const docVec = computeTfidfVector(c.text, idfMap);
      const score = cosineSimilarity(queryVec, docVec);
      return { ...c, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map((c) => ({
    documentId: c.documentId,
    title: c.title,
    snippet: c.text.slice(0, 200),
    score: c.score,
    chunkIndex: c.chunkIndex,
    highlightedSnippet: highlightText(c.text.slice(0, 200), query),
    folderId: c.folderId,
  }));
}

/** 关键词搜索 — LIKE 匹配 */
export async function keywordSearch(
  query: string,
  filters?: SearchFilters,
  topK = 10,
): Promise<SearchResult[]> {
  const where: Record<string, unknown> = {
    OR: [
      { title: { contains: query } },
      { content: { contains: query } },
    ],
  };
  if (filters?.folderId) where.folderId = filters.folderId;

  let docs;
  if (filters?.tag) {
    docs = await prisma.document.findMany({
      where,
      select: {
        id: true, title: true, content: true, folderId: true,
        tags: { include: { tag: true } },
      },
    });
    docs = docs.filter((d) => d.tags.some((dt) => dt.tag.name === filters.tag));
  } else {
    docs = await prisma.document.findMany({
      where,
      select: { id: true, title: true, content: true, folderId: true },
      take: topK * 3,
    });
  }

  return docs.slice(0, topK).map((d) => {
    const plainText = stripHtml(d.content);
    const matchIdx = plainText.toLowerCase().indexOf(query.toLowerCase());
    const start = matchIdx >= 0 ? Math.max(0, matchIdx - 50) : 0;
    const snippet = plainText.slice(start, start + 200);
    return {
      documentId: d.id,
      title: d.title,
      snippet,
      score: 1.0,
      chunkIndex: matchIdx >= 0 ? Math.floor(start / 500) : 0,
      highlightedSnippet: highlightText(snippet, query),
      folderId: d.folderId,
    };
  });
}

/** 混合检索 — 关键词(0.4) + 语义(0.6) 加权 */
export async function hybridSearch(
  query: string,
  filters?: SearchFilters,
  topK = 5,
): Promise<SearchResult[]> {
  const [kwResults, semResults] = await Promise.all([
    keywordSearch(query, filters, topK * 2),
    semanticSearch(query, filters, topK * 2),
  ]);

  const merged = new Map<string, SearchResult & { hybridScore: number }>();

  for (const r of kwResults) {
    const existing = merged.get(r.documentId);
    const kwScore = 0.4 * r.score;
    if (existing) existing.hybridScore += kwScore;
    else merged.set(r.documentId, { ...r, hybridScore: kwScore });
  }

  for (const r of semResults) {
    const existing = merged.get(r.documentId);
    const semScore = 0.6 * r.score;
    if (existing) {
      existing.hybridScore += semScore;
      // 取语义的 snippet 和 chunkIndex（更精确）
      if (r.score > existing.score) {
        existing.snippet = r.snippet;
        existing.chunkIndex = r.chunkIndex;
        existing.highlightedSnippet = r.highlightedSnippet;
      }
    } else {
      merged.set(r.documentId, { ...r, hybridScore: semScore });
    }
  }

  return Array.from(merged.values())
    .sort((a, b) => b.hybridScore - a.hybridScore)
    .slice(0, topK)
    .map(({ hybridScore, ...rest }) => ({ ...rest, score: hybridScore }));
}

// ============================================================
// 高亮
// ============================================================

/** 在文本中用 <mark> 高亮匹配关键词 */
export function highlightText(text: string, query: string): string {
  const escaped = escapeHtml(text);
  const keywords = query.trim().split(/\s+/).filter((k) => k.length > 0);
  if (keywords.length === 0) return escaped;

  let result = escaped;
  for (const kw of keywords) {
    const escapedKw = escapeRegex(kw);
    const regex = new RegExp(`(${escapedKw})`, "gi");
    result = result.replace(regex, '<mark class="bg-yellow-200 rounded px-0.5">$1</mark>');
  }
  return result;
}

// ============================================================
// 工具函数
// ============================================================

/** 去除 HTML 标签 */
export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
