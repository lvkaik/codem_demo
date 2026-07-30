import { Navbar } from "@/components/Navbar";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import Link from "next/link";

export const dynamic = "force-dynamic";

/** 文档列表页 */
export default async function DocumentsPage() {
  const documents = await prisma.document.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      content: true,
      updatedAt: true,
    },
  });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">文档列表</h1>

        {documents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 py-16 text-center">
            <p className="text-gray-500 mb-4">还没有文档</p>
            <Link
              href="/documents/new"
              className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              创建第一篇文档
            </Link>
          </div>
        ) : (
          <div className="grid gap-3">
            {documents.map((doc) => (
              <Link
                key={doc.id}
                href={`/documents/${doc.id}`}
                className="block rounded-lg border border-gray-200 bg-white px-5 py-4 hover:border-blue-300 hover:shadow-sm transition-all"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-medium text-gray-900">{doc.title}</h2>
                  <span className="text-xs text-gray-400">
                    {formatDate(doc.updatedAt)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500 line-clamp-2">
                  {doc.content
                    .replace(/<[^>]*>/g, "")
                    .slice(0, 120) || "空文档"}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
