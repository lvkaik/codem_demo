import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  semanticSearch,
  keywordSearch,
  hybridSearch,
  type SearchFilters,
} from "@/lib/vector-search";

/** GET /api/search — 搜索 API
 * ?q=关键词&mode=fulltext|semantic|hybrid&folder_id=xxx&tag=xxx&limit=10
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  const mode = searchParams.get("mode") || "hybrid";
  const limit = parseInt(searchParams.get("limit") || "10", 10);

  if (!q.trim()) {
    return NextResponse.json({ results: [], elapsed: 0 });
  }

  const filters: SearchFilters = {
    folderId: searchParams.get("folder_id"),
    tag: searchParams.get("tag"),
    limit,
  };

  let results;
  switch (mode) {
    case "fulltext":
      results = await keywordSearch(q, filters, limit);
      break;
    case "semantic":
      results = await semanticSearch(q, filters, limit);
      break;
    case "hybrid":
    default:
      results = await hybridSearch(q, filters, limit);
      break;
  }

  const elapsed = Date.now() - startTime;
  return NextResponse.json({ results, elapsed });
}

/** POST /api/search — 重建索引 */
export async function POST() {
  const docs = await prisma.document.findMany({
    select: { id: true, content: true },
  });

  // 清空旧索引
  await prisma.embedding.deleteMany({});

  // 分块存入 Embedding 表
  for (const doc of docs) {
    const { chunkDocument } = await import("@/lib/vector-search");
    const chunks = chunkDocument(doc.content);
    for (let i = 0; i < chunks.length; i++) {
      await prisma.embedding.create({
        data: {
          documentId: doc.id,
          chunk: chunks[i],
          chunkIndex: i,
          embedding: "[]", // TF-IDF 实时计算，不预存储
        },
      });
    }
  }

  return NextResponse.json({ success: true, indexed: docs.length });
}
