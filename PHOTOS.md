# 发照片指南

一张照片日记 = **一组图片** + **一个 Markdown 登记文件**。图片负责显示，Markdown 负责登记标题、顺序和说明。两部分都放进仓库后，仍需构建并部署到 Cloudflare Worker；GitHub 推送本身不代表上线。

## 两个目录

| 内容 | 位置 |
|---|---|
| 图片文件 | `src/assets/photos/<相册名>/` |
| 相册登记 | `src/content/photos/<相册名>.md` |

相册名用英文或数字短名（如 `2026-guilin`、`2026-xx`）。一个相册对应一个 md 文件。

## 完整步骤（电脑）

1. **建目录**：`src/assets/photos/<相册名>/`，把筛选过的图片放进去。
2. **命名**：按展示顺序命名为 `01.jpg`、`02.jpg`…（支持 jpg/webp/png）。`01.jpg` 会用作封面。
3. **写登记文件**：复制下方模板到 `src/content/photos/<相册名>.md`，填标题、日期和每张图的 alt。
4. **检查**：对照下方"检查清单"过一遍。
5. **发布**：先执行 `pnpm build`，提交推送后，按获授权的发布任务部署并验证。具体步骤见 `docs/handoffs/mileops-inwardmile.md`，可交给有 Cloudflare 访问权的助手执行。

每张图需要全站唯一的永久 `id`，只能使用小写英文、数字和短横线。移位或改文件名时保留原编号，替换成另一张图时使用新编号，以免串联旧留言和喜欢。

## 相册登记模板

```markdown
---
title: 2026 某某地
description: 一句话记录这次行走。
pubDatetime: 2026-08-20T00:00:00+08:00
displayYear: "2026"
draft: false
cover: ../../assets/photos/2026-xx/01.jpg
photos:
  - id: p-2026-xx-01
    src: ../../assets/photos/2026-xx/01.jpg
    alt: 描述第一张照片的内容
    caption: ""
  - id: p-2026-xx-02
    src: ../../assets/photos/2026-xx/02.jpg
    alt: 描述第二张照片的内容
    caption: ""
---
```

## 字段说明

| 字段 | 必填 | 说明 |
|---|---|---|
| `title` | 是 | 相册标题，会显示在照片列表和首页 |
| `description` | 是 | 一句话摘要 |
| `pubDatetime` | 是 | 发布时间，格式 `2026-08-20T00:00:00+08:00` |
| `displayYear` | 否 | 显示在列表里的年份标签（字符串，记得加引号） |
| `draft` | 否 | `true` 存草稿不显示；`false` 或留空即公开 |
| `cover` | 是 | 封面图，指向相册内一张图片 |
| `photos[].src` | 是 | 图片路径，`photos` 数组顺序 = 页面展示顺序 |
| `photos[].alt` | 是 | 每张图必须写替代文本（至少一个字），为空会构建失败 |
| `photos[].caption` | 否 | 可选说明文字 |

## 手机 / 异地发

仓库托管在 GitHub 并获得访问权限后：

1. 手机装 GitHub App 或开网页进仓库。
2. 打开 `src/assets/photos/`，用"上传文件"把照片传进相册目录（或新建目录）。
3. 打开对应 `src/content/photos/` 下的 md（没有就复制上面模板新建）。
4. 改标题和 alt 后提交到任务分支，通过 PR 合并；再让有执行环境和发布权限的助手构建、部署并验证。

## 检查清单

- [ ] 图片已放进 `src/assets/photos/`，且 `cover`、`src` 里的路径与真实文件名一致
- [ ] 每张照片都有非空的 `alt`
- [ ] 想公开的相册 `draft` 为 `false`（或已删除该字段）
- [ ] `displayYear` 带引号（如 `"2026"`）
- [ ] 图片里没有车牌、门牌号、清晰面孔等不便公开的信息

## 常见问题

- **构建失败提示路径找不到**：多半是 `cover`/`src` 路径写错。路径是相对 md 文件所在目录的（`../../assets/photos/...`），照模板抄即可。
- **相册在列表里不出现**：检查 `draft` 是否为 `false`。
- **首页不更新**：确认新内容已合并，并实际构建、部署到 Worker `inward-mile`；仅推送 GitHub 不会使线上内容更新。
- **图片太大拖慢仓库**：相册低频时无需处理；仓库体积明显增大后再做一次统一压缩即可（可用 sharp 或任意压缩工具）。
