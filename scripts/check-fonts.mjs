/**
 * Build gate: refuse success when Astro copied too few (or zero) font files.
 *
 * Output path: dist/_astro/fonts/ (Astro 7 ASSETS_DIR = "fonts" under build.assets).
 *
 * Recommended tier: Google Sans Code 400/700 + Noto Sans SC 400/700, woff2 only.
 * Noto SC is heavily subsetted, so a healthy build has many files (>> 0).
 * MIN_FONT_FILES=10 is a low floor — empirically Noto alone exceeds it; 0 means
 * fonts.google.com fetch failed and the site would ship without webfonts.
 */
import { readdir, access } from "node:fs/promises";
import path from "node:path";

const DIST = path.resolve("dist");
const FONTS_DIR = path.join(DIST, "_astro", "fonts");
const MIN_FONT_FILES = 10;
const FONT_EXT = /\.(woff2|woff|ttf|otf)$/i;

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function countFontFiles(dir) {
  const files = [];
  async function walk(d) {
    const entries = await readdir(d, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) await walk(full);
      else if (FONT_EXT.test(ent.name)) files.push(full);
    }
  }
  await walk(dir);
  return files;
}

async function main() {
  const buildLog = process.env.BUILD_LOG ?? "";
  if (/Copying fonts \(0 files\)/i.test(buildLog)) {
    console.error(
      '[check-fonts] FAIL: build log contains "Copying fonts (0 files)"'
    );
    process.exit(1);
  }

  if (!(await exists(FONTS_DIR))) {
    console.error(
      `[check-fonts] FAIL: missing ${FONTS_DIR} (0 font files). Need ≥ ${MIN_FONT_FILES}.`
    );
    console.error(
      "[check-fonts] Likely cause: fonts.google.com unreachable during build. Do not ship empty-font artifacts; rebuild where Google Fonts is reachable."
    );
    process.exit(1);
  }

  const files = await countFontFiles(FONTS_DIR);
  if (files.length < MIN_FONT_FILES) {
    console.error(
      `[check-fonts] FAIL: found ${files.length} font file(s) under ${FONTS_DIR} (need ≥ ${MIN_FONT_FILES}).`
    );
    console.error(
      "[check-fonts] Likely cause: fonts.google.com unreachable during build. Do not ship empty-font artifacts; rebuild where Google Fonts is reachable."
    );
    process.exit(1);
  }

  console.log(
    `[check-fonts] OK: ${files.length} font file(s) in ${FONTS_DIR} (min ${MIN_FONT_FILES})`
  );
}

main().catch((err) => {
  console.error("[check-fonts] failed:", err);
  process.exit(1);
});