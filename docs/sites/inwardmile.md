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

## 字体与构建（2026-11-07 自托管 + 站点级子集）

- 字体文件：`public/fonts/` 只有 2 个 woff2，共约 0.46 MB：
  - `noto-sans-sc-site.woff2`（约 424 KB，Noto Sans SC 变量字体，站点级子集，覆盖当前全部渲染字符 1,359 个）
  - `408661687ee6f3ed.woff2`（约 34 KB，Google Sans Code 变量字体，用于数字/英文 meta 文本）
- 字体 CSS：`src/styles/fonts.css`（手写，2 个 @font-face + Arial 度量 fallback）；`Layout.astro` 直接 import 并 preload 两个字体文件。
- 构建与运行都不再请求 Google Fonts；`astro.config.ts` 不配置 `fonts`。
- `pnpm build` = `astro check && astro build && node scripts/verify-build.mjs`。
- `verify-build` 门禁：HTML 不得含内联 @font-face、最大 HTML ≤ 60KB、字体文件只允许 2 个且 CSS 引用都存在、RSS 含 language/lastBuildDate、sitemap 不含 `/douyin/`、robots 放行 Baiduspider、`_headers` 含字体长缓存；并检查所有渲染字符是否被字体子集覆盖（缺失时打印 WARN，不阻断构建）。
- 重新生成子集（新增文章出现子集外汉字时）：

  ```powershell
  pnpm build
  python scripts/subset-site-font.py   # 需要 pip install fonttools brotli；首次会下载 17MB 源字体到 .cache/fonts/
  pnpm build
  ```

  源字体地址与字符集提取逻辑都在 `scripts/subset-site-font.py` 里；`.cache/` 已加入 `.gitignore`。
- 原来的 `check-fonts.mjs` / `externalize-font-css.mjs` 已删除；99 个 Google Fonts 子集文件已从仓库移除。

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
| verify-build | OK：最大 HTML 40,273 B；字体 2 个；RSS 8 item；sitemap 不含 /douyin/ |
| 首页 | 14,781 B（gzip 4,817 B），原先约 390 KB |
| 主 CSS | 53,481 B（gzip 9,592 B，含 4 条 @font-face），外链且一年 immutable |
| 自托管字体 | 2 × woff2，共约 0.46 MB（站点级子集 + Latin）；首访字体流量约 460 KB，原先 0.8–1.2 MB |
| RSS | `/rss.xml` 带 language、lastBuildDate、generator；head 里 autodiscovery 已修正为无尾斜杠 |
| 其它 | 文章 og:type=article 且 JSON-LD 补全；关于页目录 12 章全覆盖；List 50 语义修正；404 noindex 且无 canonical；导航 aria-current；主题色；字体预加载；`_headers` 增加安全响应头 |

仍未解决 / 下一步：

- 中文字体首访流量已从 0.8–1.2 MB 降到约 0.46 MB（单文件、可长期缓存）。若要进一步下降，可改为按页子集（构建期引入字体工具，暂未做）。
- Cloudflare 控制台的 4 项（见上节）。
- `/about` 等无尾斜杠 URL 目前由 Workers 返回 307，已在 `wrangler.jsonc` 设置 `html_handling: "force-trailing-slash"`（部署后应变 308，需线上复核）。
- 标签页内容仍偏薄（仅 4 个标签、8 篇文章），文章数到约 20 篇时再做归档/搜索。
