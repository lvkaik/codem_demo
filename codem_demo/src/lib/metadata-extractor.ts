/**
 * 自动元数据提取工具
 * 录入时自动提取标题、摘要、来源、时间
 */

export interface ExtractedMetadata {
  title: string | null;
  summary: string | null;
  source: string | null;
  time: string | null;
}

/**
 * 从文档内容中自动提取元数据
 * @param content HTML 或纯文本内容
 * @param sourceUrl 可选来源 URL
 * @param fallbackTitle 可选回退标题
 */
export function extractMetadata(
  content: string,
  sourceUrl?: string | null,
  fallbackTitle?: string,
): ExtractedMetadata {
  const plainText = stripHtml(content);

  return {
    title: extractTitle(content, plainText, fallbackTitle),
    summary: extractSummary(plainText),
    source: extractSource(sourceUrl),
    time: new Date().toISOString(),
  };
}

/** 提取标题：HTML h1/h2 > 纯文本首行 > Markdown 标题 > fallbackTitle */
function extractTitle(html: string, plainText: string, fallback?: string): string | null {
  // 策略 1：HTML <h1> 标签
  const h1Match = html.match(/<h1[^>]*>(.*?)<\/h1>/i);
  if (h1Match?.[1]) {
    const title = stripHtml(h1Match[1]).trim();
    if (title) return title.slice(0, 200);
  }

  // 策略 2：HTML <title> 标签（网页剪藏场景）
  const titleTagMatch = html.match(/<title[^>]*>(.*?)<\/title>/i);
  if (titleTagMatch?.[1]) {
    const title = stripHtml(titleTagMatch[1]).trim();
    if (title) return title.slice(0, 200);
  }

  // 策略 3：Markdown 一级标题
  const mdH1Match = plainText.match(/^#\s+(.+)/m);
  if (mdH1Match?.[1]) {
    return mdH1Match[1].trim().slice(0, 200);
  }

  // 策略 4：纯文本第一个非空行
  const firstLine = plainText.trim().split("\n").find((l) => l.trim().length > 0);
  if (firstLine && firstLine.trim().length <= 200) {
    return firstLine.trim();
  }

  // 策略 5：回退标题
  return fallback || null;
}

/** 提取摘要：正文前 200 字符，去除多余空白 */
function extractSummary(plainText: string): string | null {
  const text = plainText.trim().replace(/\s+/g, " ");
  if (!text) return null;

  // 取前 200 字符作为摘要
  const summary = text.slice(0, 200);
  return summary.length === 200 ? `${summary}...` : summary;
}

/** 提取来源：从 URL 解析域名 */
function extractSource(sourceUrl?: string | null): string | null {
  if (!sourceUrl) return null;
  try {
    return new URL(sourceUrl).hostname;
  } catch {
    return sourceUrl;
  }
}

/** 去除 HTML 标签，保留纯文本 */
function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}
