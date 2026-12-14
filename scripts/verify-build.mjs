/**
 * Post-build verification for inward-mile.
 *
 * Guards the fixes that are easy to regress:
 *  - fonts are self-hosted (no Google Fonts at build or runtime)
 *  - every page links external CSS and preloads exactly one page-specific
 *    font; no font or stylesheet is inlined into HTML
 *  - HTML stays small enough for a text-first site
 *  - prose/code/callout CSS only ships to pages that render Markdown;
 *    analytics is lazy-loaded instead of blocking the page load event
 *  - feed / sitemap / robots / 404 exist with the expected basics
 *  - every rendered character is covered by the site-level font subset
 *    (otherwise the build prints a warning: regenerate with
 *     `python scripts/subset-site-font.py ZhuqueFangsong-Regular.ttf`)
 */
import { readdir, readFile, access } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const DIST = path.resolve("dist");
const failures = [];
const warnings = [];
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
const renderedChars = new Set();
const cssCache = new Map();
for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const bytes = Buffer.byteLength(html);
  const home = file === path.join(DIST, "index.html");
  if (!home && bytes > maxHtmlBytes) {
    maxHtmlBytes = bytes;
    maxHtmlFile = path.relative(DIST, file);
  }
  if (html.includes("ClientRouter.") || html.includes("astro:page-load")) {
    failures.push("残留的前端路由依赖 " + path.relative(DIST, file));
  }
  const fonts = [...html.matchAll(/<link [^>]*as="font"[^>]*>/g)];
  const pageFont = fonts[0]?.[0].match(/href="(\/_astro\/zhuque-[^"]+\.woff2)"/)?.[1];
  if (
    html.includes("@font-face") ||
    html.includes("data:font/") ||
    fonts.length !== 1 ||
    !pageFont ||
    !existsSync(path.join(DIST, pageFont))
  ) {
    failures.push("请检查按页字体外链与预加载 " + path.relative(DIST, file));
  }
  const stylesheets = [
    ...html.matchAll(/<link rel="stylesheet" href="(\/_astro\/[\w.-]+\.css)">/g),
  ].map(match => match[1]);
  let pageCssBytes = 0;
  let pageHasProseCss = false;
  for (const href of stylesheets) {
    if (!existsSync(path.join(DIST, href))) {
      failures.push(`样式表不存在：${href}（${path.relative(DIST, file)}）`);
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
    failures.push("页面未使用 .app-prose 却加载了正文样式 " + path.relative(DIST, file));
  }
  if (pageHasProseHtml && !pageHasProseCss) {
    failures.push("页面使用 .app-prose 但未加载正文样式 " + path.relative(DIST, file));
  }
  if (/<script[^>]+src="https:\/\/www\.googletagmanager\.com\/gtag\/js/.test(html)) {
    failures.push("GA 必须延迟加载，不能作为外链 script 出现在 HTML " + path.relative(DIST, file));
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
      failures.push("首页体积超出预算：字体和样式必须走外链，不要内联进 <head>");
    }
    if (!html.includes("/api/journal?kind=")) {
      failures.push("首页缺少随记加载逻辑");
    }
  }
  const body = html.slice(html.indexOf("</head>") + 7);
  const text = body
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ");
  for (const char of text) {
    if (!/\s/.test(char)) renderedChars.add(char);
  }
}
notes.push(`HTML 页面 ${htmlFiles.length} 个，非首页最大 ${maxHtmlBytes} B（${maxHtmlFile}）`);
if (maxHtmlBytes > 60_000) {
  failures.push(`HTML 最大体积 ${maxHtmlBytes} B 超过 60KB 预算`);
}

const fontsDir = path.join(DIST, "fonts");
const fontFiles = (await exists(fontsDir))
  ? (await readdir(fontsDir)).filter(f => f.endsWith(".woff2"))
  : [];
const requiredFonts = ["zhuque-fangsong-1212.woff2"];
for (const name of requiredFonts) {
  if (!fontFiles.includes(name)) failures.push(`dist/fonts 缺少 ${name}`);
}
if (fontFiles.length > 8) {
  failures.push(`dist/fonts 有 ${fontFiles.length} 个字体文件（应只有自托管子集，≤ 8）`);
}
notes.push(`公共目录字体文件 ${fontFiles.length} 个`);

const cssFiles = await walk(path.join(DIST, "_astro"), f => f.endsWith(".css"));
for (const cssFile of cssFiles) {
  const css = await readFile(cssFile, "utf8");
  const refs = [...css.matchAll(/url\("?\/fonts\/([^")]+)"?\)/g)].map(m => m[1]);
  for (const ref of new Set(refs)) {
    if (!fontFiles.includes(ref)) {
      failures.push(`CSS 引用了不存在的字体：/fonts/${ref}`);
    }
  }
}

// Font subset coverage (warning only; fallback is the system CJK font).
const charsetFile = path.join("scripts", "font-subset-chars.txt");
if (existsSync(charsetFile)) {
  const covered = new Set((await readFile(charsetFile, "utf8")).split(""));
  const missing = [...renderedChars].filter(char => !covered.has(char));
  if (missing.length > 0) {
    warnings.push(
      `有 ${missing.length} 个新字符不在字体子集内：${missing.slice(0, 20).join("")} — 运行 \`python scripts/subset-site-font.py ZhuqueFangsong-Regular.ttf\` 重新生成`
    );
  } else {
    notes.push(`字体子集覆盖全部 ${renderedChars.size} 个渲染字符`);
  }
} else {
  warnings.push("缺少 scripts/font-subset-chars.txt，跳过字体覆盖检查");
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
for (const warning of warnings) console.warn(`[verify-build] WARN: ${warning}`);
if (failures.length > 0) {
  for (const failure of failures) console.error(`[verify-build] FAIL: ${failure}`);
  process.exit(1);
}
console.log("[verify-build] OK");
