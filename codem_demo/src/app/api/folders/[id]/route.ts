import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

interface RouteParams {
  params: { id: string };
}

/** GET /api/folders/:id — 文件夹详情（含子文件夹和文档列表） */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const folder = await prisma.folder.findUnique({
    where: { id: params.id },
    include: {
      children: { orderBy: { sortOrder: "asc" } },
      documents: {
        orderBy: { updatedAt: "desc" },
        select: { id: true, title: true, updatedAt: true },
      },
      _count: { select: { documents: true } },
    },
  });

  if (!folder) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文件夹不存在" } },
      { status: 404 },
    );
  }

  return NextResponse.json({ folder });
}

/** PUT /api/folders/:id — 更新文件夹（重命名 / 移动 / 排序） */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  const body = await request.json();
  const { name, parent_id, sort_order } = body as {
    name?: string;
    parent_id?: string | null;
    sort_order?: number;
  };

  const existing = await prisma.folder.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文件夹不存在" } },
      { status: 404 },
    );
  }

  // 防止循环引用：不能将自己设为自己的后代
  if (parent_id) {
    if (parent_id === params.id) {
      return NextResponse.json(
        { error: { code: "CIRCULAR_REF", message: "不能将文件夹移动到自身下" } },
        { status: 400 },
      );
    }
    // 检查 parent_id 是否是当前文件夹的后代
    const isDescendant = await checkIsDescendant(parent_id, params.id);
    if (isDescendant) {
      return NextResponse.json(
        { error: { code: "CIRCULAR_REF", message: "不能将文件夹移动到其子文件夹下" } },
        { status: 400 },
      );
    }
  }

  const updated = await prisma.folder.update({
    where: { id: params.id },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(parent_id !== undefined ? { parentId: parent_id || null } : {}),
      ...(sort_order !== undefined ? { sortOrder: sort_order } : {}),
    },
  });

  return NextResponse.json({ folder: updated });
}

/** DELETE /api/folders/:id — 删除文件夹（子文件夹和文档按 schema 级联/置空） */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const existing = await prisma.folder.findUnique({ where: { id: params.id } });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文件夹不存在" } },
      { status: 404 },
    );
  }

  await prisma.folder.delete({ where: { id: params.id } });
  return NextResponse.json({ success: true });
}

/** 检查 targetId 是否是 ancestorId 的后代 */
async function checkIsDescendant(targetId: string, ancestorId: string): Promise<boolean> {
  let currentId: string | null = targetId;
  let depth = 0;
  while (currentId && depth < 100) {
    if (currentId === ancestorId) return true;
    const folder: { parentId: string | null } | null = await prisma.folder.findUnique({
      where: { id: currentId },
      select: { parentId: true },
    });
    if (!folder) break;
    currentId = folder.parentId;
    depth++;
  }
  return false;
}
