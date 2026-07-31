import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseFile } from "@/lib/file-parser";

/** POST /api/documents/upload — 文件导入
 * 接收 multipart/form-data 上传的文件（PDF / Markdown / 纯文本）
 * 自动解析文件内容并创建文档
 *
 * Form fields:
 *   file: File — 上传的文件
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "未检测到上传文件" } },
        { status: 400 },
      );
    }

    // 文件大小限制（20MB）
    const MAX_SIZE = 20 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: { code: "FILE_TOO_LARGE", message: "文件大小不能超过 20MB" } },
        { status: 413 },
      );
    }

    // 读取文件内容
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 解析文件
    const parsed = await parseFile(file.name, buffer);

    // 创建文档
    const document = await prisma.document.create({
      data: {
        title: parsed.title,
        content: parsed.content,
        sourceType: parsed.sourceType,
        sourceUrl: null,
        metadata: JSON.stringify({
          original_filename: file.name,
          file_size: file.size,
          file_type: file.name.split(".").pop()?.toLowerCase() || "",
          imported_at: new Date().toISOString(),
        }),
      },
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "文件解析失败";
    return NextResponse.json(
      { error: { code: "PARSE_ERROR", message } },
      { status: 500 },
    );
  }
}
