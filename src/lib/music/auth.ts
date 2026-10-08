import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  AUTHORIZE_URL,
  callNeteaseOpenApi,
  neteaseAppId,
  neteaseConfigured,
  pendingPaths,
} from "./openapi";
import { safeEqual } from "./sign";
import { saveToken, type MusicToken } from "./tokens";

export const STATE_COOKIE = "tm_ncm_state";
export const STATE_MAX_AGE_SECONDS = 600;

// 授权页要求 state 为 30 字符内的数字或字母，使用 CSPRNG 生成 24 个十六进制字符。
export function createState(): string {
  return randomBytes(12).toString("hex");
}

export function validState(value: string): boolean {
  return /^[0-9a-zA-Z]{16,30}$/.test(value);
}

export function redirectOrigin(): string {
  const configured = (process.env.MUSIC_REDIRECT_ORIGIN ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(configured))
    throw new Error("回调地址必须配置为公网 https 地址");
  return configured;
}

export function callbackUrl(): string {
  return `${redirectOrigin()}/api/music/netease/callback`;
}

export function buildAuthorizeUrl(state: string): string {
  if (!neteaseConfigured()) throw new Error("网易云接入尚未配置完成");
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("clientId", neteaseAppId());
  url.searchParams.set("state", state);
  url.searchParams.set("clientType", "web");
  url.searchParams.set("redirectUrl", callbackUrl());
  return url.toString();
}

const tokenResponse = z.object({
  code: z.union([z.number(), z.string()]),
  data: z
    .object({
      accessToken: z.string().min(1).max(4096),
      refreshToken: z.string().min(1).max(4096).optional(),
      unionId: z.string().max(200).optional(),
      expiresIn: z.union([z.number(), z.string()]).optional(),
    })
    .optional(),
});

function codeOf(value: z.infer<typeof tokenResponse>["code"]): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : -1;
}

function expiryFrom(expiresIn: unknown, now: Date): string | undefined {
  const seconds =
    typeof expiresIn === "number"
      ? expiresIn
      : Number.parseInt(String(expiresIn ?? ""), 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return new Date(
    now.getTime() + Math.min(seconds, 30 * 24 * 3600) * 1000,
  ).toISOString();
}

export async function exchangeCode(
  code: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!code || code.length > 512 || !/^[A-Za-z0-9._~-]+$/.test(code))
    return { ok: false, reason: "授权码格式不正确" };
  // 换令牌接口的业务参数名为 grantCode（依据官方错误码“400 grantCode参数错误”），
  // 其取值就是授权页回跳地址上带回的 code。
  const result = await callNeteaseOpenApi(
    pendingPaths.accessToken,
    { grantCode: code },
    { method: "POST" },
  );
  if (!result.ok) return { ok: false, reason: result.reason };
  const parsed = tokenResponse.safeParse(result.data);
  if (!parsed.success)
    return { ok: false, reason: "网易云返回的授权信息不完整" };
  if (codeOf(parsed.data.code) !== 200 || !parsed.data.data)
    return { ok: false, reason: "授权码校验未通过，请重新授权" };
  const now = new Date();
  const token: MusicToken = {
    accessToken: parsed.data.data.accessToken,
    refreshToken: parsed.data.data.refreshToken,
    unionId: parsed.data.data.unionId,
    obtainedAt: now.toISOString(),
    expiresAt: expiryFrom(parsed.data.data.expiresIn, now),
  };
  await saveToken("netease", token);
  return { ok: true };
}

export async function refreshAccessToken(
  refreshToken: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const result = await callNeteaseOpenApi(
    pendingPaths.refreshToken,
    { refreshToken },
    { method: "POST" },
  );
  if (!result.ok) return { ok: false, reason: result.reason };
  const parsed = tokenResponse.safeParse(result.data);
  if (!parsed.success || codeOf(parsed.data.code) !== 200 || !parsed.data.data)
    return { ok: false, reason: "登录状态已失效，请重新授权" };
  const now = new Date();
  await saveToken("netease", {
    accessToken: parsed.data.data.accessToken,
    refreshToken: parsed.data.data.refreshToken ?? refreshToken,
    unionId: parsed.data.data.unionId,
    obtainedAt: now.toISOString(),
    expiresAt: expiryFrom(parsed.data.data.expiresIn, now),
  });
  return { ok: true };
}

// 回调只接受官方带回的参数：state 与 cookie 中保存的值做等长比较，防止伪造回调。
export function stateMatches(
  cookieState: string | undefined,
  returnedState: string | null,
): boolean {
  if (!cookieState || !returnedState || !validState(returnedState))
    return false;
  return safeEqual(cookieState, returnedState);
}
