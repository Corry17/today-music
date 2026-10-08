import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  exchangeCode,
  redirectOrigin,
  STATE_COOKIE,
  stateMatches,
} from "@/lib/music/auth";

export const dynamic = "force-dynamic";

// 回跳目标只由服务端配置的地址决定，不接受请求参数里的任何跳转地址。
function backTo(outcome: "connected" | "denied" | "invalid" | "unavailable") {
  const target = new URL("/", redirectOrigin());
  target.searchParams.set("music", outcome);
  return target;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const store = await cookies();
  const cookieState = store.get(STATE_COOKIE)?.value;

  // state 必须与本次授权前写入的 HttpOnly cookie 完全一致，防止伪造回调。
  if (!stateMatches(cookieState, state)) {
    const response = NextResponse.redirect(backTo("invalid"));
    response.cookies.delete(STATE_COOKIE);
    return response;
  }
  if (!code) {
    const response = NextResponse.redirect(backTo("denied"));
    response.cookies.delete(STATE_COOKIE);
    return response;
  }

  const outcome = await exchangeCode(code);
  const response = NextResponse.redirect(
    backTo(outcome.ok ? "connected" : "unavailable"),
  );
  response.cookies.delete(STATE_COOKIE);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}
