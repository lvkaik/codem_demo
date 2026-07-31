import { Navbar } from "@/components/Navbar";
import { ChatPage } from "./ChatPage";

export const dynamic = "force-dynamic";

/** RAG 问答页 */
export default async function ChatPageRoute() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">💬 知识问答</h1>
        <ChatPage />
      </main>
    </>
  );
}
