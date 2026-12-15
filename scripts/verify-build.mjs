/**
 * Post-build verification for inward-mile.
 *
 * Guards the fixes that are easy to regress:
 *  - Zhuque is split into per-page subsets (usually 30–65 KB, 237 KB for
 *    /about/): each page references exactly one @font-face, without preload,
 *    and switches it on only after `load`, so it cannot block first paint or
 *    the load event (a 490 KB site-wide subset starved images on slow links)
 *  - every page links external CSS; no stylesheet is inlined into HTML
 *  - HTML stays small enough for a text-first site
 *  - prose/code/callout CSS only ships to pages that render Markdown
 *  - analytics is left to Cloudflare Web Analytics; no Google Analytics tag
 *  - ClientRouter (view transitions + hover prefetch) stays enabled so
 *    in-site navigation does not reload the whole document
 *  - feed / sitemap / robots / 404 exist with the expected basics
 */
import { readdir, readFile, access } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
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

// Must mirror the character extraction in scripts/page-fonts.py so that a
// page whose text changed without regenerating its font gets caught here.
function pageChars(html) {
  const start = html.indexOf("</head>");
  let text = start >= 0 ? html.slice(start + 7) : html;
  text = text
    .replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, e) => {
      const named = {
        amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
        ldquo: "\u201c", rdquo: "\u201d", lsquo: "\u2018", rsquo: "\u2019",
        mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", middot: "\u00b7",
        copy: "\u00a9", times: "\u00d7", laquo: "\u00ab", raquo: "\u00bb",
        bull: "\u2022", deg: "\u00b0", emsp: "\u2003", ensp: "\u2002",
        thinsp: "\u2009", zwj: "\u200d", zwnj: "\u200c",
      }[e];
      if (named) return named;
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        if (Number.isFinite(n) && n > 0 && n <= 0x10ffff) return String.fromCodePoint(n);
      }
      return m;
    });
  return [...new Set(text.match(/[\u2000-\u206f\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/g) ?? [])].sort().join("");
}

const htmlFiles = await walk(DIST, f => f.endsWith(".html"));
if (htmlFiles.length === 0) failures.push("dist 中没有 HTML，构建产物异常");

let maxHtmlBytes = 0;
let maxHtmlFile = "";
const referencedFonts = new Set();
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
  if (html.includes("data:font/") || /<link [^>]*as="font"/.test(html)) {
    failures.push("HTML 不应内联字体或预加载字体（字体在 load 后按需加载） " + rel);
  }
  {
    const faceCount = (html.match(/@font-face/g) ?? []).length;
    const fontRefs = [...html.matchAll(/\/fonts\/([A-Za-z0-9._-]+\.woff2)/g)].map(m => m[1]);
    if (faceCount !== 1 || fontRefs.length !== 1) {
      failures.push(
        `每页应恰好引用 1 个页面字体（@font-face ${faceCount} 条，/fonts/ 引用 ${fontRefs.length} 处）；改内容后请运行 python scripts/page-fonts.py 并重新构建 ` + rel
      );
    } else {
      const fontRef = fontRefs[0];
      referencedFonts.add(fontRef);
      if (!/^zhuque-[0-9a-f]{12}\.woff2$/.test(fontRef)) {
        failures.push(`页面字体文件名应为 zhuque-<hash>.woff2：${fontRef}（${rel}）`);
      }
      if (!existsSync(path.join(DIST, "fonts", fontRef))) {
        failures.push(`引用的字体不存在：/fonts/${fontRef}（${rel}）`);
      } else if (statSync(path.join(DIST, "fonts", fontRef)).size > 280 * 1024) {
        failures.push(`单页字体超过 280 KB 预算：${fontRef}（${rel}）`);
      }
      const expectedKey = createHash("sha256").update(pageChars(html)).digest("hex").slice(0, 12);
      if (!fontRef.includes(expectedKey)) {
        failures.push(
          `页面字体与当前文字不一致（内容改过后请运行 python scripts/page-fonts.py 并重新构建）：${fontRef} / ${rel}`
        );
      }
    }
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
if (fontFiles.length === 0) failures.push("dist/fonts 缺少页面字体");
if (fontFiles.length > 60) {
  failures.push(`dist/fonts 有 ${fontFiles.length} 个字体文件，数量超出预期`);
}
let fontBytes = 0;
let largestFont = { name: "", size: 0 };
for (const name of fontFiles) {
  if (!/^zhuque-[0-9a-f]{12}\.woff2$/.test(name)) {
    failures.push(`dist/fonts 含非页面子集文件：${name}`);
  }
  const size = statSync(path.join(fontsDir, name)).size;
  fontBytes += size;
  if (size > largestFont.size) largestFont = { name, size };
  if (!referencedFonts.has(name)) failures.push(`字体未被任何页面引用（运行 python scripts/page-fonts.py 清理）：${name}`);
}
notes.push(
  `字体：${fontFiles.length} 个页面子集，共 ${Math.round(fontBytes / 1024)} KB，最大 ${largestFont.name} ${Math.round(largestFont.size / 1024)} KB（load 后启用）`
);

const cssFiles = await walk(path.join(DIST, "_astro"), f => f.endsWith(".css"));
for (const cssFile of cssFiles) {
  const css = await readFile(cssFile, "utf8");
  if (css.includes("@font-face") || /\/fonts\//.test(css)) {
    failures.push(`字体应只由页面内联 @font-face 引用，不应出现在 CSS 中：${path.relative(DIST, cssFile)}`);
  }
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
