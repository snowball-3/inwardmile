import type { APIRoute } from "astro";

/**
 * 站点自己的 robots.txt 是唯一来源（Allow all search crawlers）。
 *
 * 注意：如果 Cloudflare 账号启用了 "AI Crawl Control / Managed robots.txt"，
 * 边缘节点会覆盖本文件（曾导致 Baiduspider / PetalBot / Bytespider 被整站
 * Disallow）。修复需在 Cloudflare 控制台关闭托管 robots 或修改其名单；
 * 部署后请用真实域名复核 /robots.txt 内容。
 */
const getRobotsTxt = (sitemapURL: URL) => `# Inward Mile
# Search crawlers are welcome. AI training crawlers follow the * group.
User-agent: *
Allow: /

# Search engines — keep explicitly allowed
User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: Baiduspider
Allow: /

User-agent: PetalBot
Allow: /

User-agent: Bytespider
Allow: /

Sitemap: ${sitemapURL.href}
`;

export const GET: APIRoute = ({ site }) => {
  const sitemapURL = new URL("sitemap-index.xml", site);
  return new Response(getRobotsTxt(sitemapURL), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
