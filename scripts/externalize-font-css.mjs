/**
 * Post-build: extract Astro Font inline @font-face style blocks from
 * dist HTML into a single content-hashed CSS under dist/_astro/, then
 * replace those inline styles with a stylesheet link.
 *
 * Astro 7 Font currently only inlines CSS; this keeps HTML small while fonts
 * remain cacheable under /_astro/* (see public/_headers long-cache).
 */
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve("dist");
const ASTRO_DIR = path.join(DIST, "_astro");
const PLACEHOLDER = "<!--FONT_CSS_PLACEHOLDER-->";

/** Match style elements whose body contains @font-face (Astro Font output). */
const FONT_STYLE_RE =
  /<style(?![^>]*\btype=)[^>]*>\s*((?:(?!<\/style>)[\s\S])*@font-face[\s\S]*?)<\/style>/gi;

async function walkHtml(dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "_astro" || ent.name === "fonts") continue;
      out.push(...(await walkHtml(full)));
    } else if (ent.isFile() && ent.name.endsWith(".html")) {
      out.push(full);
    }
  }
  return out;
}

function extractFontCss(html) {
  const chunks = [];
  const cleaned = html.replace(FONT_STYLE_RE, (_m, css) => {
    chunks.push(String(css).trim());
    return PLACEHOLDER;
  });
  return { cleaned, chunks };
}

function mergeCss(chunks) {
  const seen = new Set();
  const parts = [];
  for (const c of chunks) {
    const key = c.replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(c);
  }
  return parts.join("\n\n") + (parts.length ? "\n" : "");
}

async function main() {
  const htmlFiles = await walkHtml(DIST);
  if (htmlFiles.length === 0) {
    console.error("[externalize-font-css] no HTML under dist/");
    process.exit(1);
  }

  const perFileChunks = new Map();
  let totalBlocks = 0;

  for (const file of htmlFiles) {
    const html = await readFile(file, "utf8");
    const { cleaned, chunks } = extractFontCss(html);
    if (chunks.length === 0) {
      perFileChunks.set(file, []);
      continue;
    }
    totalBlocks += chunks.length;
    perFileChunks.set(file, chunks);
    await writeFile(file, cleaned, "utf8");
  }

  if (totalBlocks === 0) {
    console.warn(
      "[externalize-font-css] no @font-face style blocks found — skipping link inject (fonts may have failed to download)"
    );
    return;
  }

  let merged = "";
  for (const chunks of perFileChunks.values()) {
    const candidate = mergeCss(chunks);
    if (candidate.length > merged.length) merged = candidate;
  }

  const hash = createHash("sha256").update(merged).digest("hex").slice(0, 10);
  const fileName = `fonts-${hash}.css`;
  await mkdir(ASTRO_DIR, { recursive: true });
  const cssPath = path.join(ASTRO_DIR, fileName);
  await writeFile(cssPath, merged, "utf8");

  const href = `/_astro/${fileName}`;
  const linkTag = '<link rel="stylesheet" href="' + href + '">';

  let updated = 0;
  const placeholderRe = new RegExp(PLACEHOLDER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
  for (const file of htmlFiles) {
    let html = await readFile(file, "utf8");
    if (!html.includes(PLACEHOLDER)) continue;
    let first = true;
    html = html.replace(placeholderRe, () => {
      if (first) {
        first = false;
        return linkTag;
      }
      return "";
    });
    await writeFile(file, html, "utf8");
    updated += 1;
  }

  console.log(
    `[externalize-font-css] wrote ${href} (${merged.length} bytes, ${totalBlocks} style blocks → ${updated} HTML files)`
  );
}

main().catch((err) => {
  console.error("[externalize-font-css] failed:", err);
  process.exit(1);
});