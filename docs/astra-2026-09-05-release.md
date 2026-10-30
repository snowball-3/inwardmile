# Inward Mile reading and visual refinement

Published: 2026-09-05 17:17 Asia/Shanghai.

## Scope

- Use the owner's approved homepage introduction verbatim.
- Preserve the warm white, black and red palette, navigation, homepage photo dimensions (112px desktop / 96px mobile), and List 50 name and 9/50 count.
- Remove homepage article tags and repeated list icons; emphasize black titles, summaries and compact dates.
- Use Noto Sans SC for body text, retaining Google Sans Code for metadata and branding.
- Set article typography to 17px/30px on mobile and 18px/32px from 640px.
- Add one related article, RSS subscription and collapsed secondary sharing tools at article end.
- Add six chapter links to About; simplify wish status labels.
- Match cover alternative text to the actual cover photo.
- Add summaries to three posts; their Markdown bodies and deliberate line breaks are unchanged.

## Verification

- Astro check: 0 errors, 0 warnings, 0 hints; 29 pages built; 118 font files.
- ESLint passed for edited Astro components and pages.
- Wrangler deploy dry run passed.
- Six page types checked at 360, 390, 640, 768 and 1440px: no horizontal overflow.
- All six About anchors resolve; contact navigation works through Astro client routing.
- Secondary share controls hidden initially and visible after expansion; image generation downloads a valid poster, visually reviewed.
- Copy link action showed its successful status. The OS clipboard is shared, so no persistent clipboard-content assertion is recorded.
- Live homepage, article, About, List 50, Photos and RSS return HTTP 200. All four existing article short links return the expected 302 destinations.
- Live styles and DOM confirm approved introduction, 112px desktop photo, no homepage article tags, 18px desktop article body, related reading and collapsed sharing.
- Cloudflare analytics CORS errors were present in this browser before and after the changes; analytics delivery is not covered by this release verification.

## Deployment and recovery

Worker: inward-mile.

Previous version: `7407814b-1b80-4a50-9c34-0ef4f3ed4f68`.

Published version: `89dbc88c-8ed8-4943-9d91-62f1667f7cb3` (100% traffic).

Deployment: `d9fb0986-5d31-476d-92d1-0fc233b3b312`.

Cloudflare connector read access verified deployment state. Its deployment write returned authentication error 10000; authenticated official Wrangler completed the upload and traffic switch. Connector subsequently confirmed the live version at 100%.

Pre-edit copies of all 14 changed files are under `.wrangler/astra-20260905/before/`. They preserve existing uncommitted work; do not use a whole-repository reset to undo this release.

To restore the previous public version if requested, deploy `7407814b-1b80-4a50-9c34-0ef4f3ed4f68` at 100% with Wrangler versions deploy, then verify the public domain.
