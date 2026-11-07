import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getSortedPosts } from "@/utils/getSortedPosts";
import { getPostUrl } from "@/utils/getPostPaths";
import config from "@/config";

export async function GET() {
  const posts = getSortedPosts(await getCollection("posts"));
  const latestPost = posts[0];
  const lastBuildDate = latestPost
    ? new Date(latestPost.data.modDatetime ?? latestPost.data.pubDatetime)
    : new Date();

  return rss({
    title: config.site.title,
    description: config.site.description,
    site: config.site.url,
    customData: [
      `<language>${config.site.lang}</language>`,
      `<lastBuildDate>${lastBuildDate.toUTCString()}</lastBuildDate>`,
      "<generator>Astro</generator>",
    ].join(""),
    items: posts.map(({ data, id, filePath }) => ({
      link: getPostUrl(id, filePath, config.site.lang),
      title: data.title,
      description: data.description,
      pubDate: new Date(data.modDatetime ?? data.pubDatetime),
      categories: data.tags,
    })),
  });
}
