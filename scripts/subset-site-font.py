#!/usr/bin/env python3
"""Run python scripts/subset-site-font.py path/to/ZhuqueFangsong-Regular.ttf
after editing content. Requires fonttools and brotli. Run pnpm build afterwards.
"""
import html
import os
import re
import subprocess
import sys


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
SRC = os.path.join(ROOT, "src")
OUT_DIR = os.path.join(ROOT, "public", "fonts")
OUT_WOFF2 = os.path.join(OUT_DIR, "zhuque-fangsong-1212.woff2")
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


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("Supply the path to ZhuqueFangsong-Regular.ttf")
    from fontTools.ttLib import TTFont
    chars = collect_chars()
    with TTFont(sys.argv[1]) as font:
        if font["name"].getDebugName(6) != "ZhuqueFangsong-Regular":
            sys.exit("Expected ZhuqueFangsong-Regular.ttf")
        missing = {ch for ch in chars if 0x4E00 <= ord(ch) <= 0x9FFF and ord(ch) not in font.getBestCmap()}
        if missing:
            print("System fallback: " + "".join(sorted(missing)))
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(OUT_CHARS), exist_ok=True)
    with open(OUT_CHARS, "w", encoding="utf-8", newline="") as handle:
        handle.write(chars)
    print(f"[subset] charset: {len(chars)} chars ({sum(1 for c in chars if 0x4E00 <= ord(c) <= 0x9FFF)} CJK)")


    command = [
        sys.executable,
        "-m",
        "fontTools.subset",
        sys.argv[1],
        f"--text-file={OUT_CHARS}",
        "--flavor=woff2",
        f"--output-file={OUT_WOFF2}",
        "--layout-features=*",
        "--no-hinting",
        "--name-IDs=0,1,2,3,4,5,6,13,14",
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
