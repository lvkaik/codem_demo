import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** PATCH /api/documents/:id/quick-action — 收藏/置顶/取消 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const body = await request.json();
  const { action, value } = body as { action?: string; value?: boolean };

  const doc = await prisma.document.findUnique({ where: { id: params.id } });
  if (!doc) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文档不存在" } },
      { status: 404 },
    );
  }

  if (action === "favorite") {
    const updated = await prisma.document.update({
      where: { id: params.id },
      data: { isFavorite: value ?? !doc.isFavorite },
    });
    return NextResponse.json({ isFavorite: updated.isFavorite });
  }

  if (action === "pin") {
    const updated = await prisma.document.update({
      where: { id: params.id },
      data: { isPinned: value ?? !doc.isPinned },
    });
    return NextResponse.json({ isPinned: updated.isPinned });
  }

  return NextResponse.json(
    { error: { code: "BAD_REQUEST", message: "未知 action，支持 favorite / pin" } },
    { status: 400 },
  );
}

/** GET /api/documents/quick-actions — 获取收藏/置顶/最近编辑列表 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "recent";
  const limit = parseInt(searchParams.get("limit") || "10", 10);

  let documents;
  switch (type) {
    case "favorites":
      documents = await prisma.document.findMany({
        where: { isFavorite: true },
        orderBy: { updatedAt: "desc" },
        take: limit,
        select: { id: true, title: true, updatedAt: true, isFavorite: true, isPinned: true },
      });
      break;
    case "pinned":
      documents = await prisma.document.findMany({
        where: { isPinned: true },
        orderBy: { updatedAt: "desc" },
        take: limit,
        select: { id: true, title: true, updatedAt: true, isFavorite: true, isPinned: true },
      });
      break;
    case "recent":
    default:
      documents = await prisma.document.findMany({
        orderBy: { updatedAt: "desc" },
        take: limit,
        select: { id: true, title: true, updatedAt: true, isFavorite: true, isPinned: true },
      });
      break;
  }

  return NextResponse.json({ documents });
}
