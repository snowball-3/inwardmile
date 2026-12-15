# 内容发布

V2 采用 AstroPaper 同类的“内容即文件”方式：文章和照片说明都是 Markdown，提交前本地构建，部署时只发布生成后的静态站。

## 发布文章

1. 复制 `src/content/posts/draft-template.md`，改名为英文或数字短名，例如 `a-slow-walk.md`。
2. 填写标题、摘要、发布时间和标签；未完成时设置 `draft: true`。
3. 正文直接写在 frontmatter 下方。
4. 修改已经发布的文章时，将 `modDatetime` 填为这次实际更新时间；首次发布保持 `null`。
5. 准备公开时改为 `draft: false`，执行 `pnpm build`。

最小字段：

```yaml
---
title: 文章标题
description: 一句话摘要
pubDatetime: 2026-08-20T20:00:00+08:00
modDatetime: null
draft: true
tags: [随笔]
---
```

公开文章的标签会自动出现在 `/tags/`，无需手工维护索引。

## 发布照片日记

1. 将经过作者自行筛选的图片放入 `src/assets/photos/<相册名>/`。
2. 在 `src/content/photos/` 新建 Markdown，登记封面、图片顺序、替代文本和可选说明。
3. 执行 `pnpm build`；Astro 会生成响应式 WebP，不改动原图。

照片字段可参考 `src/content/photos/2013-guilin.md`。

## 隐私边界

V2 不再要求逐项勾选或确认“是否涉及隐私”。作者决定什么能公开，系统不替作者做价值判断。发布前仍应自行检查定位、车牌、住址、面孔和行程等信息；这是一条写作习惯，不是网站状态机。

## 字体与统计

- 中文正文使用自托管「朱雀仿宋」的**单文件共享子集**：`public/fonts/zhuque-fangsong-1212.woff2`（约 490 KB，全站共用，缓存一年）。它只在页面 `load` 之后由 `Layout.astro` 的内联脚本启用（`html.zhuque-ready`）：首屏先用系统字体，字体到达后切换成朱雀，不阻塞首屏和 `load`；配合 ClientRouter，每个浏览器只下载一次。
- 新增文章不需要任何字体步骤；若出现子集外的汉字，该字会自动回退到系统字体（不会报错）。要补齐字符：用 fonttools 对原始 TTF 或现有 woff2 重新生成子集，替换文件后**同时修改文件名**（或 `_headers` 里的路径）以避开一年 immutable 缓存。
- 访问统计使用 Cloudflare Web Analytics 自动注入，站点代码不再包含 Google Analytics；新增页面无需添加统计脚本。
