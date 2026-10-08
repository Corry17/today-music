import { z } from "zod";
import type { MusicTrack } from "../../insight/analyze";
import { refreshAccessToken } from "../auth";
import { atmosphereFromTags } from "../atmosphere";
import { callNeteaseOpenApi, neteaseConfigured } from "../openapi";
import { readToken, tokenExpired } from "../tokens";

// 最近播放接口：无播放时间字段，只取用户指定的前若干条，语义为“最近听过”。
const RECORD_PATH = "/openapi/music/basic/song/play/record/list";
export const DEFAULT_LIMIT = 30;

// 只解析需要的元数据：播放地址、下载标记、音频校验值等字段一律不取。
const songSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(300).optional(),
  artistName: z.string().max(300).optional(),
  songTag: z.array(z.string().max(60)).max(30).optional(),
  visible: z.boolean().optional(),
});
const responseSchema = z.object({
  code: z.union([z.number(), z.string()]).optional(),
  data: z
    .object({
      songListVo: z.array(z.unknown()).max(500).optional(),
      records: z.array(z.unknown()).max(500).optional(),
    })
    .optional(),
});

// 曲风标签能否用于氛围解读，取决于平台是否授予该用途；未确认前一律按不允许处理。
export function labelPermitted(): boolean {
  return (
    (process.env.NETEASE_LABEL_PERMITTED ?? "").trim().toLowerCase() === "true"
  );
}
export function metadataDisplayPermitted(): boolean {
  return (
    (process.env.NETEASE_DISPLAY_METADATA ?? "").trim().toLowerCase() === "true"
  );
}

export type SyncSuccess = {
  tracks: MusicTrack[];
  samples: { name: string; artist?: string }[];
  refreshed: boolean;
};
export type SyncResult =
  ({ ok: true } & SyncSuccess) | { ok: false; reason: string };

export async function fetchRecentTracks(
  limit = DEFAULT_LIMIT,
): Promise<SyncResult> {
  if (!neteaseConfigured())
    return { ok: false, reason: "网易云接入尚未配置完成" };
  const bounded = Math.min(Math.max(Math.trunc(limit) || DEFAULT_LIMIT, 1), 50);

  let token = await readToken("netease");
  if (!token) return { ok: false, reason: "还没有连接网易云账号" };

  let refreshed = false;
  if (tokenExpired(token)) {
    if (!token.refreshToken)
      return { ok: false, reason: "登录状态已过期，请重新授权" };
    const renewed = await refreshAccessToken(token.refreshToken);
    if (!renewed.ok) return { ok: false, reason: renewed.reason };
    token = await readToken("netease");
    if (!token) return { ok: false, reason: "登录状态已过期，请重新授权" };
    refreshed = true;
  }

  const result = await callNeteaseOpenApi(
    RECORD_PATH,
    { limit: bounded },
    { accessToken: token.accessToken },
  );
  if (!result.ok) return { ok: false, reason: result.reason };
  const parsed = responseSchema.safeParse(result.data);
  if (!parsed.success)
    return { ok: false, reason: "网易云返回的数据格式发生变化" };
  const code =
    parsed.data.code === undefined
      ? 200
      : Number.parseInt(String(parsed.data.code), 10);
  if (code !== 200) return { ok: false, reason: "网易云未能返回最近播放列表" };

  const list = parsed.data.data?.songListVo ?? parsed.data.data?.records ?? [];
  const allowed = labelPermitted();
  const tracks: MusicTrack[] = [];
  const samples: { name: string; artist?: string }[] = [];
  for (const item of list.slice(0, bounded)) {
    const song = songSchema.safeParse(item);
    if (!song.success || song.data.visible === false) continue;
    tracks.push({
      provider: "netease",
      id: song.data.id,
      atmosphere: atmosphereFromTags(song.data.songTag ?? []),
      labelPermitted: allowed,
    });
    if (metadataDisplayPermitted() && song.data.name)
      samples.push({ name: song.data.name, artist: song.data.artistName });
  }
  return { ok: true, tracks, samples, refreshed };
}
