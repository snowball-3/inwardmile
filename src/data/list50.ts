export type List50Status = "done" | "doing" | "planned";

export const list50: {
  title: string;
  subtitle: string;
  description: string;
  intro: string;
  updatedAt: string;
  items: Array<{ text: string; status: List50Status }>;
} = {
  title: "List 50",
  subtitle: "目前只想了一部分，想起来再补。",
  description: "一份还没写满的长期清单。",
  intro: "这里只列已经想清楚的。以后想起新的，再补进来。",
  updatedAt: "2026-08-22",
  items: [
    {
      text: "在量化研究与资本市场中，做出一点真正属于自己的成绩",
      status: "doing",
    },
    {
      text: "建立并持续维护自己的个人网站",
      status: "doing",
    },
    {
      text: "把老家的房子改造成湖边别墅，送给父母",
      status: "planned",
    },
    {
      text: "带着喜欢的人环中国自驾",
      status: "planned",
    },
    {
      text: "有自己的孩子",
      status: "planned",
    },
    {
      text: "修缮爷爷的坟墓",
      status: "planned",
    },
    {
      text: "建立一个完全开源的慈善基金会",
      status: "planned",
    },
    {
      text: "写一本关于人生成长的书",
      status: "planned",
    },
    {
      text: "把老家建设成美丽乡村的典范",
      status: "planned",
    },
  ],
};
