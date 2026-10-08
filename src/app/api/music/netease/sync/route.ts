import { NextResponse } from "next/server";
import { analyzeMusic } from "@/lib/insight/analyze";
import { DEFAULT_LIMIT, fetchRecentTracks } from "@/lib/music/adapters/netease";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

// 同步只在服务端进行：歌曲列表与令牌都不会下发到浏览器，只返回分析结论与计数。
export async function POST() {
  const result = await fetchRecentTracks(DEFAULT_LIMIT);
  if (!result.ok)
    return NextResponse.json(
      { code: "SYNC_FAILED", message: result.reason },
      { status: 409, headers },
    );

  const analysis = analyzeMusic(result.tracks);
  return NextResponse.json(
    {
      ok: true,
      analysis,
      trackCount: result.tracks.length,
      labeledCount: analysis.labeled,
      samples: result.samples,
      refreshed: result.refreshed,
      note: "依据最近听过的歌曲，不代表今天的收听记录。",
    },
    { headers },
  );
}
