/**
 * Post-build verification for inward-mile.
 *
 * Guards the fixes that are easy to regress:
 *  - fonts are self-hosted (no Google Fonts at build or runtime)
 *  - font CSS is external (no 100KB+ @font-face blocks inside every HTML page)
 *  - HTML stays small enough for a text-first site
 *  - feed / sitemap / robots / 404 exist with the expected basics
 */
import { readdir, readFile, access } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve("dist");
const failures = [];
const notes = [];

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function walk(dir, filter) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, filter)));
    else if (entry.isFile() && filter(full)) out.push(full);
  }
  return out;
}

const htmlFiles = await walk(DIST, f => f.endsWith(".html"));
if (htmlFiles.length === 0) failures.push("dist 中没有 HTML，构建产物异常");

let maxHtmlBytes = 0;
let maxHtmlFile = "";
for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const bytes = Buffer.byteLength(html);
  if (bytes > maxHtmlBytes) {
    maxHtmlBytes = bytes;
    maxHtmlFile = path.relative(DIST, file);
  }
  if (html.includes("@font-face")) {
    failures.push(`内联字体 CSS 回到 HTML：${path.relative(DIST, file)}`);
    break;
  }
}
notes.push(`HTML 页面 ${htmlFiles.length} 个，最大 ${maxHtmlBytes} B（${maxHtmlFile}）`);
if (maxHtmlBytes > 60_000) {
  failures.push(`HTML 最大体积 ${maxHtmlBytes} B 超过 60KB 预算`);
}

const fontsDir = path.join(DIST, "fonts");
const fontFiles = await exists(fontsDir)
  ? (await readdir(fontsDir)).filter(f => f.endsWith(".woff2"))
  : [];
if (fontFiles.length < 90) {
  failures.push(`dist/fonts 字体文件只有 ${fontFiles.length} 个（需要 ≥ 90）`);
} else {
  notes.push(`自托管字体文件 ${fontFiles.length} 个`);
}

const htmlWithStylesheet = await readFile(path.join(DIST, "index.html"), "utf8");
if (!/rel="stylesheet" href="\/_astro\/.+\.css"/.test(htmlWithStylesheet)) {
  failures.push("首页没有外部样式表（字体 CSS 可能又内联了）");
}

const feed = path.join(DIST, "rss.xml");
if (!(await exists(feed))) {
  failures.push("缺少 dist/rss.xml");
} else {
  const xml = await readFile(feed, "utf8");
  const itemCount = (xml.match(/<item>/g) ?? []).length;
  if (!xml.includes("<language>zh-CN</language>")) failures.push("RSS 缺少 <language>");
  if (!xml.includes("<lastBuildDate>")) failures.push("RSS 缺少 <lastBuildDate>");
  if (itemCount < 1) failures.push("RSS 没有 item");
  notes.push(`RSS item ${itemCount} 个`);
}

const sitemap = path.join(DIST, "sitemap-0.xml");
if (!(await exists(sitemap))) {
  failures.push("缺少 dist/sitemap-0.xml");
} else {
  const xml = await readFile(sitemap, "utf8");
  if (xml.includes("/douyin/")) failures.push("sitemap 仍包含 /douyin/ 落地页");
}

const robots = path.join(DIST, "robots.txt");
if (!(await exists(robots))) {
  failures.push("缺少 dist/robots.txt");
} else {
  const txt = await readFile(robots, "utf8");
  if (!txt.includes("User-agent: Baiduspider")) failures.push("robots.txt 缺少 Baiduspider 放行规则");
}

const headers = path.join(DIST, "_headers");
if (!(await exists(headers))) {
  failures.push("缺少 dist/_headers");
} else {
  const txt = await readFile(headers, "utf8");
  if (!txt.includes("/fonts/*")) failures.push("_headers 缺少 /fonts/* 长缓存规则");
}

if (!(await exists(path.join(DIST, "404.html")))) failures.push("缺少 404.html");

for (const note of notes) console.log(`[verify-build] ${note}`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`[verify-build] FAIL: ${failure}`);
  process.exit(1);
}
console.log("[verify-build] OK");
