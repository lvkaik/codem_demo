/**
 * 文件解析工具
 * 支持 PDF / Markdown / 纯文本格式的文件解析
 */

import { marked } from "marked";

export interface ParsedFile {
  title: string;
  content: string; // HTML 格式
  sourceType: string;
}

/**
 * 解析上传的文件
 * @param filename 文件名
 * @param buffer 文件 Buffer
 * @returns 解析结果（标题 + HTML 内容）
 */
export async function parseFile(filename: string, buffer: Buffer): Promise<ParsedFile> {
  const ext = filename.toLowerCase().split(".").pop() || "";

  switch (ext) {
    case "pdf":
      return parsePdf(filename, buffer);
    case "md":
    case "markdown":
      return parseMarkdown(filename, buffer);
    case "txt":
    case "text":
      return parseText(filename, buffer);
    default:
      // 未知格式当纯文本处理
      return parseText(filename, buffer);
  }
}

/** 解析 PDF — 自动提取文本，保留章节结构 */
async function parsePdf(filename: string, buffer: Buffer): Promise<ParsedFile> {
  // 动态导入 pdf-parse（避免 SSR 时不必要的加载）
  const pdfParse = (await import("pdf-parse" as string)).default;
  const data = await pdfParse(buffer);

  const text = data.text || "";
  const title = filename.replace(/\.pdf$/i, "");

  // 将纯文本转为保留章节结构的 HTML
  const content = textToStructuredHtml(text);

  return { title, content, sourceType: "file_import" };
}

/** 解析 Markdown — 转 HTML */
async function parseMarkdown(filename: string, buffer: Buffer): Promise<ParsedFile> {
  const text = buffer.toString("utf-8");
  const title = extractMarkdownTitle(text) || filename.replace(/\.(md|markdown)$/i, "");
  const content = await marked.parse(text);

  return { title, content: content as string, sourceType: "file_import" };
}

/** 解析纯文本 — 转为 HTML 段落 */
async function parseText(filename: string, buffer: Buffer): Promise<ParsedFile> {
  const text = buffer.toString("utf-8");
  const title = filename.replace(/\.(txt|text)$/i, "") || "未命名文档";
  const content = textToStructuredHtml(text);

  return { title, content, sourceType: "file_import" };
}

/**
 * 将纯文本转为保留章节结构的 HTML
 * 识别章节标题（全大写行、数字编号行）并转为 <h2>/<h3>
 */
function textToStructuredHtml(text: string): string {
  const lines = text.split("\n");
  const htmlParts: string[] = [];
  let currentParagraph: string[] = [];

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      const text = currentParagraph.join(" ").trim();
      if (text) {
        htmlParts.push(`<p>${escapeHtml(text)}</p>`);
      }
      currentParagraph = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    // 空行 → 段落分隔
    if (trimmed === "") {
      flushParagraph();
      continue;
    }

    // 章节标题识别：数字编号（如 "1. 标题" / "1.1 标题" / "第一章 标题"）
    const numberedMatch = trimmed.match(/^(\d+(\.\d+)*)\s+(.+)/);
    if (numberedMatch) {
      flushParagraph();
      const level = numberedMatch[1].split(".").length;
      const tag = level <= 1 ? "h2" : "h3";
      htmlParts.push(`<${tag}>${escapeHtml(trimmed)}</${tag}>`);
      continue;
    }

    // 全大写短行（≤50 字符）视为标题
    if (trimmed.length <= 50 && trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
      flushParagraph();
      htmlParts.push(`<h3>${escapeHtml(trimmed)}</h3>`);
      continue;
    }

    // Markdown 风格标题（# / ##）
    const mdHeaderMatch = trimmed.match(/^(#{1,3})\s+(.+)/);
    if (mdHeaderMatch) {
      flushParagraph();
      const level = mdHeaderMatch[1].length;
      const tag = `h${level + 1}`; // # → h2, ## → h3, ### → h4
      htmlParts.push(`<${tag}>${escapeHtml(mdHeaderMatch[2])}</${tag}>`);
      continue;
    }

    // 普通文本行
    currentParagraph.push(trimmed);
  }

  flushParagraph();

  return htmlParts.join("\n");
}

/** 从 Markdown 内容提取第一个标题作为文档标题 */
function extractMarkdownTitle(text: string): string | null {
  const match = text.match(/^#\s+(.+)/m);
  return match?.[1]?.trim() || null;
}

/** HTML 转义 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
