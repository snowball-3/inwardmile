"""Build per-page 朱雀仿宋 WOFF2 subsets from the site subset.

Why per-page: the single site subset is ~490 KB; on a slow connection that is
16–100+ seconds of background download and it starves images. A page renders
only a few hundred distinct CJK characters (typically 30–240 KB of WOFF2).

Usage (only needed when the rendered text changes):
    pnpm build                  # dist/ must reflect the current content
    python scripts/page-fonts.py
    pnpm build                  # ships the new fonts + src/data/page-fonts.json

Requires fonttools + brotli (python -m pip install fonttools brotli).
The font is switched on only after `load` (Layout.astro / html.zhuque-ready),
so first paint and the load event never wait for it.
"""
from collections import defaultdict
from hashlib import sha256
from html import unescape
from pathlib import Path
import json
import re

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "scripts/fonts/zhuque-fangsong-1212.woff2"
OUT = ROOT / "public/fonts"
DIST = ROOT / "dist"
MAP = ROOT / "src/data/page-fonts.json"
CJK = re.compile(r"[\u2000-\u206f\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]")


def visible_text(page: Path) -> str:
    body = page.read_text(encoding="utf8").split("</head>")[-1]
    body = re.sub(r"<(script|style)\b.*?</\1>|<!--.*?-->", "", body, flags=re.S)
    return unescape(re.sub(r"<[^>]+>", "", body))


def main() -> None:
    if not (DIST / "index.html").is_file():
        raise SystemExit("Run `pnpm build` first (dist/ is missing)")
    if not SITE.is_file():
        raise SystemExit(f"Missing source subset: {SITE}")
    OUT.mkdir(parents=True, exist_ok=True)

    pages: dict[str, tuple[str, int]] = {}
    charsets: dict[str, str] = {}
    for page in sorted(DIST.rglob("*.html")):
        rel = page.relative_to(DIST).as_posix()
        path = "/" if rel == "index.html" else "/" + rel.removesuffix("index.html")
        route = "/404.html" if path == "/404.html" else (path if path.endswith("/") else path + "/")
        chars = "".join(sorted(set(CJK.findall(visible_text(page)))))
        key = sha256(chars.encode("utf8")).hexdigest()[:12]
        pages[route] = (key, len(chars))
        charsets[key] = chars

    with TTFont(SITE, recalcTimestamp=False) as source:
        cmap = source.getBestCmap()
        missing = sorted({c for chars in charsets.values() for c in chars if ord(c) not in cmap and "\u3400" <= c <= "\u9fff"})
        if missing:
            raise SystemExit("Source subset misses characters; regenerate it from the original TTF first: " + "".join(missing))
        total = 0
        for key, chars in sorted(charsets.items()):
            with TTFont(SITE, recalcTimestamp=False) as font:
                sub = subset.Subsetter()
                sub.populate(text=chars)
                sub.subset(font)
                output = OUT / f"zhuque-{key}.woff2"
                font.save(output)
                size = output.stat().st_size
                total += size
                print(f"{key}  {len(chars):4d} chars  {size / 1024:6.1f} KB")
                if size > 280 * 1024:
                    print(f"WARNING: {output.name} is still large ({size / 1024:.0f} KB)")

    routes = {route: f"/fonts/zhuque-{key}.woff2" for route, (key, _) in pages.items()}
    MAP.parent.mkdir(parents=True, exist_ok=True)
    MAP.write_text(json.dumps(dict(sorted(routes.items())), indent=2, ensure_ascii=False) + "\n", encoding="utf8", newline="\n")
    keep = {f"zhuque-{key}.woff2" for key in charsets}
    for old in OUT.glob("zhuque-*.woff2"):
        if old.name not in keep:
            old.unlink()

    print(f"\nroutes: {len(routes)} pages -> {len(charsets)} fonts, {total / 1048576:.2f} MB total")
    print("largest:", ", ".join(f"{p.name}={p.stat().st_size // 1024}KB" for p in sorted(OUT.glob("zhuque-*.woff2"), key=lambda p: -p.stat().st_size)[:5]))
    for route in ("/", "/writing/", "/photos/", "/list-50/", "/about/"):
        if route in pages:
            key, n = pages[route]
            size = (OUT / f"zhuque-{key}.woff2").stat().st_size
            print(f"  {route:<12} {key} {n:4d} chars {size / 1024:5.1f} KB")


if __name__ == "__main__":
    main()
