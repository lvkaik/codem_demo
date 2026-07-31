import { Navbar } from "@/components/Navbar";
import { prisma } from "@/lib/db";
import { FolderTree } from "./FolderTree";

export const dynamic = "force-dynamic";

/** 文件夹管理页 */
export default async function FoldersPage() {
  const folders = await prisma.folder.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      _count: { select: { documents: true } },
    },
  });

  const documents = await prisma.document.findMany({
    where: { folderId: null },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true, folderId: true },
  });

  // 构建树形数据
  const tree = buildTree(folders);

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-gray-900">文件夹管理</h1>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* 左侧：文件夹树 */}
          <div className="lg:col-span-1">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-gray-700">文件夹结构</h2>
              <FolderTree folders={tree} />
            </div>
          </div>

          {/* 右侧：未分类文档 */}
          <div className="lg:col-span-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-medium text-gray-700">未分类文档</h2>
              {documents.length === 0 ? (
                <p className="py-8 text-center text-sm text-gray-400">没有未分类文档</p>
              ) : (
                <ul className="space-y-2">
                  {documents.map((doc) => (
                    <li key={doc.id}>
                      <a
                        href={`/documents/${doc.id}`}
                        className="flex items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-gray-50 transition-colors"
                      >
                        <span className="text-gray-700">{doc.title}</span>
                        <span className="text-xs text-gray-400">未分类</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

/** 文件夹数据库记录类型 */
type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  _count: { documents: number };
};

/** 文件夹树节点类型 */
type FolderNode = FolderRecord & { children: FolderNode[]; documentCount: number };

/** 构建文件夹树 */
function buildTree(folders: FolderRecord[]): FolderNode[] {
  const map = new Map<string, FolderNode>();
  folders.forEach((f) => {
    map.set(f.id, { ...f, children: [], documentCount: f._count.documents });
  });

  const roots: FolderNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
