# Chrome 网页剪藏插件

知识库的浏览器插件，一键保存网页正文到知识库。

## 安装

1. 打开 Chrome，访问 `chrome://extensions/`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择本目录（`extensions/chrome-clipper/`）

## 使用

1. 在任意网页点击工具栏的剪藏图标
2. 弹窗会自动提取页面标题和 URL
3. 可手动编辑标题
4. 点击「保存到知识库」
5. 正文会自动提取（去除广告/导航/侧边栏）并保存

## 配置

默认 API 地址为 `http://localhost:3000/api/documents/import`。

点击弹窗底部「设置 API 地址」可修改为其他地址。

## 正文提取策略

按优先级依次尝试：

1. `<article>` 标签
2. `[role="main"]` 或 `<main>` 标签
3. 文本密度最高的顶级容器
4. body 内容过滤（fallback）

提取过程中自动去除：nav/header/footer/aside/script/style/广告/评论/分享栏等非正文元素。
