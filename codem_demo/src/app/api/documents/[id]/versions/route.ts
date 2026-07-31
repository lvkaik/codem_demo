import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const MAX_VERSIONS = 20; // 保留最近 20 个版本

/** GET /api/documents/:id/versions — 获取文档版本历史 */
export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  const versions = await prisma.docVersion.findMany({
    where: { documentId: params.id },
    orderBy: { versionNo: "desc" },
  });

  return NextResponse.json({ versions });
}

/** POST /api/documents/:id/versions — 保存当前版本 / 回滚 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const body = await request.json();
  const { action } = body as { action?: string };

  const doc = await prisma.document.findUnique({ where: { id: params.id } });
  if (!doc) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "文档不存在" } },
      { status: 404 },
    );
  }

  // 保存当前版本
  if (action === "save" || !action) {
    // 获取当前最大版本号
    const latest = await prisma.docVersion.findFirst({
      where: { documentId: params.id },
      orderBy: { versionNo: "desc" },
      select: { versionNo: true },
    });
    const nextVersionNo = (latest?.versionNo ?? 0) + 1;

    // 创建版本
    const version = await prisma.docVersion.create({
      data: {
        documentId: params.id,
        content: doc.content,
        title: doc.title,
        versionNo: nextVersionNo,
      },
    });

    // 清理旧版本，只保留最近 MAX_VERSIONS 个
    const allVersions = await prisma.docVersion.findMany({
      where: { documentId: params.id },
      orderBy: { versionNo: "desc" },
      select: { id: true },
    });
    if (allVersions.length > MAX_VERSIONS) {
      const toDelete = allVersions.slice(MAX_VERSIONS);
      await prisma.docVersion.deleteMany({
        where: { id: { in: toDelete.map((v) => v.id) } },
      });
    }

    return NextResponse.json({ version }, { status: 201 });
  }

  // 回滚到指定版本
  if (action === "rollback") {
    const { version_id } = body as { version_id?: string };
    if (!version_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "version_id 不能为空" } },
        { status: 400 },
      );
    }

    const targetVersion = await prisma.docVersion.findUnique({
      where: { id: version_id },
    });
    if (!targetVersion || targetVersion.documentId !== params.id) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "版本不存在" } },
        { status: 404 },
      );
    }

    // 回滚前先保存当前内容为新版本
    const latest = await prisma.docVersion.findFirst({
      where: { documentId: params.id },
      orderBy: { versionNo: "desc" },
      select: { versionNo: true },
    });
    await prisma.docVersion.create({
      data: {
        documentId: params.id,
        content: doc.content,
        title: doc.title,
        versionNo: (latest?.versionNo ?? 0) + 1,
      },
    });

    // 恢复文档内容
    const updated = await prisma.document.update({
      where: { id: params.id },
      data: {
        content: targetVersion.content,
        title: targetVersion.title,
      },
    });

    return NextResponse.json({ document: updated, restoredFrom: targetVersion.versionNo });
  }

  // 对比两个版本
  if (action === "diff") {
    const { from_version_id, to_version_id } = body as {
      from_version_id?: string; to_version_id?: string;
    };
    if (!from_version_id || !to_version_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "from_version_id 和 to_version_id 不能为空" } },
        { status: 400 },
      );
    }
    const [fromVer, toVer] = await Promise.all([
      prisma.docVersion.findUnique({ where: { id: from_version_id } }),
      prisma.docVersion.findUnique({ where: { id: to_version_id } }),
    ]);
    if (!fromVer || !toVer) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "版本不存在" } },
        { status: 404 },
      );
    }
    return NextResponse.json({
      from: { versionNo: fromVer.versionNo, content: fromVer.content, title: fromVer.title },
      to: { versionNo: toVer.versionNo, content: toVer.content, title: toVer.title },
    });
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "未知 action" } }, { status: 400 });
}
