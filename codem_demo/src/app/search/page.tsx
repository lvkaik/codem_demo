import { Navbar } from "@/components/Navbar";
import { prisma } from "@/lib/db";
import { SearchPage } from "./SearchPage";

export const dynamic = "force-dynamic";

/** 搜索页 */
export default async function SearchPageRoute() {
  const folders = await prisma.folder.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });
  const tags = await prisma.tag.findMany({
    select: { id: true, name: true },
  });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">搜索</h1>
        <SearchPage folders={folders} tags={tags} />
      </main>
    </>
  );
}
