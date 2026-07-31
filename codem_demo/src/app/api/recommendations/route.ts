import { NextRequest, NextResponse } from "next/server";
import { getRecommendations, analyzeBlindSpots } from "@/lib/recommendation";

/** GET /api/recommendations — 相关推荐 / 盲区发现 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "recommend";

  // 盲区发现
  if (action === "blind_spots") {
    const report = await analyzeBlindSpots();
    return NextResponse.json(report);
  }

  // 相关推荐
  const documentId = searchParams.get("document_id");
  if (!documentId) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "document_id 不能为空" } },
      { status: 400 },
    );
  }
  const limit = parseInt(searchParams.get("limit") || "5", 10);
  const recs = await getRecommendations(documentId, limit);
  return NextResponse.json({ recommendations: recs });
}
