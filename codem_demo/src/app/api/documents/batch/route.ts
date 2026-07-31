/** POST /api/documents/batch — 批量操作
 * 支持批量移动到文件夹、批量删除
 *
 * Body:
 *   action: "move" | "delete"
 *   document_ids: string[]
 *   folder_id?: string  (move 时目标文件夹)
 */
export async function POST(request: Request) {
  const body = await request.json();
  const { action, document_ids, folder_id } = body as {
    action?: "move" | "delete";
    document_ids?: string[];
    folder_id?: string;
  };

  if (!action || !["move", "delete"].includes(action)) {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: "action 必须是 move 或 delete" } },
      { status: 400 },
    );
  }

  if (!document_ids || !Array.isArray(document_ids) || document_ids.length === 0) {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: "document_ids 不能为空" } },
      { status: 400 },
    );
  }

  if (action === "move") {
    // 验证目标文件夹
    if (folder_id) {
      const { prisma } = await import("@/lib/db");
      const folder = await prisma.folder.findUnique({ where: { id: folder_id } });
      if (!folder) {
        return Response.json(
          { error: { code: "NOT_FOUND", message: "目标文件夹不存在" } },
          { status: 400 },
        );
      }
    }

    const { prisma } = await import("@/lib/db");
    const result = await prisma.document.updateMany({
      where: { id: { in: document_ids } },
      data: { folderId: folder_id || null },
    });

    return Response.json({ success: true, affected: result.count });
  }

  // action === "delete"
  const { prisma } = await import("@/lib/db");
  const result = await prisma.document.deleteMany({
    where: { id: { in: document_ids } },
  });

  return Response.json({ success: true, affected: result.count });
}
