/**
 * 摘要引擎 — 单文档摘要 / 主题跨文档摘要 / 增量摘要
 * 基于抽取式摘要（TextRank 变体），无外部 LLM 依赖
 */

import { prisma } from "@/lib/db";
import { stripHtml, tokenize, chunkDocument } from "@/lib/vector-search";

// ============================================================
// 类型定义
// ============================================================

export interface SummaryResult {
  summary: string;
  keyPoints: string[];
  sourceCount: number;
  sources?: Array<{ documentId: string; title: string; chunkIndex: number }>;
  isIncremental?: boolean;
  changedParts?: string[];
}

// ============================================================
// TextRank 抽取式摘要
// ============================================================

/** 将文本分割为句子 */
function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  // 按句号、问号、感叹号、换行分割
  const sentences = clean
    .split(/[。！？\n.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 5);
  return sentences;
}

/** 计算句子间的相似度（基于词重叠） */
function sentenceSimilarity(s1: string, s2: string): number {
  const tokens1 = new Set(tokenize(s1));
  const tokens2 = new Set(tokenize(s2));
  const intersection = [...tokens1].filter((t) => tokens2.has(t)).length;
  const union = tokens1.size + tokens2.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** TextRank 算法：迭代计算句子重要性 */
function textRank(sentences: string[], iterations = 30, dampingFactor = 0.85): Map<number, number> {
  const n = sentences.length;
  if (n === 0) return new Map();
  if (n === 1) return new Map([[0, 1.0]]);

  // 构建相似度矩阵
  const simMatrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sim = sentenceSimilarity(sentences[i], sentences[j]);
      simMatrix[i][j] = sim;
      simMatrix[j][i] = sim;
    }
  }

  // 归一化
  const rowSums = simMatrix.map((row) => row.reduce((sum, v) => sum + v, 0));
  for (let i = 0; i < n; i++) {
    if (rowSums[i] > 0) {
      for (let j = 0; j < n; j++) {
        simMatrix[i][j] /= rowSums[i];
      }
    }
  }

  // 迭代计算
  let scores = new Array(n).fill(1 / n);
  for (let iter = 0; iter < iterations; iter++) {
    const newScores = new Array(n).fill((1 - dampingFactor) / n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j) {
          newScores[i] += dampingFactor * simMatrix[j][i] * scores[j];
        }
      }
    }
    scores = newScores;
  }

  const result = new Map<number, number>();
  scores.forEach((s, i) => result.set(i, s));
  return result;
}

/** 提取关键句作为摘要 */
function extractSummary(text: string, maxSentences = 3, maxLength = 500): { summary: string; keyPoints: string[] } {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return { summary: text.slice(0, maxLength), keyPoints: [] };
  if (sentences.length <= maxSentences) return { summary: sentences.join("。"), keyPoints: sentences };

  const scores = textRank(sentences);
  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxSentences)
    .sort((a, b) => a[0] - b[0]); // 按原顺序排列

  const summary = ranked.map(([i]) => sentences[i]).join("。");
  const keyPoints = ranked.slice(0, Math.min(3, ranked.length)).map(([i]) => sentences[i]);

  // 长度控制
  const trimmed = summary.length > maxLength
    ? summary.slice(0, maxLength) + "..."
    : summary;

  return { summary: trimmed, keyPoints };
}

// ============================================================
// 单文档摘要
// ============================================================

/** 生成单文档摘要，长度可控 */
export async function summarizeDocument(
  documentId: string,
  maxSentences = 3,
  maxLength = 500,
): Promise<SummaryResult> {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { id: true, title: true, content: true, summary: true },
  });

  if (!doc) throw new Error("文档不存在");

  const text = stripHtml(doc.content);
  const { summary, keyPoints } = extractSummary(text, maxSentences, maxLength);

  // 保存摘要到文档
  await prisma.document.update({
    where: { id: documentId },
    data: { summary },
  });

  return {
    summary,
    keyPoints,
    sourceCount: 1,
  };
}

// ============================================================
// 主题摘要 — 跨文档整合
// ============================================================

/** 生成跨文档主题摘要 */
export async function summarizeTopic(
  documentIds: string[],
  maxSentences = 5,
  maxLength = 800,
): Promise<SummaryResult> {
  const docs = await prisma.document.findMany({
    where: { id: { in: documentIds } },
    select: { id: true, title: true, content: true },
  });

  if (docs.length === 0) {
    return { summary: "未找到指定文档", keyPoints: [], sourceCount: 0 };
  }

  // 合并所有文档内容，标注来源
  const allSentences: Array<{ text: string; docId: string; docTitle: string; sentIdx: number }> = [];
  const sources: Array<{ documentId: string; title: string; chunkIndex: number }> = [];

  for (const doc of docs) {
    const text = stripHtml(doc.content);
    const sentences = splitSentences(text);
    sentences.forEach((sent, i) => {
      allSentences.push({ text: sent, docId: doc.id, docTitle: doc.title, sentIdx: i });
    });
    sources.push({ documentId: doc.id, title: doc.title, chunkIndex: 0 });
  }

  // 对所有句子做 TextRank
  const allTexts = allSentences.map((s) => s.text);
  const scores = textRank(allTexts);
  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxSentences)
    .sort((a, b) => a[0] - b[0]); // 按原顺序

  // 构建带来源标注的摘要
  const summaryParts = ranked.map(([idx]) => {
    const s = allSentences[idx];
    return `${s.text} [来源：${s.docTitle}]`;
  });
  const summary = summaryParts.join("。");
  const keyPoints = ranked.slice(0, 3).map(([idx]) => allSentences[idx].text);

  const trimmed = summary.length > maxLength
    ? summary.slice(0, maxLength) + "..."
    : summary;

  return {
    summary: trimmed,
    keyPoints,
    sourceCount: docs.length,
    sources,
  };
}

// ============================================================
// 增量摘要 — 仅更新变化部分
// ============================================================

/** 增量更新摘要：对比已有摘要，仅更新变化部分 */
export async function incrementalSummarize(
  documentId: string,
  oldContent: string,
  newContent: string,
  maxSentences = 3,
  maxLength = 500,
): Promise<SummaryResult> {
  const oldText = stripHtml(oldContent);
  const newText = stripHtml(newContent);

  // 找出变化的部分
  const oldSentences = new Set(splitSentences(oldText));
  const newSentences = splitSentences(newText);

  // 新增或修改的句子
  const changedSentences = newSentences.filter((s) => !oldSentences.has(s));
  const changedParts = changedSentences.slice(0, 5);

  if (changedSentences.length === 0) {
    // 无变化，返回已有摘要
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      select: { summary: true },
    });
    return {
      summary: doc?.summary || "",
      keyPoints: [],
      sourceCount: 1,
      isIncremental: true,
      changedParts: [],
    };
  }

  // 对变化部分 + 部分旧句子的组合做摘要
  // 保留旧摘要的核心句子，加入新变化的句子
  const oldSummarySentences = splitSentences(
    (await prisma.document.findUnique({
      where: { id: documentId },
      select: { summary: true },
    }))?.summary || "",
  );

  const combined = [...oldSummarySentences.slice(0, 2), ...changedSentences];
  const { summary, keyPoints } = extractSummary(combined.join("。"), maxSentences, maxLength);

  // 保存更新后的摘要
  await prisma.document.update({
    where: { id: documentId },
    data: { summary },
  });

  return {
    summary,
    keyPoints,
    sourceCount: 1,
    isIncremental: true,
    changedParts,
  };
}
