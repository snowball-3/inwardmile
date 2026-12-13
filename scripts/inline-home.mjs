// Only the homepage trades cross-page caching for a self-contained first paint.
// Let Astro resolve all asset hashes and CSS ordering before embedding the result.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const path = "dist/index.html";
const html = await readFile(path, "utf8");
const preload = html.match(
  /<link rel="preload" href="(\/_astro\/zhuque-home\.[\w-]+\.woff2)" as="font"[^>]*>/
);
assert(preload, "Missing homepage font preload");
const font = await readFile("dist" + preload[1], "base64");
const sheets = html.matchAll(
  /<link rel="stylesheet" href="(\/_astro\/[\w.-]+\.css)">/g
);
let page = html.replace(preload[0], "");
for (const [link, href] of sheets) {
  const source = await readFile("dist" + href, "utf8");
  assert(!/<\/style/i.test(source), "Unsafe inline CSS");
  const css = source
    .replace(/@font-face\s*\{[^}]*\}/gi, face =>
      face.includes("/_astro/zhuque-") && !face.includes(preload[1]) ? "" : face
    )
    .replaceAll(preload[1], "data:font/woff2;base64," + font);
  page = page.replace(link, () => "<style>" + css + "</style>");
}
assert(
  page.includes(font),
  "Homepage stylesheet did not reference the expected font"
);
await writeFile(path, page);
