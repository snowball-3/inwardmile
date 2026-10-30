# Inward Mile V2

一个安静、内容优先的个人站。V2 借用了 AstroPaper 的内容架构与可访问性基础，公开界面和内容模型已按 Inward Mile 重写。

## 本地运行

```powershell
pnpm install --frozen-lockfile
pnpm dev
pnpm build
pnpm preview
```

`pnpm build` 会先执行 Astro 类型与模板检查，再生成静态文件到 `dist/`。当前部署目标为 Cloudflare Worker `inward-mile`；GitHub 同步本身不触发生产部署。协作规则见 `AGENTS.md`，站点交接与部署步骤见 `docs/handoffs/mileops-inwardmile.md`。

## 内容入口

- 文章：`src/content/posts/`
- 照片日记：`src/content/photos/`，原图放在 `src/assets/photos/`
- List 50：`src/data/list50.ts`
- 关于：`src/content/pages/about.md`

详细发布方式见 `AUTHORING.md`。

## 设计边界

- 只有公开内容，没有登录、草稿后台或主观隐私确认流程。
- 是否适合公开由作者在写作阶段决定；构建只做格式、类型、链接和资源完整性检查。
- 不用样本文章或样本照片制造内容充足的假象。

## 开源基础

项目基于 AstroPaper（MIT）改造。保留的许可证与说明见 `LICENSE` 和 `OPEN_SOURCE_NOTICES.md`。
