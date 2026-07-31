import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getTodayReviews, submitReview, getReviewStats, initReviewItem } from "@/lib/sm2";

/** GET /api/reviews — 获取今日待复习 / 统计 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "today";

  if (action === "stats") {
    const stats = await getReviewStats();
    return NextResponse.json(stats);
  }

  // 默认：获取今日待复习
  const limit = parseInt(searchParams.get("limit") || "5", 10);
  const reviews = await getTodayReviews(limit);
  return NextResponse.json({ reviews });
}

/** POST /api/reviews — 提交评分 / 初始化 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { action } = body as { action?: string };

  if (action === "submit") {
    const { review_item_id, quality } = body as { review_item_id?: string; quality?: number };
    if (!review_item_id || quality === undefined) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "review_item_id 和 quality 不能为空" } },
        { status: 400 },
      );
    }
    const result = await submitReview(review_item_id, quality);
    return NextResponse.json(result);
  }

  if (action === "init_all") {
    // 为所有没有复习计划的文档初始化
    const docs = await prisma.document.findMany({
      select: { id: true },
      where: { reviews: { none: {} } },
    });
    for (const doc of docs) {
      await initReviewItem(doc.id);
    }
    return NextResponse.json({ initialized: docs.length });
  }

  if (action === "init") {
    const { document_id } = body as { document_id?: string };
    if (!document_id) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "document_id 不能为空" } },
        { status: 400 },
      );
    }
    await initReviewItem(document_id);
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: { code: "BAD_REQUEST", message: "未知 action" } }, { status: 400 });
}
