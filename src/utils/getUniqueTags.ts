import type { CollectionEntry } from "astro:content";
import { slugifyStr } from "./slugify";

export type TagInfo = {
  tag: string;
  tagName: string;
  count: number;
};

export function getUniqueTags(posts: CollectionEntry<"posts">[]): TagInfo[] {
  const tagMap = new Map<string, TagInfo>();

  for (const post of posts) {
    for (const tagName of post.data.tags) {
      const trimmedTag = tagName.trim();
      if (!trimmedTag) continue;

      const tag = slugifyStr(trimmedTag);
      const existing = tagMap.get(tag);
      tagMap.set(tag, {
        tag,
        tagName: existing?.tagName ?? trimmedTag,
        count: (existing?.count ?? 0) + 1,
      });
    }
  }

  return [...tagMap.values()].sort((a, b) =>
    a.tagName.localeCompare(b.tagName, "zh-CN")
  );
}
