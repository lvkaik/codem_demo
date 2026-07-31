import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { tokenize } from "@/lib/vector-search";

/** GET /api/tags — 标签列表（含分组和文档数） */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("document_id");

  if (documentId) {
    // 获取文档的标签
    const docTags = await prisma.documentTag.findMany({
      where: { documentId },
      include: { tag: true },
    });
    return NextResponse.json({ tags: docTags.map((dt) => dt.tag) });
  }

  // 全部标签 + 每个标签的文档数
  const tags = await prisma.tag.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { documents: true } } },
  });

  // 按分组组织
  const grouped: Record<string, Array<{ id: string; name: string; color: string; count: number }>> = {};
  for (const t of tags) {
    const group = t.groupName;
    if (!grouped[group]) grouped[group] = [];
    grouped[group].push({
      id: t.id,
      name: t.name,
      color: t.color,
      count: t._count.documents,
    });
  }

  return NextResponse.json({ tags, grouped });
}

/** POST /api/tags — 创建标签 / 给文档打标签 / 自动推荐标签 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action } = body as { action?: string };

  // 创建标签
  if (action === "create" || !action) {
    const { name, group_name, color } = body as {
      name?: string; group_name?: string; color?: string;
    };
    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "name 不能为空" } },
        { status: 400 },
      );
    }
    const existing = await prisma.tag.findUnique({ where: { name: name.trim() } });
    if (existing) {
      return NextResponse.json({ tag: existing });
    }
    const tag = await prisma.tag.create({
      data: { name: name.trim(), groupName: group_name || "default", color: color || "#6b7280" },
    });
    return NextResponse.json({ tag }, { status: 201 });
  }

  // 给文档打标签
  if (action === "attach") {
    const { document_id, tag_name, group_name } = body as {
      document_id?: string; tag_name?: string; group_name?: string;
    };
    if (!document_id || !tag_name) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "document_id 和 tag_name 不能为空" } },
        { status: 400 },
      );
    }
    // 找或创建标签
    let tag = await prisma.tag.findUnique({ where: { name: tag_name.trim() } });
    if (!tag) {
      tag = await prisma.tag.create({
        data: { name: tag_name.trim(), groupName: group_name || "default" },
      });
    }
    // 关联
    try {
      await prisma.documentTag.create({
        data: { documentId: document_id, tagId: tag.id },
      });
    } catch {
      // 已存在则忽略
    }
    return NextResponse.json({ success: true, tagId: tag.id });
  }

  // 从文档移除标签
  if (action === "detach") {
    const { document_id, tag_id } = body as { document_id?: string; tag_id?: string };
    if (!document_id || !tag_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "document_id 和 tag_id 不能为空" } },
        { status: 400 },
      );
    }
    await prisma.documentTag.delete({
      where: { documentId_tagId: { documentId: document_id, tagId: tag_id } },
    });
    return NextResponse.json({ success: true });
  }

  // 自动推荐标签（基于文档内容关键词提取）
  if (action === "auto_suggest") {
    const { document_id } = body as { document_id?: string };
    if (!document_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "document_id 不能为空" } },
        { status: 400 },
      );
    }
    const doc = await prisma.document.findUnique({
      where: { id: document_id },
      select: { title: true, content: true },
    });
    if (!doc) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "文档不存在" } }, { status: 404 });
    }

    // 提取标题+正文的关键词作为推荐标签
    const text = `${doc.title} ${doc.content.replace(/<[^>]*>/g, " ")}`;
    const tokens = tokenize(text);
    const freq = new Map<string, number>();
    for (const t of tokens) {
      if (t.length < 2) continue;
      freq.set(t, (freq.get(t) ?? 0) + 1);
    }
    const suggestions = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([word]) => word);

    return NextResponse.json({ suggestions });
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "未知 action" } }, { status: 400 });
}

/** DELETE /api/tags — 删除标签 */
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tagId = searchParams.get("id");
  if (!tagId) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "id 不能为空" } },
      { status: 400 },
    );
  }
  await prisma.tag.delete({ where: { id: tagId } });
  return NextResponse.json({ success: true });
}
