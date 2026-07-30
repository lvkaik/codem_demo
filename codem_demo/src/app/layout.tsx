import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "个人智能知识库",
  description: "AI 驱动的个人智能知识库",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="antialiased bg-gray-50 min-h-screen">{children}</body>
    </html>
  );
}
