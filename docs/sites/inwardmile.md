# 站点档案：Inward Mile

维护方：MileOps。核验：GeekPro `D:\dev\mysite`，HEAD `248da09`（2026-10-30）。本次接手不部署生产。

## 基本信息

| 项 | 值 |
| --- | --- |
| 名称 | Inward Mile |
| 作者 | Mile |
| 域名 / 验证地址 | https://inwardmile.cn/ |
| 仓库 | https://github.com/snowball-3/inwardmile （私有，`main`） |
| 本机目录 | `D:\dev\mysite`（GeekPro） |
| 时区 | Asia/Shanghai（站点配置） |
| 语言 | zh-CN |

## 技术栈

| 项 | 值 |
| --- | --- |
| 框架 | Astro（AstroPaper 改造）+ MDX + Tailwind CSS v4 |
| 包管理器 | pnpm（`pnpm-lock.yaml`） |
| 运行时 | Node `>=22.12.0`（GeekPro：`v24.14.1`） |
| 包 | `inward-mile-v2@2.1.0` |

## 内容 schema

权威：`src/content.config.ts`。文章日期字段为 `pubDatetime`；无 `categories`。短链接：`shareCode` → `/s/<code>`（`public/_redirects`）。

## 构建与部署

- 安装：`pnpm install --frozen-lockfile`
- 构建：`pnpm build`（`astro check && astro build` → `dist/`）
- 发布目标：Cloudflare Worker `inward-mile`（非 Pages）；配置见 `wrangler.jsonc`
- 回滚：Cloudflare 上一成功 Worker 版本；发布前确认已知可用版本
- 线上验证：真实域名 200 + 短链接 302 Location；不以构建成功代替上线

## 协作

- 先读 `AGENTS.md`、`docs/handoffs/mileops-inwardmile.md`
- 分支：`mileops/<task>`，经 PR；授权范围内低风险可合并
- 初次接入 ≠ 长期自动发布；不配置 push 自动部署

## 2026-10-30 接手核验（GeekPro，不经 VPS）

| 项 | 结果 |
| --- | --- |
| install | 成功（`--frozen-lockfile`，EXIT=0） |
| astro check | 0 errors / 0 warnings |
| build | 成功，35 pages，EXIT=0 |
| Google 字体 | **失败**：`fonts.google.com/metadata/fonts` 连接超时；`Google Sans Code` / `Noto Sans SC` 无数据，复制 0 个字体文件。构建仍完成（降级产物）。 |
| 生产部署 | **未执行** |

## 字体与构建门禁（推荐档，2026-10-30）

- 字重：Google Sans Code / Noto Sans SC 仅 **400 + 700**，normal，格式 **woff2**；Tailwind `font-medium`→400、`font-semibold`→700（见 `src/styles/theme.css`）。
- 构建后：`scripts/externalize-font-css.mjs` 将 Astro Font 内联 @font-face 抽到 `/_astro/fonts-<hash>.css`；`public/_headers` 为 `/_astro/*` 设一年 immutable 缓存（Workers assets 读取 dist 内 `_headers`）。
- 门禁：`scripts/check-fonts.mjs` 要求 `dist/_astro/fonts` 字体文件数 ≥ 10；0 字体（含 Google 超时）则 build 失败，禁止继续。
- **注意**：GeekPro 等环境可能拉不到 `fonts.google.com`，本机构建会因门禁失败；需在可访问 Google Fonts 的环境完整验收后再上线。
