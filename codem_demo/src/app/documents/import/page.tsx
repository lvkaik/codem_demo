import { Navbar } from "@/components/Navbar";
import { FileUploader } from "@/components/FileUploader";

/** 文件导入页 */
export default function ImportPage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">导入文件</h1>
        <FileUploader />
      </main>
    </>
  );
}
