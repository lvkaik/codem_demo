import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

interface RouteParams {
  params: { id: string };
}

/** GET /api/documents/:id — 文档详情 */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const document = await prisma.document.findUnique({
    where: { id: params.id },
    include: {
      tags: { include: { tag: true } },
      versions: { orderBy: { versionNo: "desc" }, take: 20 },
    },
  });

  if (!document) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文档不存在" } },
      { status: 404 },
    );
  }

  return NextResponse.json({ document });
}

/** PUT /api/documents/:id — 更新文档 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  const body = await request.json();
  const { title, content } = body as { title?: string; content?: string };

  const existing = await prisma.document.findUnique({
    where: { id: params.id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文档不存在" } },
      { status: 404 },
    );
  }

  // 如果内容变化了，保存一个历史版本
  const shouldSaveVersion = content !== undefined && content !== existing.content;

  const updated = await prisma.$transaction(async (tx) => {
    if (shouldSaveVersion) {
      const lastVersion = await tx.docVersion.findFirst({
        where: { documentId: params.id },
        orderBy: { versionNo: "desc" },
      });
      await tx.docVersion.create({
        data: {
          documentId: params.id,
          content: existing.content,
          title: existing.title,
        versionNo: (lastVersion?.versionNo ?? 0) + 1,
      },
      });
    }

    return tx.document.update({
      where: { id: params.id },
      data: {
        ...(title !== undefined ? { title: title.trim() } : {}),
        ...(content !== undefined ? { content } : {}),
      },
    });
  });

  return NextResponse.json({ document: updated });
}

/** DELETE /api/documents/:id — 删除文档 */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const existing = await prisma.document.findUnique({
    where: { id: params.id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文档不存在" } },
      { status: 404 },
    );
  }

  await prisma.document.delete({ where: { id: params.id } });

  return NextResponse.json({ success: true });
}
