# Inward Mile 数据与恢复

## 保管范围

- Git 保存文章、相册、站点代码和四条历史日常。迁移 0001 按原有日期复制这四条记录到 D1。只知道年份的照片保留年份。历史记录的公开展示以 Git 为准，以后修订须同步增加数据库迁移。新记录由管理页写入 D1。
- D1 的 entries 保存 NOW 和随记，media 保存随记的小图。后台转为 WebP 后最多 192 KiB，每张图片按 part 从零开始分段保存，按顺序拼接 data 后用 Base64 解码。原片另存。改为私密后，公开接口拒绝读取该记录、图片和关联留言。已被读者保存的副本无法收回。
- likes 按目标与浏览器随机标识的哈希去重。浏览器只持有 HttpOnly 标识。删除 Cookie 或换设备后会被当成另一位读者。总数只在后台展示。comments 收到后先待审核，可回复、隐藏或永久删除。旧浏览器里的喜欢和邮件没有导入。
- 互动使用 post + 文章 ID、photo + 永久图片 ID、note + 记录 ID 作为键，用冒号分隔。文章改路径时要同步迁移互动键。不要更改旧照片的 id。新增图见 [照片指南](../PHOTOS.md)。
- 写操作要求同源 JSON 请求。每个来源地址每分钟最多发 4 条留言、40 次喜欢操作。limits 记录散列计数，后续请求会清理过期计数。无账号体系，无法确认独立人数。审核公开前留意个人隐私。
- 静态文章与相册无需查询数据库。首页与日常在页面加载后读取新内容，接口异常时保留静态内容。动态记录依赖 JavaScript，未加入静态 RSS 或构建时的中文字体子集。

## 本地体验

建议 Node 24 和仓库锁定的依赖。在本地 .dev.vars 设置 ADMIN_TOKEN，使用密码管理器生成至少 32 位随机英文数字。测试密钥与正式密钥分开。勿提交该文件。

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm d1:init
pnpm d1:test
pnpm d1:dev
```

打开命令显示的本机地址，访问 `/api/desk`，输入管理密钥。写记录时日期按北京时间预填，默认仅自己可见，可补记往日。公开前核对日期和图片。往日记录可以预览配图、切换公开或私密。刷新管理页即退出。只在可信设备使用。管理密钥是唯一的后台凭证。私密记录没有端到端加密，数据库管理员和取得备份的人可读。

单独运行 Astro 只能预览静态部分。d1:test 会在 .wrangler 下创建隔离的测试库，使用临时密钥，测试真实接口和空库恢复。全零 database_id 是本地占位值。改变绑定编号后，本地模拟数据库也会改变，切换前先导出要保留的本地内容。

## 备份

从与部署一致的 Git 提交运行。未提交内容、历史版本、原片目录和管理密钥不在快照中。备份脚本通过 git archive 保存当前提交，导出 SQL 到 backups 下的新目录，在空 SQLite 中恢复并检查完整性、外键、表计数和图片分段。包含 manifest.json 的完整目录才表示成功。清单记录 Git 提交与两个文件的 SHA-256。

```powershell
pnpm d1:backup
pnpm d1:verify "backups/<本次目录名>"
```

首条命令只导出本地开发库。正式启用后，使用 `pnpm d1:backup:remote` 导出线上 D1。远程导出可能短时阻塞写入，宜在低访问时进行。建议每周及每次迁移前备份，将整个目录加密后另存到独立设备，定期复核。当前没有定时任务。备份含私密文字、配图及未公开留言，禁止上传 Git、发布目录和公共网盘。验证命令会执行 SQL，只使用自己信任的备份。

## 迁移与故障恢复

1. 用 d1:verify 检查备份。解压 site.zip 可取回该次源码、文章和静态图片。需要完整历史时另用 Git 远端。
2. 要迁出 Cloudflare，可把 journal.sql 导入全新 SQLite 文件，例如 `sqlite3 recovered.sqlite ".read journal.sql"`。保留四条 archive 的 source_path 与源码一同迁移。自托管时还需适配 Worker 的 DB 和 ASSETS 绑定。
3. 演练 D1 恢复时指定一个全新的本地目录，使用 `pnpm exec wrangler d1 execute DB --local --persist-to .wrangler/rehearsal-01 --file "backups/<目录名>/journal.sql"`，再用 `pnpm exec wrangler dev --local --persist-to .wrangler/rehearsal-01` 检查。导出含建表、数据和迁移历史，空库不要提前执行 d1:init。
4. 生产恢复需另行授权。暂停写入、保留原库与最后备份，在新库中导入。核对清单计数、图片、私密权限、历史链接和留言，再将绑定切至新库。失败时切回原绑定与 Worker 版本。保留两个库，核对切换期间的新增内容。

## 首次上线前

仅在获得发布授权后执行。记录当前 Worker 的可回滚版本，核实目标账号及 D1 与 Worker 权限。创建独立库 `pnpm exec wrangler d1 create inward-mile-journal`，将返回的实际编号写入 wrangler.jsonc 现有 DB 项，检查无重复绑定。通过 Git 交付配置变更。执行 `pnpm exec wrangler d1 migrations apply DB --remote`，核对迁移记录与四条历史记录。正式 ADMIN_TOKEN 通过 Cloudflare Secret 管理，勿放入代码、命令参数或聊天。密钥变更也可能发布新版本，安排在同一授权窗口。

运行本地全套检查和 `pnpm exec wrangler deploy --dry-run`，确认绑定后才执行正式部署。检查首页、文章、字体、相册、短链、管理页鉴权、留言审核和第一份远程备份。需回滚时恢复已知正常的 Worker 版本，保留 D1 及其备份。

操作参考 [D1 导入和导出](https://developers.cloudflare.com/d1/best-practices/import-export-data/) 和 [Workers 静态资源路由](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)。
