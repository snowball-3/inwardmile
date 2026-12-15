/**
 * Post-build verification for inward-mile.
 *
 * Guards the fixes that are easy to regress:
 *  - one shared Zhuque subset is the only webfont: referenced from external
 *    CSS, never inlined/preloaded, and switched on after `load` so it cannot
 *    block first paint or the load event
 *  - every page links external CSS; no font or stylesheet is inlined into HTML
 *  - HTML stays small enough for a text-first site
 *  - prose/code/callout CSS only ships to pages that render Markdown
 *  - analytics is left to Cloudflare Web Analytics; no Google Analytics tag
 *  - ClientRouter (view transitions + hover prefetch) stays enabled so
 *    in-site navigation does not reload the whole document
 *  - feed / sitemap / robots / 404 exist with the expected basics
 */
import { readdir, readFile, access } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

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
const cssCache = new Map();
for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const bytes = Buffer.byteLength(html);
  const rel = path.relative(DIST, file);
  const home = file === path.join(DIST, "index.html");
  if (!home && bytes > maxHtmlBytes) {
    maxHtmlBytes = bytes;
    maxHtmlFile = rel;
  }
  if (!html.includes('name="astro-view-transitions-enabled"')) {
    failures.push("页面缺少 ClientRouter（视图切换/预取） " + rel);
  }
  if (html.includes("/api/journal?kind=") && !html.includes("data-astro-rerun")) {
    failures.push("随记内联脚本缺少 data-astro-rerun，视图切换后不会重新执行 " + rel);
  }
  if (
    html.includes("@font-face") ||
    html.includes("data:font/") ||
    /<link [^>]*as="font"/.test(html) ||
    /\/fonts\//.test(html)
  ) {
    failures.push("HTML 不应包含字体声明/预加载或 /fonts/ 引用（字体只在外部 CSS、load 后启用） " + rel);
  }
  if (!html.includes("zhuque-ready")) {
    failures.push("缺少朱雀字体延后启用脚本 " + rel);
  }
  if (html.includes("googletagmanager") || html.includes("G-ZCLS4J39YK")) {
    failures.push("GA 已移除，不应再出现 googletagmanager 或测量 ID " + rel);
  }
  const stylesheets = [
    ...html.matchAll(/<link rel="stylesheet" href="(\/_astro\/[\w.-]+\.css)">/g),
  ].map(match => match[1]);
  let pageCssBytes = 0;
  let pageHasProseCss = false;
  for (const href of stylesheets) {
    if (!existsSync(path.join(DIST, href))) {
      failures.push(`样式表不存在：${href}（${rel}）`);
      continue;
    }
    if (!cssCache.has(href)) {
      cssCache.set(href, await readFile(path.join(DIST, href), "utf8"));
    }
    const css = cssCache.get(href);
    pageCssBytes += Buffer.byteLength(css);
    if (css.includes(".app-prose")) pageHasProseCss = true;
  }
  const pageHasProseHtml = /\bapp-prose\b/.test(html);
  if (pageHasProseCss && !pageHasProseHtml) {
    failures.push("页面未使用 .app-prose 却加载了正文样式 " + rel);
  }
  if (pageHasProseHtml && !pageHasProseCss) {
    failures.push("页面使用 .app-prose 但未加载正文样式 " + rel);
  }
  if (home) {
    const zipped = gzipSync(html).length;
    notes.push(
      `首页 HTML ${bytes} B，gzip ${zipped} B，阻塞样式 ${pageCssBytes} B（${stylesheets.length} 个文件）`
    );
    if (stylesheets.length === 0) {
      failures.push("首页必须外链整站样式表");
    }
    if (pageCssBytes > 36_000) {
      failures.push(`首页阻塞样式 ${pageCssBytes} B 超过 36KB 预算：正文/代码块/提示块样式不应进入首页`);
    }
    if (zipped > 24_000 || bytes > 48_000) {
      failures.push("首页体积超出预算：样式必须走外链，不要内联进 <head>");
    }
    if (!html.includes("/api/journal?kind=")) {
      failures.push("首页缺少随记加载逻辑");
    }
  }
}
notes.push(`HTML 页面 ${htmlFiles.length} 个，非首页最大 ${maxHtmlBytes} B（${maxHtmlFile}）`);
if (maxHtmlBytes > 60_000) {
  failures.push(`HTML 最大体积 ${maxHtmlBytes} B 超过 60KB 预算`);
}

const fontsDir = path.join(DIST, "fonts");
const fontFiles = existsSync(fontsDir)
  ? (await readdir(fontsDir)).filter(f => f.endsWith(".woff2"))
  : [];
const requiredFonts = ["zhuque-fangsong-1212.woff2"];
for (const name of requiredFonts) {
  if (!fontFiles.includes(name)) failures.push(`dist/fonts 缺少 ${name}`);
}
if (fontFiles.length > 2) {
  failures.push(`dist/fonts 有 ${fontFiles.length} 个字体文件（应只有单个共享子集）`);
}
notes.push(`字体文件 ${fontFiles.length} 个${fontFiles[0] ? `（${fontFiles[0]} ${Math.round(statSync(path.join(fontsDir, fontFiles[0])).size / 1024)} KB，load 后启用）` : ""}`);

const cssFiles = await walk(path.join(DIST, "_astro"), f => f.endsWith(".css"));
let fontFaceCount = 0;
for (const cssFile of cssFiles) {
  const css = await readFile(cssFile, "utf8");
  fontFaceCount += (css.match(/@font-face/g) ?? []).length;
  const refs = [...css.matchAll(/url\("?\/fonts\/([^")]+)"?\)/g)].map(m => m[1]);
  for (const ref of new Set(refs)) {
    if (!fontFiles.includes(ref)) {
      failures.push(`CSS 引用了不存在的字体：/fonts/${ref}`);
    }
  }
}
if (fontFaceCount !== 1) {
  failures.push(`@font-face 应只有 1 条（单文件共享子集），实际 ${fontFaceCount} 条`);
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
  if (!txt.includes("/_astro/*")) failures.push("_headers 缺少 /_astro/* 长缓存规则");
  if (!txt.includes("/fonts/*")) failures.push("_headers 缺少 /fonts/* 长缓存规则");
}

if (!(await exists(path.join(DIST, "404.html")))) failures.push("缺少 404.html");

for (const note of notes) console.log(`[verify-build] ${note}`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`[verify-build] FAIL: ${failure}`);
  process.exit(1);
}
console.log("[verify-build] OK");
