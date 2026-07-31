import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { extractMetadata } from "@/lib/metadata-extractor";

/** POST /api/documents/ingest — REST API 程序化写入
 * 供第三方工具（Raycast / 快捷指令 / 自动化脚本）推送内容
 *
 * Headers:
 *   X-API-Key: string — API 密钥（简单鉴权）
 *
 * Body:
 *   title?: string       — 标题（可选，自动提取）
 *   content: string      — 内容（HTML 或纯文本）
 *   source_url?: string  — 来源 URL
 *   source_type?: string — 来源类型（默认 "api"）
 *   folder_id?: string   — 目标文件夹
 *   tags?: string[]      — 标签名数组
 *
 * 响应:
 *   201 { document } — 创建成功
 *   400 — 参数错误
 *   401 — 未授权
 */
export async function POST(request: NextRequest) {
  // 简单 API Key 鉴权
  const apiKey = process.env.INGEST_API_KEY;
  if (apiKey) {
    const providedKey = request.headers.get("x-api-key");
    if (providedKey !== apiKey) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "无效的 API Key" } },
        { status: 401 },
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "请求体必须是 JSON" } },
      { status: 400 },
    );
  }

  const { title, content, source_url, source_type, folder_id, tags } = body as {
    title?: string;
    content?: string;
    source_url?: string;
    source_type?: string;
    folder_id?: string;
    tags?: string[];
  };

  if (!content || content.trim().length === 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "content 不能为空" } },
      { status: 400 },
    );
  }

  // 自动提取元数据
  const metadata = extractMetadata(content, source_url, title);
  const finalTitle = metadata.title || title?.trim() || "未命名文档";

  // 验证 folder_id（如果提供了）
  if (folder_id) {
    const folder = await prisma.folder.findUnique({ where: { id: folder_id } });
    if (!folder) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "指定的文件夹不存在" } },
        { status: 400 },
      );
    }
  }

  // 处理标签：创建不存在的标签
  const tagRecords: { id: string }[] = [];
  if (tags && tags.length > 0) {
    for (const tagName of tags) {
      const tag = await prisma.tag.upsert({
        where: { name: tagName.trim() },
        update: {},
        create: { name: tagName.trim() },
      });
      tagRecords.push({ id: tag.id });
    }
  }

  // 创建文档
  const document = await prisma.document.create({
    data: {
      title: finalTitle,
      content,
      sourceType: source_type || "api",
      sourceUrl: source_url || null,
      summary: metadata.summary,
      folderId: folder_id || null,
      metadata: JSON.stringify({
        ...metadata,
        ingested_via: "rest_api",
        ingested_at: new Date().toISOString(),
      }),
      tags: tagRecords.length > 0
        ? { create: tagRecords.map((t) => ({ tagId: t.id })) }
        : undefined,
    },
    include: {
      tags: { include: { tag: true } },
    },
  });

  return NextResponse.json({ document }, { status: 201 });
}
