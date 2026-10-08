import { NextResponse } from "next/server";
import { providerStatus } from "@/lib/music/status";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

// 静态路由优先于 /api/music/[provider]，网易云使用真实连接状态，其余平台沿用占位状态。
export async function GET() {
  const status = await providerStatus("netease");
  if (!status)
    return NextResponse.json(
      { code: "UNKNOWN_PROVIDER" },
      { status: 404, headers },
    );
  return NextResponse.json(status, { headers });
}
