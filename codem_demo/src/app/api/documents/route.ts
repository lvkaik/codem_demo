import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** GET /api/documents — 文档列表（支持关键词搜索） */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");

  const documents = await prisma.document.findMany({
    where: q
      ? {
          OR: [
            { title: { contains: q } },
            { content: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: "desc" },
    include: {
      tags: { include: { tag: true } },
    },
  });

  return NextResponse.json({ documents });
}

/** POST /api/documents — 创建文档 */
export async function POST(request: NextRequest) {
  const body = await request.json();

  const { title, content } = body as { title?: string; content?: string };

  if (!title || title.trim().length === 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "title 不能为空" } },
      { status: 400 },
    );
  }

  const document = await prisma.document.create({
    data: {
      title: title.trim(),
      content: content ?? "",
    },
  });

  return NextResponse.json({ document }, { status: 201 });
}
