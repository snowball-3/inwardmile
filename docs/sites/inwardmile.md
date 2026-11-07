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

## 字体与构建（2026-11-07 改为完全自托管）

- 字体文件：`public/fonts/*.woff2`（99 个，约 4.5 MB，来自 Astro Font 构建产物：Noto Sans SC 变量子集 + Google Sans Code）。
- 字体 CSS：`src/styles/fonts.css`（由构建产物生成，URL 已改写为 `/fonts/…`），在 `Layout.astro` 中直接 `import`。
- 构建与运行都不再请求 Google Fonts；`astro.config.ts` 不再配置 `fonts`。
- `pnpm build` = `astro check && astro build && node scripts/verify-build.mjs`。
- `scripts/verify-build.mjs` 门禁：HTML 不得含内联 `@font-face`、首页 HTML ≤ 60 KB、`dist/fonts` ≥ 90 个文件、RSS 含 language/lastBuildDate、sitemap 不含 `/douyin/`、robots 放行 Baiduspider、`_headers` 含字体长缓存。
- 原来的 `check-fonts.mjs` / `externalize-font-css.mjs`（依赖构建期访问 Google Fonts 的后处理）已删除。
- 字重仍只声明 400/700（Tailwind `font-medium`→400、`font-semibold`→700，见 `src/styles/theme.css`）；Noto 为变量字体，两组规则引用同一批文件。若要进一步降低中文首访流量，可做站点级子集化（审计报告 P0-2）。

## 部署后必须在 Cloudflare 控制台确认（代码无法覆盖）

1. **robots.txt 被托管内容覆盖**：Cloudflare 后台若开启 AI Crawl Control / Managed robots.txt，会覆盖站点生成的 robots；必须关闭或从名单移除 Baiduspider / PetalBot / Bytespider。
2. **Always Use HTTPS + HSTS**：`http://inwardmile.cn/` 目前返回 200，需在 SSL/TLS → Edge Certificates 打开。
3. **www 解析**：`www.inwardmile.cn` 当前 NXDOMAIN，建议加 CNAME 并 301 到主域。
4. **Cloudflare Web Analytics 自动注入**：站点自带的 beacon 已移除，避免与自动注入重复上报。

## 2026-11-07 修复与验证（codex/audit-fixes-20261107）

本地构建验证（`D:\dev\mysite`，未部署）：

| 项 | 结果 |
| --- | --- |
| astro check | 46 files，0 errors / 0 warnings / 0 hints |
| astro build | 35 pages，成功 |
| verify-build | OK：最大 HTML 40,175 B；字体 99 个；RSS 8 item；sitemap 不含 /douyin/ |
| 首页 | 14,683 B（gzip 4,804 B），原先约 390 KB |
| 主 CSS | 144,178 B（gzip 42,087 B，含 101 条 @font-face），外链且一年 immutable |
| 自托管字体 | 99 × woff2，共 4.5 MB；构建/运行不再请求 Google Fonts |
| RSS | `/rss.xml` 带 language、lastBuildDate、generator；head 里 autodiscovery 已修正为无尾斜杠 |
| 其它 | 文章 og:type=article 且 JSON-LD 补全；关于页目录 12 章全覆盖；List 50 语义修正；404 noindex 且无 canonical；导航 aria-current；主题色；字体预加载；`_headers` 增加安全响应头 |

仍未解决 / 下一步：

- **中文字体单页流量仍偏大**：首页约 830 KB、关于页/长文页约 1.2 MB、照片页约 1.1 MB（98 个 unicode-range 子集按页面字符计算）。下一步建议用完整 Noto Sans SC 变量字体做站点级子集（1–2 个 woff2，约 250–400 KB），需要 fonttools 或 `subset-font` 构建步骤。
- Cloudflare 控制台的 4 项（见上节）。
- `/about` 等无尾斜杠 URL 目前由 Workers 返回 307，已在 `wrangler.jsonc` 设置 `html_handling: "force-trailing-slash"`（部署后应变 308，需线上复核）。
- 标签页内容仍偏薄（仅 4 个标签、8 篇文章），文章数到约 20 篇时再做归档/搜索。

