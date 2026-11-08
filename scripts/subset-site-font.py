#!/usr/bin/env python3
"""Regenerate the site-level Noto Sans SC subset used by inwardmile.cn.

Why: the site ships one self-hosted woff2 covering every character currently
rendered (about 0.4 MB) instead of 98 Google Fonts unicode-range subsets
(~4.5 MB in the repo, ~0.8–1.2 MB downloaded per page).

When to run:
  - after adding/editing content that introduces new Chinese characters
  - the build prints a "[verify-build] 字体覆盖" warning when this is needed
  - after changing fonts.css / font weights

Requirements: Python 3.10+, `pip install fonttools brotli` (and network access
to raw.githubusercontent.com for the 17 MB source font, cached under .cache/).

Usage (from the repo root):
    python scripts/subset-site-font.py
    pnpm build
"""
import html
import os
import re
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
SRC = os.path.join(ROOT, "src")
CACHE = os.path.join(ROOT, ".cache", "fonts")
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf"
FULL_FONT = os.path.join(CACHE, "NotoSansSC-VF.ttf")
OUT_DIR = os.path.join(ROOT, "public", "fonts")
OUT_WOFF2 = os.path.join(OUT_DIR, "noto-sans-sc-site.woff2")
OUT_CHARS = os.path.join(ROOT, "scripts", "font-subset-chars.txt")

CJK_RANGES = [
    (0x2E80, 0x2FFF),
    (0x3000, 0x303F),
    (0x3040, 0x30FF),
    (0x3400, 0x4DBF),
    (0x4E00, 0x9FFF),
    (0xF900, 0xFAFF),
    (0xFF00, 0xFFEF),
    (0x2000, 0x206F),
    (0x2190, 0x21FF),
]


def keep(ch: str) -> bool:
    o = ord(ch)
    if 0x20 <= o <= 0x7E:
        return True
    return any(a <= o <= b for a, b in CJK_RANGES)


def text_of_html(path: str) -> str:
    source = open(path, encoding="utf-8").read()
    body = source[source.find("</head>") + 7 :]
    body = re.sub(r"<script.*?</script>", "", body, flags=re.S)
    body = re.sub(r"<style.*?</style>", "", body, flags=re.S)
    body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
    return html.unescape(re.sub(r"<[^>]+>", " ", body))


def collect_chars() -> str:
    chars = set()
    for root, _dirs, files in os.walk(DIST):
        if "_astro" in root or os.sep + "fonts" in root:
            continue
        for name in files:
            if name.endswith(".html"):
                chars |= set(text_of_html(os.path.join(root, name)))

    # UI strings that live in source (share panel messages, aria labels, ...)
    for root, _dirs, files in os.walk(SRC):
        for name in files:
            if not name.endswith((".astro", ".ts", ".tsx", ".md", ".mdx", ".js", ".mjs")):
                continue
            try:
                text = open(os.path.join(root, name), encoding="utf-8").read()
            except OSError:
                continue
            chars |= {ch for ch in text if keep(ch)}

    for code in range(0x20, 0x7F):
        chars.add(chr(code))

    return "".join(sorted(chars))


def ensure_font() -> None:
    os.makedirs(CACHE, exist_ok=True)
    if os.path.exists(FULL_FONT):
        print(f"[subset] using cached {FULL_FONT}")
        return
    print(f"[subset] downloading {FONT_URL} ...")
    request = urllib.request.Request(FONT_URL, headers={"User-Agent": "inwardmile-font-subset"})
    with urllib.request.urlopen(request, timeout=300) as response, open(FULL_FONT, "wb") as out:
        out.write(response.read())
    print(f"[subset] saved {os.path.getsize(FULL_FONT)} bytes")


def main() -> None:
    if not os.path.isdir(DIST):
        sys.exit("[subset] dist/ not found — run `pnpm build` first.")
    os.makedirs(OUT_DIR, exist_ok=True)
    chars = collect_chars()
    os.makedirs(os.path.dirname(OUT_CHARS), exist_ok=True)
    with open(OUT_CHARS, "w", encoding="utf-8") as handle:
        handle.write(chars)
    print(f"[subset] charset: {len(chars)} chars ({sum(1 for c in chars if 0x4E00 <= ord(c) <= 0x9FFF)} CJK)")

    ensure_font()
    command = [
        sys.executable,
        "-m",
        "fontTools.subset",
        FULL_FONT,
        f"--text-file={OUT_CHARS}",
        "--flavor=woff2",
        f"--output-file={OUT_WOFF2}",
        "--layout-features=*",
        "--no-hinting",
        "--desubroutinize",
        "--drop-tables+=DSIG",
    ]
    result = subprocess.run(command)
    if result.returncode != 0:
        sys.exit("[subset] fonttools failed")
    print(f"[subset] wrote {OUT_WOFF2} ({os.path.getsize(OUT_WOFF2)} bytes)")
    print("[subset] done — run `pnpm build` to verify coverage.")


if __name__ == "__main__":
    main()
