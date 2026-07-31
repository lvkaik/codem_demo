import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

/** POST /api/documents/import — 网页剪藏导入
 * 接收 Chrome 插件发送的网页正文，创建文档
 *
 * Body:
 *   title: string       — 文档标题
 *   content: string     — 正文 HTML
 *   source_url: string  — 原始网页 URL
 *   source_type: string — 固定 "web_clip"
 */
export async function POST(request: NextRequest) {
  const body = await request.json();

  const { title, content, source_url, source_type } = body as {
    title?: string;
    content?: string;
    source_url?: string;
    source_type?: string;
  };

  if (!title || title.trim().length === 0) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "title 不能为空" } },
      { status: 400 },
    );
  }

  if (!source_url) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "source_url 不能为空" } },
      { status: 400 },
    );
  }

  // 提取域名作为元数据
  let domain = "";
  try {
    domain = new URL(source_url).hostname;
  } catch {
    domain = source_url;
  }

  const document = await prisma.document.create({
    data: {
      title: title.trim(),
      content: content ?? "",
      sourceType: source_type || "web_clip",
      sourceUrl: source_url,
      metadata: JSON.stringify({
        clipped_from: domain,
        clipped_at: new Date().toISOString(),
      }),
    },
  });

  return NextResponse.json({ document }, { status: 201 });
}