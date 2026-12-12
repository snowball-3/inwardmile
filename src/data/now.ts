import painter from "@/assets/photos/published/2013/painter.jpg";
import clock from "@/assets/photos/published/2025/clock.jpg";

type Moment = {
  id: string;
  date: string;
  kind: "now" | "notes";
  text: string;
  place?: string;
  photo?: { src: ImageMetadata; alt: string };
  featured?: boolean;
};

// Keep stable anchors when adding entries. Older photographs only have a year.
export const moments: Moment[] = [
  {
    id: "now-2026-08-26",
    date: "2026-08-26",
    kind: "now",
    text: "正在以三天打鱼、两天晒网的节奏，翻译克努特·汉姆生的《回首幸福》（Look Back on Happiness）。",
  },
  {
    id: "now-2026-08-20",
    date: "2026-08-20",
    kind: "now",
    text: "正在整理 2013 年桂林的照片与第一批文章。",
  },
  {
    id: "clock",
    date: "2025",
    kind: "notes",
    text: "旅途中遇见的钟塔。",
    photo: { src: clock, alt: "蓝天下有两面钟盘的白色钟塔" },
  },
  {
    id: "guilin",
    date: "2013",
    place: "桂林",
    kind: "notes",
    text: "树荫下，老人在画画。",
    photo: { src: painter, alt: "桂林街边树荫下支起画板的老人" },
    featured: true,
  },
];
moments.sort((a, b) => b.date.localeCompare(a.date));
