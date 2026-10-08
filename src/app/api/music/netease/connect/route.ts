import { NextResponse } from "next/server";
import {
  buildAuthorizeUrl,
  createState,
  STATE_COOKIE,
  STATE_MAX_AGE_SECONDS,
} from "@/lib/music/auth";
import { neteaseConfigured } from "@/lib/music/openapi";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

// 未配置完成时明确拒绝，不跳转到任何第三方地址。
export async function GET() {
  if (!neteaseConfigured()) {
    return NextResponse.json(
      {
        code: "NOT_CONFIGURED",
        message: "网易云接入尚未配置完成，请补齐开放平台凭据。",
      },
      { status: 503, headers },
    );
  }
  try {
    const state = createState();
    const response = NextResponse.redirect(buildAuthorizeUrl(state));
    response.headers.set("Cache-Control", headers["Cache-Control"]);
    response.cookies.set(STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: STATE_MAX_AGE_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json(
      { code: "UNAVAILABLE", message: "暂时无法发起授权，请稍后重试。" },
      { status: 502, headers },
    );
  }
}
