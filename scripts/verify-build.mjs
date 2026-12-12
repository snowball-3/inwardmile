/**
 * Post-build verification for inward-mile.
 *
 * Guards the fixes that are easy to regress:
 *  - fonts are self-hosted (no Google Fonts at build or runtime)
 *  - font CSS is external (no 100KB+ @font-face blocks inside every HTML page)
 *  - HTML stays small enough for a text-first site
 *  - feed / sitemap / robots / 404 exist with the expected basics
 *  - every rendered character is covered by the site-level font subset
 *    (otherwise the build prints a warning: regenerate with
 *     `python scripts/subset-site-font.py ZhuqueFangsong-Regular.ttf`)
 */
import { readdir, readFile, access } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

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
  const fonts = [...html.matchAll(/<link [^>]*as="font"[^>]*>/g)];
  const pageFont = fonts[0]?.[0].match(/href="(\/_astro\/zhuque-[^"]+\.woff2)"/)?.[1];
  if (fonts.length !== 1 || !pageFont || !existsSync(path.join(DIST, pageFont))) {
    failures.push('缺少按页字体或重复预加载：' + path.relative(DIST, file) + '，请运行 python scripts/page-fonts.py 后重新构建');
  } else if (file === path.join(DIST, "index.html")) {
    const size = (await readFile(path.join(DIST, pageFont))).length;
    notes.push('首页仅预加载一份字体，大小 ' + size + ' B');
    if (size > 65536) failures.push('首页字库超过 64 KiB，请检查字体拆分');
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
notes.push(`HTML 页面 ${htmlFiles.length} 个，最大 ${maxHtmlBytes} B（${maxHtmlFile}）`);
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

const htmlWithStylesheet = await readFile(path.join(DIST, "index.html"), "utf8");
if (!/rel="stylesheet" href="\/_astro\/.+\.css"/.test(htmlWithStylesheet)) {
  failures.push("首页没有外部样式表（字体 CSS 可能又内联了）");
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
