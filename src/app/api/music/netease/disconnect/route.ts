import { NextResponse } from "next/server";
import { removeToken } from "@/lib/music/tokens";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

// 断开只清理本服务端保存的令牌，不做任何对外请求；平台侧的授权撤销以官方说明为准。
export async function POST() {
  await removeToken("netease");
  return NextResponse.json(
    { ok: true, message: "已断开网易云连接，本机保存的令牌已清除。" },
    { headers },
  );
}
