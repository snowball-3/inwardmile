import { getCollection } from "astro:content";
import { getSortedPosts } from "@/utils/getSortedPosts";
export async function GET() {
  const targets: Record<string, string> = {};
  const add = (key: string, title: string) => {
    if (Object.hasOwn(targets, key))
      throw new Error("Duplicate interaction key " + key);
    targets[key] = title;
  };
  for (const post of getSortedPosts(await getCollection("posts")))
    add("post:" + post.id, post.data.title);
  for (const album of await getCollection("photos", ({ data }) => !data.draft))
    for (const photo of album.data.photos)
      add(
        "photo:" + photo.id,
        album.data.title + " · " + (photo.caption || photo.alt)
      );
  return Response.json(targets);
}
