/**
 * Content Script — 网页正文提取
 * 使用 Readability 算法核心思路提取正文，去除广告/导航/侧边栏
 * 接收 popup.js 的 { action: "extract" } 消息，返回 { title, content }
 */

interface ExtractResult {
  title: string;
  content: string;
}

/** 判断元素是否为正文容器（排除 nav/header/footer/aside/script/style） */
function isContentElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  const excludeTags = ["nav", "header", "footer", "aside", "script", "style", "noscript", "iframe", "form"];
  if (excludeTags.includes(tag)) return false;

  const cls = (el.className || "").toString().toLowerCase();
  const excludePatterns = ["nav", "menu", "sidebar", "banner", "advert", "comment", "share", "footer", "header", "cookie", "popup", "modal"];
  if (excludePatterns.some((p) => cls.includes(p))) return false;

  return true;
}

/** 获取元素的文本密度（文本长度 / 标签数量），用于判断正文区域 */
function getTextDensity(el: Element): number {
  const text = el.textContent || "";
  const tags = el.querySelectorAll("*").length || 1;
  return text.trim().length / tags;
}

/** 提取正文核心逻辑 */
function extractMainContent(): ExtractResult {
  const title = document.title || "";

  // 策略 1：优先使用 <article> 标签
  const article = document.querySelector("article");
  if (article && article.textContent && article.textContent.trim().length > 200) {
    return { title, content: elementToHtml(article) };
  }

  // 策略 2：使用 [role="main"] 或 <main>
  const main = document.querySelector('[role="main"], main');
  if (main && main.textContent && main.textContent.trim().length > 200) {
    return { title, content: elementToHtml(main) };
  }

  // 策略 3：文本密度最高的顶级容器
  const candidates = Array.from(document.body.children).filter(isContentElement);
  let best: { el: Element; density: number } | null = null;

  for (const el of candidates) {
    const density = getTextDensity(el);
    if (!best || density > best.density) {
      best = { el, density };
    }
  }

  if (best && best.el.textContent && best.el.textContent.trim().length > 200) {
    return { title, content: elementToHtml(best.el) };
  }

  // 策略 4：fallback，取 body 内容但过滤掉非正文元素
  const body = document.body.cloneNode(true) as HTMLElement;
  body.querySelectorAll("nav, header, footer, aside, script, style, noscript, iframe, form, .sidebar, .nav, .menu, .banner, .advert, .comment, .share, .cookie, .popup, .modal").forEach((el) => el.remove());
  return { title, content: body.innerHTML };
}

/** 将 DOM 元素转为干净的 HTML，保留语义化标签 */
function elementToHtml(el: Element): string {
  // 克隆后清理内部不需要的元素
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script, style, noscript, iframe, .advert, .banner, .share, .comment, .popup, .modal").forEach((e) => e.remove());

  // 清理内联 style（避免外部样式污染）
  clone.querySelectorAll("*").forEach((e) => {
    e.removeAttribute("style");
    // 清理 class 中明显的非正文样式
    const cls = (e.getAttribute("class") || "").trim();
    if (cls && /advert|banner|popup|share|comment/i.test(cls)) {
      e.remove();
    }
  });

  return clone.innerHTML;
}

// 监听 popup 发来的提取请求
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === "extract") {
    const result = extractMainContent();
    sendResponse(result);
  }
  return true; // 保持消息通道开放
});
