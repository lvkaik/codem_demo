import { Navbar } from "@/components/Navbar";
import { DocumentEditor } from "@/components/DocumentEditor";
import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";

interface PageProps {
  params: { id: string };
}

/** 文档编辑页 */
export default async function EditDocumentPage({ params }: PageProps) {
  const document = await prisma.document.findUnique({
    where: { id: params.id },
    select: { id: true, title: true, content: true },
  });

  if (!document) notFound();

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">编辑文档</h1>
        <DocumentEditor
          mode="edit"
          documentId={document.id}
          initialTitle={document.title}
          initialContent={document.content}
        />
      </main>
    </>
  );
}
