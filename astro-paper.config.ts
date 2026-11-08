import { defineAstroPaperConfig } from "./src/types/config";

export default defineAstroPaperConfig({
  site: {
    url: "https://inwardmile.cn/",
    title: "Inward Mile",
    description: "记录思考、行走，以及一路上改变过我的事。",
    author: "Mile",
    profile: "https://inwardmile.cn/about/",
    lang: "zh-CN",
    timezone: "Asia/Shanghai",
    dir: "ltr",
  },
  posts: {
    perIndex: 4,
    scheduledPostMargin: 15 * 60 * 1000,
  },
  socials: [
    {
      name: "mail",
      url: "/about/#联系",
      linkTitle: "联系 Mile",
    },
    {
      name: "rss",
      url: "/rss.xml",
      linkTitle: "订阅 RSS",
    },
  ],
});
