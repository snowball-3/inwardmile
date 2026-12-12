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

## 朱雀仿宋按页字库

修改文字、站点导航或新增页面后，先运行一次 `pnpm build` 生成最新的 `dist/`。新增路径在首次生成时可能报告缺少按页字体。确认 Astro 已完成页面输出，再用安装了 fonttools 和 brotli 的 Python 执行以下步骤。

1. 若站点总字库缺字，先运行 `python scripts/subset-site-font.py <朱雀仿宋原始TTF路径>`。不要提交原始 TTF。
2. 运行 `python scripts/page-fonts.py`，根据构建后的正文生成各页用字和路由表。
3. 再次运行 `pnpm build`。提交 `src/assets/zhuque/` 中更新的按页资源，连同有变化的总字库与字符清单。页面字库由 Vite 按内容生成带哈希的 URL。
