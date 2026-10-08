import { z } from "zod";

export const moodSchema = z.enum([
  "happy",
  "calm",
  "low",
  "restless",
  "tired",
  "unsure",
  "quiet",
]);
export const styleSchema = z.enum([
  "gentle",
  "wistful",
  "bright",
  "minimal",
  "classic",
]);
export type Mood = z.infer<typeof moodSchema>;
export type QuoteStyle = z.infer<typeof styleSchema>;

export const moods: { id: Mood; label: string; title: string; hint: string }[] =
  [
    {
      id: "happy",
      label: "有点开心",
      title: "今天，有一点明亮",
      hint: "让小小的快乐多停留一会儿",
    },
    {
      id: "calm",
      label: "内心平静",
      title: "慢慢来，也很好",
      hint: "不赶路的时候，也在好好生活",
    },
    {
      id: "low",
      label: "有些低落",
      title: "今天，想被温柔以待",
      hint: "不需要立刻让自己好起来",
    },
    {
      id: "restless",
      label: "有点烦躁",
      title: "给心绪，留一点空白",
      hint: "暂时放下，也是一种选择",
    },
    {
      id: "tired",
      label: "有些疲惫",
      title: "今天，想慢一点",
      hint: "休息不需要一个特别的理由",
    },
    {
      id: "unsure",
      label: "说不清楚",
      title: "不命名，也是种心情",
      hint: "允许许多感受同时存在",
    },
    {
      id: "quiet",
      label: "不想被分析",
      title: "只听歌，不定义自己",
      hint: "你不需要被归类",
    },
  ];
export const styles: { id: QuoteStyle; label: string; description: string }[] =
  [
    { id: "gentle", label: "温柔", description: "像朋友轻轻说一句" },
    { id: "wistful", label: "伤感", description: "给心事一个安静的出口" },
    { id: "bright", label: "明亮", description: "收藏日常的小欢喜" },
    { id: "minimal", label: "克制", description: "简单一点，留些余地" },
    { id: "classic", label: "古诗文", description: "在古人的文字里歇一歇" },
  ];

export const quoteSchema = z.object({
  id: z.string().max(80),
  text: z.string().min(1).max(120),
  kind: z.enum(["original", "quotation"]),
  author: z.string().max(40).optional(),
  work: z.string().max(80).optional(),
  sourceUrl: z.string().url().optional(),
});
export type Quote = z.infer<typeof quoteSchema>;
export const cardSchema = z.object({
  version: z.literal(1),
  id: z.string().max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeZone: z.string().max(80),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  source: z.literal("self"),
  mood: moodSchema,
  style: styleSchema,
  quote: quoteSchema,
  seenQuoteIds: z.array(z.string().max(80)).max(100).default([]),
  revision: z.number().int().nonnegative().default(0),
  favorite: z.boolean(),
  doneActionId: z.string().max(80).nullable(),
});
export type DailyCard = z.infer<typeof cardSchema>;
export const preferencesSchema = z.object({
  style: styleSchema.default("gentle"),
  cityId: z.string().max(30).nullable().default(null),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaultPreferences: Preferences = {
  style: "gentle",
  cityId: null,
};

export function localDay(
  now = new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, timeZone };
}
export function dayKey(now = new Date(), timeZone?: string) {
  const day = localDay(now, timeZone);
  return `${day.date}|${day.timeZone}`;
}
export function makeCard(
  mood: Mood,
  style: QuoteStyle,
  quote: Quote,
  now = new Date(),
): DailyCard {
  return {
    version: 1,
    id: dayKey(now),
    ...localDay(now),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    source: "self",
    mood,
    style,
    quote,
    seenQuoteIds: [quote.id],
    revision: 0,
    favorite: false,
    doneActionId: null,
  };
}
