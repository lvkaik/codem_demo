/**
 * 知识关联引擎
 * 自动关联分析（TF-IDF 语义相似度）+ 关联类型分类 + 手动关联管理
 */

import { prisma } from "@/lib/db";
import { computeTfidfVector, cosineSimilarity, buildIdfMap, stripHtml, tokenize } from "@/lib/vector-search";

// ============================================================
// 类型定义
// ============================================================

/** 关联类型：4 种分类 */
export type RelationType = "related" | "extends" | "contradicts" | "supports";

export const RELATION_TYPES: Array<{ key: RelationType; label: string; color: string; desc: string }> = [
  { key: "related", label: "相关", color: "#6366f1", desc: "内容主题相关，可互相参考" },
  { key: "extends", label: "延伸", color: "#10b981", desc: "一方是对另一方的深入展开" },
  { key: "contradicts", label: "矛盾", color: "#ef4444", desc: "观点或结论相互矛盾" },
  { key: "supports", label: "支持", color: "#f59e0b", desc: "一方的论据支持另一方的结论" },
];

export interface RelationNode {
  id: string;
  title: string;
  folderId: string | null;
}

export interface RelationEdge {
  id: string;
  source: string;
  target: string;
  type: RelationType;
  strength: number;
  isAuto: boolean;
}

export interface KnowledgeGraph {
  nodes: Array<RelationNode & { degree: number }>;
  edges: RelationEdge[];
}

// ============================================================
// 自动关联 — 语义相似度 ≥ 阈值时自动建立关联
// ============================================================

/**
 * 分析所有文档间的语义关联
 * 使用 TF-IDF 向量余弦相似度，≥ threshold(默认0.7) 时自动建立关联
 */
export async function autoDetectRelations(
  threshold = 0.7,
  maxPerDoc = 10,
): Promise<{ created: number; details: Array<{ fromDocId: string; toDocId: string; score: number }> }> {
  const docs = await prisma.document.findMany({
    select: { id: true, title: true, content: true },
  });

  if (docs.length < 2) return { created: 0, details: [] };

  // 预计算所有文档的 TF-IDF 向量
  const corpusTexts = docs.map((d) => stripHtml(d.content));
  const idfMap = buildIdfMap(corpusTexts);
  const docVectors = docs.map((d) => {
    const text = stripHtml(d.content);
    return { id: d.id, title: d.title, vec: computeTfidfVector(text, idfMap) };
  });

  // 计算两两相似度
  const candidates: Array<{ fromDocId: string; toDocId: string; score: number }> = [];
  for (let i = 0; i < docVectors.length; i++) {
    for (let j = i + 1; j < docVectors.length; j++) {
      const score = cosineSimilarity(docVectors[i].vec, docVectors[j].vec);
      if (score >= threshold) {
        candidates.push({
          fromDocId: docVectors[i].id,
          toDocId: docVectors[j].id,
          score,
        });
      }
    }
  }

  // 每篇文档最多 maxPerDoc 条自动关联（取相似度最高的）
  const perDocCount = new Map<string, number>();
  candidates.sort((a, b) => b.score - a.score);

  const toCreate: Array<{ fromDocId: string; toDocId: string; score: number }> = [];
  for (const c of candidates) {
    const fromCount = perDocCount.get(c.fromDocId) ?? 0;
    const toCount = perDocCount.get(c.toDocId) ?? 0;
    if (fromCount >= maxPerDoc || toCount >= maxPerDoc) continue;
    toCreate.push(c);
    perDocCount.set(c.fromDocId, fromCount + 1);
    perDocCount.set(c.toDocId, toCount + 1);
  }

  // 清除旧的自动关联（保留手动关联）
  await prisma.documentRelation.deleteMany({ where: { isAuto: true } });

  // 批量创建
  for (const c of toCreate) {
    await prisma.documentRelation.create({
      data: {
        fromDocId: c.fromDocId,
        toDocId: c.toDocId,
        relationType: "related", // 自动关联默认 "相关" 类型
        strength: c.score,
        isAuto: true,
      },
    });
  }

  return { created: toCreate.length, details: toCreate };
}

