import Link from "next/link";

export function Navbar() {
  return (
    <nav className="border-b border-gray-200 bg-white px-6 py-3">
      <div className="mx-auto flex max-w-5xl items-center gap-2">
        <Link href="/documents" className="text-lg font-semibold text-gray-900">
          📚 个人智能知识库
        </Link>
        <Link
          href="/documents/new"
          className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
        >
          + 新建文档
        </Link>
        <Link
          href="/documents/import"
          className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          📁 导入文件
        </Link>
        <Link
          href="/folders"
          className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          📂 文件夹
        </Link>
      <Link
          href="/search"
          className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          🔍 搜索
        </Link>
      </div>
    </nav>
  );
}
