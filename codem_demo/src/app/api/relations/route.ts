import { NextRequest, NextResponse } from "next/server";
import {
  autoDetectRelations,
  createRelation,
  deleteRelation,
  updateRelationType,
  getKnowledgeGraph,
  getDocumentRelations,
  RELATION_TYPES,
  type RelationType,
} from "@/lib/knowledge-graph";

/** GET /api/relations — 获取知识图谱 / 文档关联列表 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("document_id");

  if (documentId) {
    const relations = await getDocumentRelations(documentId);
    return NextResponse.json({ relations });
  }

  const graph = await getKnowledgeGraph(documentId || undefined);
  return NextResponse.json({ ...graph, relationTypes: RELATION_TYPES });
}

/** POST /api/relations — 自动检测 / 手动建立关联 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action } = body as { action?: string };

  // 自动检测关联
  if (action === "auto_detect") {
    const { threshold } = body as { threshold?: number };
    const result = await autoDetectRelations(threshold ?? 0.7);
    return NextResponse.json(result);
  }

  // 手动建立关联
  if (action === "create") {
    const { from_doc_id, to_doc_id, relation_type } = body as {
      from_doc_id?: string; to_doc_id?: string; relation_type?: RelationType;
    };
    if (!from_doc_id || !to_doc_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "from_doc_id 和 to_doc_id 不能为空" } },
        { status: 400 },
      );
    }
    try {
      const id = await createRelation(from_doc_id, to_doc_id, relation_type || "related");
      return NextResponse.json({ id }, { status: 201 });
    } catch (e) {
      return NextResponse.json(
        { error: { code: "CONFLICT", message: e instanceof Error ? e.message : "创建失败" } },
        { status: 400 },
      );
    }
  }

  // 更新关联类型
  if (action === "update_type") {
    const { relation_id, relation_type } = body as {
      relation_id?: string; relation_type?: RelationType;
    };
    if (!relation_id || !relation_type) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "relation_id 和 relation_type 不能为空" } },
        { status: 400 },
      );
    }
    await updateRelationType(relation_id, relation_type);
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "未知 action" } }, { status: 400 });
}

/** DELETE /api/relations — 删除关联 */
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const relationId = searchParams.get("id");

  if (!relationId) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "id 不能为空" } },
      { status: 400 },
    );
  }

  await deleteRelation(relationId);
  return NextResponse.json({ success: true });
}
