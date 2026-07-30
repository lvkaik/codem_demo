import { Navbar } from "@/components/Navbar";
import { DocumentEditor } from "@/components/DocumentEditor";

/** 新建文档页 */
export default function NewDocumentPage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">新建文档</h1>
        <DocumentEditor mode="create" />
      </main>
    </>
  );
}