// ============================================================
// 手动关联 — 建立 / 删除
// ============================================================

/** 建立手动关联 */
export async function createRelation(
  fromDocId: string,
  toDocId: string,
  relationType: RelationType = "related",
): Promise<string> {
  if (fromDocId === toDocId) throw new Error("不能与自身建立关联");

  // 检查是否已存在（任一方向）
  const existing = await prisma.documentRelation.findFirst({
    where: {
      OR: [
        { fromDocId, toDocId },
        { fromDocId: toDocId, toDocId: fromDocId },
      ],
    },
  });
  if (existing) throw new Error("关联已存在");

  const rel = await prisma.documentRelation.create({
    data: { fromDocId, toDocId, relationType, strength: 1.0, isAuto: false },
  });
  return rel.id;
}

/** 删除关联 */
export async function deleteRelation(relationId: string): Promise<void> {
  await prisma.documentRelation.delete({ where: { id: relationId } });
}

/** 更新关联类型（手动关联可修改类型） */
export async function updateRelationType(
  relationId: string,
  relationType: RelationType,
): Promise<void> {
  await prisma.documentRelation.update({
    where: { id: relationId },
    data: { relationType, isAuto: false },
  });
}

// ============================================================
// 知识图谱 — 获取节点和边
// ============================================================

/** 获取知识图谱数据（用于前端力导向图可视化） */
export async function getKnowledgeGraph(documentId?: string): Promise<KnowledgeGraph> {
  const relations = documentId
    ? await prisma.documentRelation.findMany({
        where: { OR: [{ fromDocId: documentId }, { toDocId: documentId }] },
      })
    : await prisma.documentRelation.findMany();

  // 收集所有涉及的文档 ID
  const docIds = new Set<string>();
  relations.forEach((r) => {
    docIds.add(r.fromDocId);
    docIds.add(r.toDocId);
  });

  // 查询文档信息
  const docs = await prisma.document.findMany({
    where: { id: { in: [...docIds] } },
    select: { id: true, title: true, folderId: true },
  });
  const docMap = new Map(docs.map((d) => [d.id, d]));

  // 计算节点度数
  const degreeMap = new Map<string, number>();
  relations.forEach((r) => {
    degreeMap.set(r.fromDocId, (degreeMap.get(r.fromDocId) ?? 0) + 1);
    degreeMap.set(r.toDocId, (degreeMap.get(r.toDocId) ?? 0) + 1);
  });

  const nodes: KnowledgeGraph["nodes"] = docs.map((d) => ({
    ...d,
    degree: degreeMap.get(d.id) ?? 0,
  }));

  const edges: KnowledgeGraph["edges"] = relations.map((r) => ({
    id: r.id,
    source: r.fromDocId,
    target: r.toDocId,
    type: r.relationType as RelationType,
    strength: r.strength,
    isAuto: r.isAuto,
  }));

  return { nodes, edges };
}

/** 获取文档的关联列表 */
export async function getDocumentRelations(documentId: string): Promise<
  Array<{
    relationId: string;
    relationType: RelationType;
    strength: number;
    isAuto: boolean;
    document: { id: string; title: string; folderId: string | null };
  }>
> {
  const relations = await prisma.documentRelation.findMany({
    where: { OR: [{ fromDocId: documentId }, { toDocId: documentId }] },
    include: {
      fromDoc: { select: { id: true, title: true, folderId: true } },
      toDoc: { select: { id: true, title: true, folderId: true } },
    },
  });

  return relations.map((r) => {
    const isFrom = r.fromDocId === documentId;
    const otherDoc = isFrom ? r.toDoc : r.fromDoc;
    return {
      relationId: r.id,
      relationType: r.relationType as RelationType,
      strength: r.strength,
      isAuto: r.isAuto,
      document: otherDoc,
    };
  });
}
