# Inward Mile — MileOps 接手资料

核验日期：2026-10-30（Asia/Taipei）。本文来自本地项目配置及构建检查；本次不部署、不核验线上版本。

## 站点档案

- 名称：Inward Mile；作者：Mile。
- 域名：https://inwardmile.cn/
- 本地目录：`D:\dev\mysite`。
- 技术栈：Astro、MDX、Tailwind CSS；基于 AstroPaper 改造。
- `package.json` 声明 Astro `^7.0.3`、Tailwind `^4.3.2`、Wrangler `^4.125.0`；实际解析版本以锁文件和安装结果为准。
- Node 要求：`>=22.12.0`；README 使用 pnpm，仓库有 `pnpm-lock.yaml`。
- 部署目标：Cloudflare Worker `inward-mile`，静态资源目录 `dist/`。不能直接套用 Cloudflare Pages 流程。
- `wrangler.jsonc`：`compatibility_date = 2026-08-22`，`preview_urls = false`，未命中资源使用 `404-page`。
- 站点配置时区：`Asia/Shanghai`。保留现有配置，不因操作者时区自动更改。

## 共享仓库

- 私有仓库：https://github.com/snowball-3/inwardmile
- 主分支：`main`；本地远程名：`origin`。
- Codex 与 MileOps 共同遵循仓库根目录 `AGENTS.md`；使用独立任务分支和 PR，避免同时操作同一工作目录。
- 本次接入不设置 GitHub 推送自动部署。源码同步和生产发布分开执行。
- 从已有权限的环境克隆：`git clone https://github.com/snowball-3/inwardmile.git`。
- 同步状态以 `git status -sb` 及本地 HEAD 与远程 `main` 的比较为准，不以本文历史提交号为最新版本。

## 接入前的版本快照（2026-10-30，以下不是接入后的实时状态）

- 当前分支 `main`，本地 HEAD：`65f5580`，提交时间 2026-08-20 22:56:45 +0800。
- 当前 `git remote -v` 为空，未配置远程仓库；分支没有显示远程跟踪关系。
- 工作区有大量已修改与未跟踪文件，包括后续文章、照片内容、分享组件、重定向和 Wrangler 配置。
- 本次 GitHub 连接返回可访问仓库列表为空。此结果不能证明其他账号或未授权仓库中没有副本。
- 因此不能把现有 Git 提交当作当前完整站点，也不能认为仅复制 Git 历史就完成交接。
- 上述是初次核验时的缺口；本次后续工作创建共享仓库并整理当前工作区，不更改线上站点。

## 关键文件和内容入口

| 内容 | 项目相对路径 |
| --- | --- |
| 站点名称、作者、时区等 | `astro-paper.config.ts` |
| 框架配置 | `astro.config.ts` |
| 内容字段权威定义 | `src/content.config.ts` |
| 构建与部署脚本 | `package.json` |
| 依赖锁定 | `pnpm-lock.yaml`、`pnpm-workspace.yaml` |
| Worker 配置 | `wrangler.jsonc` |
| 内容发布说明 | `AUTHORING.md` |
| 文章 | `src/content/posts/` |
| 照片日记 | `src/content/photos/` |
| 照片资源 | `src/assets/photos/` |
| 关于正文 | `src/content/pages/about.md` |
| List 50 | `src/data/list50.ts` |
| 近况数据 | `src/data/now.ts` |
| 文章分享组件 | `src/components/ArticleShare.astro` |
| 短链接规则 | `public/_redirects` |
| 页面布局 | `src/layouts/` |
| 页面入口 | `src/pages/` |
| 样式 | `src/styles/` |

README 与 PHOTOS 中旧的“不涉及部署 / Cloudflare Pages 自动发布”说明已在接入时纠正。接手时以实际配置及当前用户授权确定操作范围。

## 文章规范

最小文章示例：

```yaml
---
title: 文章标题
description: 一句话摘要
pubDatetime: 2026-10-30T12:00:00+08:00
modDatetime: null
draft: true
tags: [随笔]
---
```

- 字段名区分大小写。当前 schema 使用 `pubDatetime`，不是通用的 `Date`；没有定义 `categories` 字段，不要凭通用模板添加。
- 其他字段包括 `author`、`featured`、`ogImage`、`canonicalURL`、`timezone`、`shareCode`；以 schema 为准。
- `shareCode` 若存在，只能包含小写字母、数字和连字符。需同时核对内容字段、分享组件和 `public/_redirects`。
- 当前短链接形式为 `/s/<code>`，302 跳转到 `/writing/<文章路径>/`，现有规则带抖音 UTM 参数。不要未经检查改成另一种归因方式。
- 用户说“原样发布”或“正文不动”时，保留正文、署名、措辞、断行和节奏；仅处理获授权的元数据、路径和短链接。
- 本文描述既有偏好，不构成任何新文章自动上线授权。

## 构建与部署

现有 README 的本地命令：

```powershell
pnpm install --frozen-lockfile
pnpm dev
pnpm build
pnpm preview
```

本分支新增 Workers + D1，首次发布前须按 [D1 操作说明](../inward-d1.md) 完成真实绑定、迁移和密钥配置。全零编号只供本地使用。构建会运行 Astro 检查、构建和产物验证。

获得发布授权并确认目标后，可按现有工具执行：

```powershell
pnpm build
pnpm exec wrangler deploy --dry-run
pnpm exec wrangler deploy
```

部署需要环境中的 Cloudflare 登录或受限凭据。本文不包含凭据，也没有验证新执行环境的登录状态、权限或回滚能力。接手后先识别现有部署版本和可用回滚路径。

发布完成需检查真实域名：首页与目标文章返回 200，关键资源可访问；相关短链接返回 302 且 Location 正确。不要只凭构建成功判断线上发布成功。

### 接入时的验证结果

- `astro check`：46 个文件，0 errors、0 warnings、0 hints。
- 本地构建成功生成 35 个页面，但 Google 字体元数据请求失败，构建使用了缺少远程字体的降级结果。此产物未部署。
- 新环境需保证构建时能访问配置中的 Google 字体服务；当前结果不能证明与线上字体效果一致。此项作为接手后的首个环境核验，不借同步任务擅自改字体或页面设计。
- 本次没有在全新环境重装依赖；新工作副本仍需按锁文件安装并验证。

## 同步材料范围

- 供 MileOps 理解站点：先提供本文件、`AUTHORING.md`、上述配置及必要的文章示例。
- 供 MileOps实际维护：需要当前完整源码、公开资源和依赖锁文件，不能只提供本地 HEAD 的旧版本。
- 传输前明确排除凭据、`.git/`、`.wrangler/`、`node_modules/`、`.pnpm-store/`、构建产物及未用于发布的本地照片原件。
- 接入时已在 `.gitignore` 补充缓存、常见凭据文件及本地截图排除规则，并保留照片原件排除规则。新增文件仍需检查，不要直接打包整个目录。
- 长期同步使用上述私有仓库。私有仓库需要为 MileOps 提供实际读取能力，仓库链接本身不授予权限。

## 接手首项任务

先确认能克隆共享仓库并执行构建；按 `AGENTS.md` 领取具体任务，不因具备 GitHub 权限就自行扩大到整站重构或生产部署。
