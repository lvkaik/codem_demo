/**
 * 知识推荐引擎
 * 相关推荐（基于内容+阅读历史） + 盲区发现（覆盖度统计+薄弱领域）
 */

import { prisma } from "@/lib/db";
import {
  computeTfidfVector,
  cosineSimilarity,
  buildIdfMap,
  stripHtml,
  tokenize,
} from "@/lib/vector-search";

// ============================================================
// 类型定义
// ============================================================

export interface RecommendationItem {
  documentId: string;
  title: string;
  snippet: string;
  score: number;
  reason: string;
}

export interface CoverageStat {
  tag: string;
  count: number;
  percentage: number;
  avgContentLength: number;
  weakness: boolean;
}

export interface BlindSpotReport {
  totalDocs: number;
  totalTags: number;
  coverage: CoverageStat[];
  weakAreas: string[];
  suggestions: string[];
}

// ============================================================
// 相关推荐 — 基于内容相似度 + 阅读历史
// ============================================================

/** 简易阅读历史（基于最近访问，用 updatedAt 代理） */
async function getRecentDocIds(limit = 5): Promise<string[]> {
  const recent = await prisma.document.findMany({
    orderBy: { updatedAt: "desc" },
    take: limit,
    select: { id: true },
  });
  return recent.map((d) => d.id);
}

/**
 * 基于当前文档内容 + 阅读历史推荐相关文档
 * 策略：内容相似度(0.7) + 阅读历史共现(0.3)
 */
export async function getRecommendations(
  documentId: string,
  limit = 5,
): Promise<RecommendationItem[]> {
  const currentDoc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { id: true, title: true, content: true, tags: { include: { tag: true } } },
  });

  if (!currentDoc) return [];

  // 获取所有其他文档
  const otherDocs = await prisma.document.findMany({
    where: { id: { not: documentId } },
    select: {
      id: true, title: true, content: true, folderId: true,
      tags: { include: { tag: true } },
    },
    take: 100,
  });

  if (otherDocs.length === 0) return [];

  // TF-IDF 相似度
  const allTexts = [stripHtml(currentDoc.content), ...otherDocs.map((d) => stripHtml(d.content))];
  const idfMap = buildIdfMap(allTexts);
  const currentVec = computeTfidfVector(stripHtml(currentDoc.content), idfMap);

  // 当前文档标签集合
  const currentTags = new Set(currentDoc.tags.map((t) => t.tag.name));

  // 阅读历史
  const recentIds = new Set(await getRecentDocIds(10));

  const scored = otherDocs.map((d) => {
    const docVec = computeTfidfVector(stripHtml(d.content), idfMap);
    const contentScore = cosineSimilarity(currentVec, docVec);

    // 标签重叠加分
    const docTags = new Set(d.tags.map((t) => t.tag.name));
    const tagOverlap = [...currentTags].filter((t) => docTags.has(t)).length;
    const tagScore = currentTags.size > 0 ? tagOverlap / currentTags.size : 0;

    // 阅读历史加分（最近看过的文档关联性更高）
    const historyScore = recentIds.has(d.id) ? 0.1 : 0;

    const totalScore = contentScore * 0.7 + tagScore * 0.2 + historyScore;
    const reason = contentScore > 0.3
      ? "内容高度相关"
      : tagScore > 0.5
        ? "标签相似"
        : historyScore > 0
          ? "最近编辑"
          : "可能感兴趣";

    return {
      documentId: d.id,
      title: d.title,
      snippet: stripHtml(d.content).slice(0, 150),
      score: totalScore,
      reason,
    };
  });

  return scored
    .filter((s) => s.score > 0.01)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// ============================================================
// 盲区发现 — 知识覆盖度统计 + 薄弱领域提示
// ============================================================

/** 分析知识覆盖度，发现薄弱领域 */
export async function analyzeBlindSpots(): Promise<BlindSpotReport> {
  const docs = await prisma.document.findMany({
    select: { id: true, content: true, tags: { include: { tag: true } } },
  });

  const totalDocs = docs.length;
  if (totalDocs === 0) {
    return { totalDocs: 0, totalTags: 0, coverage: [], weakAreas: [], suggestions: ["还没有任何文档，先导入一些知识吧！"] };
  }

  // 按标签统计覆盖度
  const tagStats = new Map<string, { count: number; totalLength: number }>();
  for (const doc of docs) {
    const text = stripHtml(doc.content);
    const tags = doc.tags.map((t) => t.tag.name);
    if (tags.length === 0) {
      // 无标签文档归入 "未分类"
      const key = "未分类";
      const s = tagStats.get(key) ?? { count: 0, totalLength: 0 };
      s.count++;
      s.totalLength += text.length;
      tagStats.set(key, s);
    } else {
      for (const tag of tags) {
        const s = tagStats.get(tag) ?? { count: 0, totalLength: 0 };
        s.count++;
        s.totalLength += text.length;
        tagStats.set(tag, s);
      }
    }
  }

  // 计算覆盖度
  const coverage: CoverageStat[] = Array.from(tagStats.entries())
    .map(([tag, s]) => ({
      tag,
      count: s.count,
      percentage: (s.count / totalDocs) * 100,
      avgContentLength: s.count > 0 ? Math.round(s.totalLength / s.count) : 0,
      weakness: false,
    }))
    .sort((a, b) => b.count - a.count);

  // 薄弱领域判定：文档数 ≤ 总文档数的 10% 或平均内容长度 < 200
  const weaknessThreshold = Math.max(1, Math.ceil(totalDocs * 0.1));
  for (const c of coverage) {
    c.weakness = c.count <= weaknessThreshold || c.avgContentLength < 200;
  }

  const weakAreas = coverage.filter((c) => c.weakness).map((c) => c.tag);

  // 生成建议
  const suggestions: string[] = [];
  if (weakAreas.length > 0) {
    suggestions.push(`以下领域知识较薄弱，建议补充：${weakAreas.join("、")}`);
  }
  if (coverage.some((c) => c.tag === "未分类" && c.count > totalDocs * 0.3)) {
    suggestions.push("超过 30% 的文档未打标签，建议补充标签以便更好地组织知识");
  }
  const avgDocsPerTag = coverage.length > 0 ? totalDocs / coverage.length : 0;
  if (avgDocsPerTag < 2) {
    suggestions.push("每个标签下平均文档数较少，考虑合并相似标签或增加内容");
  }
  if (suggestions.length === 0) {
    suggestions.push("知识覆盖度良好，继续保持！");
  }

  return {
    totalDocs,
    totalTags: tagStats.size,
    coverage,
    weakAreas,
    suggestions,
  };
}
