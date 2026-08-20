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
  subtitle: "长期想做的事，慢慢想，慢慢补全。",
  description: "在慢慢整理的长期愿望清单。清单允许不完整。",
  intro:
    "这份清单不需要凑满 50 项，也不急着定稿。确认过的目标写在这里，没想清楚的先不写。",
  updatedAt: "2026-08-20",
  items: [
    {
      text: "建立并持续维护自己的个人网站",
      status: "doing",
    },
  ],
};
