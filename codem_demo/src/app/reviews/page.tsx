import { Navbar } from "@/components/Navbar";
import { ReviewPage } from "./ReviewPage";

export const dynamic = "force-dynamic";

/** 每日回顾页 */
export default async function ReviewPageRoute() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <h1 className="mb-6 text-xl font-semibold text-gray-900">📅 每日回顾</h1>
        <ReviewPage />
      </main>
    </>
  );
}
