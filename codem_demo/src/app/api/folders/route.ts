import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** GET /api/folders — 文件夹树（含子文件夹和文档数量） */
export async function GET() {
  const folders = await prisma.folder.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      _count: { select: { documents: true } },
    },
  });

  // 构建树形结构
  const tree = buildFolderTree(folders);
  return NextResponse.json({ folders: tree });
}

/** POST /api/folders — 创建文件夹 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { name, parent_id, sort_order } = body as {
    name?: string;
    parent_id?: string;
    sort_order?: number;
  };

  if (!name || name.trim().length === 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "name 不能为空" } },
      { status: 400 },
    );
  }

  // 验证父文件夹存在（如果指定了）
  if (parent_id) {
    const parent = await prisma.folder.findUnique({ where: { id: parent_id } });
    if (!parent) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "父文件夹不存在" } },
        { status: 400 },
      );
    }
  }

  // 检查无限层级（防止循环引用）
  if (parent_id) {
    const depth = await getFolderDepth(parent_id);
    if (depth >= 50) {
      return NextResponse.json(
        { error: { code: "MAX_DEPTH", message: "文件夹层级不能超过 50 层" } },
        { status: 400 },
      );
    }
  }

  const folder = await prisma.folder.create({
    data: {
      name: name.trim(),
      parentId: parent_id || null,
      sortOrder: sort_order ?? 0,
    },
  });

  return NextResponse.json({ folder }, { status: 201 });
}

/** 文件夹树节点 */
interface FolderTreeNode {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  documentCount: number;
  children: FolderTreeNode[];
}

/** 构建文件夹树 */
function buildFolderTree(
  folders: Array<{ id: string; name: string; parentId: string | null; sortOrder: number; _count: { documents: number } }>,
): FolderTreeNode[] {
  const map = new Map<string, FolderTreeNode>();
  folders.forEach((f) => {
    map.set(f.id, {
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      sortOrder: f.sortOrder,
      documentCount: f._count.documents,
      children: [],
    });
  });

  const roots: FolderTreeNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/** 获取文件夹深度 */
async function getFolderDepth(folderId: string): Promise<number> {
  let depth = 0;
  let currentId: string | null = folderId;
  while (currentId && depth < 100) {
    const folder: { parentId: string | null } | null = await prisma.folder.findUnique({
      where: { id: currentId },
      select: { parentId: true },
    });
    if (!folder) break;
    currentId = folder.parentId;
    depth++;
  }
  return depth;
}
