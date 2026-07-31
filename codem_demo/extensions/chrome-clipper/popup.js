/**
 * 网页剪藏弹窗逻辑
 * 1. 从当前标签页提取页面标题和正文
 * 2. 发送到知识库 API
 */

const API_KEY_STORAGE = "kb_api_url";
const DEFAULT_API_URL = "http://localhost:3000/api/documents/import";

// DOM 元素
const titleInput = document.getElementById("title");
const urlDisplay = document.getElementById("url");
const saveBtn = document.getElementById("save-btn");
const statusEl = document.getElementById("status");
const configLink = document.getElementById("config-link");

// 初始化
async function init() {
  // 获取当前标签页
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab) {
    showStatus("无法获取当前标签页", "error");
    return;
  }

  // 显示 URL
  urlDisplay.textContent = tab.url || "";

  // 自动填充标题
  titleInput.value = tab.title || "";

  // 尝试从 content script 获取更准确的标题
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: "extract" });
    if (response?.title) {
      titleInput.value = response.title;
    }
  } catch {
    // content script 未加载（如 chrome:// 页面），使用 tab.title
  }
}

// 保存到知识库
async function saveToKnowledgeBase() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    showStatus("无法获取当前标签页", "error");
    return;
  }

  const title = titleInput.value.trim();
  if (!title) {
    showStatus("请输入标题", "error");
    return;
  }

  saveBtn.disabled = true;
  showStatus("正在提取正文...", "loading");

  // 从 content script 提取正文
  let content = "";
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: "extract" });
    content = response?.content || "";
  } catch {
    content = "<p>无法提取正文内容</p>";
  }

  showStatus("正在保存到知识库...", "loading");

  // 获取 API 地址
  const apiUrl = (await chrome.storage.local.get(API_KEY_STORAGE))[API_KEY_STORAGE] || DEFAULT_API_URL;

  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        content,
        source_url: tab.url,
        source_type: "web_clip",
      }),
    });

    if (res.ok) {
      const data = await res.json();
      showStatus("✅ 保存成功！", "success");
      saveBtn.textContent = "已保存";
    } else {
      const err = await res.json().catch(() => ({}));
      showStatus(`保存失败: ${err.error?.message || res.statusText}`, "error");
    }
  } catch (err) {
    showStatus(`连接失败，请确认知识库服务已启动: ${err.message}`, "error");
  } finally {
    saveBtn.disabled = false;
  }
}

// 显示状态
function showStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = `status ${type}`;
}

// 配置链接
configLink.addEventListener("click", (e) => {
  e.preventDefault();
  const currentUrl = urlDisplay.textContent;
  const newUrl = prompt("知识库 API 地址：", DEFAULT_API_URL);
  if (newUrl) {
    chrome.storage.local.set({ [API_KEY_STORAGE]: newUrl });
    showStatus("API 地址已更新", "success");
  }
});

saveBtn.addEventListener("click", saveToKnowledgeBase);

init();
