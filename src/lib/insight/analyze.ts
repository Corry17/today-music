import { z } from "zod";

export const atmosphereSchema = z.enum(["bright", "soothing", "wistful", "intense", "nostalgic"]);
export type Atmosphere = z.infer<typeof atmosphereSchema>;
const trackSchema = z.object({
  provider: z.enum(["netease", "qq", "apple"]),
  id: z.string().min(1).max(200),
  isrc: z.string().regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/).optional(),
  playedAt: z.string().datetime().optional(),
  atmosphere: atmosphereSchema.optional(),
  labelPermitted: z.boolean(),
});
export type MusicTrack = z.infer<typeof trackSchema>;

export function analyzeMusic(input: unknown, now = new Date()) {
  const result = z.array(trackSchema).max(500).safeParse(input);
  if (!result.success) return { atmosphere: "insufficient" as const, total: 0, labeled: 0, evidence: "歌曲数据格式不完整，暂不解读。" };
  const start = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const unique = new Map<string, MusicTrack>();
  for (const track of result.data) {
    if (track.playedAt && (Date.parse(track.playedAt) < start || Date.parse(track.playedAt) > now.getTime())) continue;
    const key = track.isrc ?? `${track.provider}:${track.id}`;
    const previous = unique.get(key);
    if (!previous) unique.set(key, track);
    else if (previous.atmosphere !== track.atmosphere) unique.set(key, { ...previous, atmosphere: undefined });
  }
  const tracks = [...unique.values()].slice(0, 50);
  const labeled = tracks.filter((track) => track.labelPermitted && track.atmosphere);
  const total = tracks.length;
  if (labeled.length < 5 || labeled.length / total < 0.6) {
    return { atmosphere: "insufficient" as const, total, labeled: labeled.length, evidence: "可用音乐线索还不够，不据此判断你的感受。" };
  }
  const counts = new Map<Atmosphere, number>();
  labeled.forEach((track) => counts.set(track.atmosphere!, (counts.get(track.atmosphere!) ?? 0) + 1));
  const [winner, count] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    atmosphere: count / labeled.length >= 0.6 ? winner : "mixed" as const,
    total, labeled: labeled.length,
    evidence: tracks.some((track) => !track.playedAt)
      ? "依据平台近期歌曲列表；缺少完整播放时间，不代表今天的收听记录。"
      : "依据最近 7 天内的不同曲目；音乐氛围并不等同于你的真实情绪。",
  };
}
