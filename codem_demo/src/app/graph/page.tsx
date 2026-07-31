import { Navbar } from "@/components/Navbar";
import { prisma } from "@/lib/db";
import { KnowledgeGraphView } from "./KnowledgeGraphView";
import { RELATION_TYPES } from "@/lib/knowledge-graph";

export const dynamic = "force-dynamic";

/** 知识图谱页 */
export default async function GraphPage() {
  const relations = await prisma.documentRelation.findMany();
  const docIds = new Set<string>();
  relations.forEach((r) => {
    docIds.add(r.fromDocId);
    docIds.add(r.toDocId);
  });
  const docs = await prisma.document.findMany({
    where: { id: { in: [...docIds] } },
    select: { id: true, title: true, folderId: true },
  });
  const degreeMap = new Map<string, number>();
  relations.forEach((r) => {
    degreeMap.set(r.fromDocId, (degreeMap.get(r.fromDocId) ?? 0) + 1);
    degreeMap.set(r.toDocId, (degreeMap.get(r.toDocId) ?? 0) + 1);
  });

  const nodes = docs.map((d) => ({
    ...d,
    degree: degreeMap.get(d.id) ?? 0,
  }));
  const edges = relations.map((r) => ({
    id: r.id,
    source: r.fromDocId,
    target: r.toDocId,
    type: r.relationType,
    strength: r.strength,
    isAuto: r.isAuto,
  }));

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">🕸️ 知识图谱</h1>
        <KnowledgeGraphView nodes={nodes} edges={edges} relationTypes={RELATION_TYPES} />
      </main>
    </>
  );
}
