import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { summarizeDocument, summarizeTopic, incrementalSummarize } from "@/lib/summarizer";

/** GET /api/summaries — 获取文档摘要 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("document_id");

  if (documentId) {
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      select: { id: true, title: true, summary: true },
    });
    if (!doc) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "文档不存在" } }, { status: 404 });
    }
    return NextResponse.json({ summary: doc.summary, title: doc.title });
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "需要 document_id" } }, { status: 400 });
}

/** POST /api/summaries — 生成摘要 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action } = body as { action?: string };

  // 单文档摘要
  if (action === "document") {
    const { document_id, max_sentences, max_length } = body as {
      document_id?: string; max_sentences?: number; max_length?: number;
    };
    if (!document_id) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "document_id 不能为空" } }, { status: 400 });
    }
    const result = await summarizeDocument(document_id, max_sentences ?? 3, max_length ?? 500);
    return NextResponse.json(result);
  }

  // 主题摘要（跨文档）
  if (action === "topic") {
    const { document_ids, max_sentences, max_length } = body as {
      document_ids?: string[]; max_sentences?: number; max_length?: number;
    };
    if (!document_ids || document_ids.length === 0) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "document_ids 不能为空" } }, { status: 400 });
    }
    const result = await summarizeTopic(document_ids, max_sentences ?? 5, max_length ?? 800);
    return NextResponse.json(result);
  }

  // 增量摘要
  if (action === "incremental") {
    const { document_id, old_content, new_content, max_sentences, max_length } = body as {
      document_id?: string; old_content?: string; new_content?: string;
      max_sentences?: number; max_length?: number;
    };
    if (!document_id) {
      return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "document_id 不能为空" } }, { status: 400 });
    }
    const result = await incrementalSummarize(
      document_id,
      old_content ?? "",
      new_content ?? "",
      max_sentences ?? 3,
      max_length ?? 500,
    );
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "未知 action" } }, { status: 400 });
}
