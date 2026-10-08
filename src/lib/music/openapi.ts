import { signParams } from "./sign";

// 官方固定地址与路径，均不接受来自请求方的主机或路径拼接。
export const OPENAPI_ORIGIN = "https://openapi.music.163.com";
export const AUTHORIZE_URL =
  "https://music.163.com/st/platform/oauth/authorize";

const TIMEOUT_MS = 10_000;
const MAX_RESPONSE_CHARS = 512_000;
// 未确认的接口路径集中在此，避免散落在业务代码里被误认为已核实。
export const pendingPaths = {
  // 待官方《获取用户accessToken》与《RSA加密》文档确认路径与参数细节。
  accessToken: "/openapi/user/oauth/access-token",
  refreshToken: "/openapi/user/oauth/refresh-token",
} as const;

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}
export function neteaseAppId(): string {
  return env("NETEASE_APP_ID");
}
export function neteasePrivateKey(): string {
  return env("NETEASE_PRIVATE_KEY");
}

// deviceType 与 os 由云音乐分配，必须线下确认后配置；缺失时视为尚未配置。
export function neteaseConfigured(): boolean {
  return Boolean(
    neteaseAppId() &&
    neteasePrivateKey() &&
    env("NETEASE_DEVICE_TYPE") &&
    env("NETEASE_DEVICE_OS") &&
    env("NETEASE_CLIENT_IP") &&
    env("MUSIC_REDIRECT_ORIGIN"),
  );
}

// 只暴露缺少的配置项名称，不暴露任何取值，便于界面提示而无需猜测。
export function neteaseMissingConfig(): string[] {
  const missing: string[] = [];
  if (!neteaseAppId()) missing.push("NETEASE_APP_ID");
  if (!neteasePrivateKey()) missing.push("NETEASE_PRIVATE_KEY");
  if (!env("NETEASE_DEVICE_TYPE")) missing.push("NETEASE_DEVICE_TYPE");
  if (!env("NETEASE_DEVICE_OS")) missing.push("NETEASE_DEVICE_OS");
  if (!env("NETEASE_CLIENT_IP")) missing.push("NETEASE_CLIENT_IP");
  if (!env("MUSIC_REDIRECT_ORIGIN")) missing.push("MUSIC_REDIRECT_ORIGIN");
  return missing;
}

function devicePayload(): string {
  return JSON.stringify({
    channel: env("NETEASE_CHANNEL") || "todaymusic",
    deviceId: env("NETEASE_DEVICE_ID") || "todaymusicweb01",
    deviceType: env("NETEASE_DEVICE_TYPE"),
    appVer: env("NETEASE_APP_VER") || "0.1",
    os: env("NETEASE_DEVICE_OS"),
    osVer: env("NETEASE_OS_VER") || "1.0.0",
    brand: env("NETEASE_BRAND") || "todaymusic",
    model: env("NETEASE_MODEL") || "web",
    clientIp: env("NETEASE_CLIENT_IP"),
  });
}

function ensureConfigured() {
  if (!neteaseConfigured())
    throw new Error("网易云接入尚未配置完成，请补齐开放平台凭据");
}

export type OpenApiResult =
  { ok: true; data: unknown } | { ok: false; reason: string };

// 所有请求由服务端发出：私钥只在服务端参与签名，浏览器不会拿到任何密钥或令牌。
export async function callNeteaseOpenApi(
  path: string,
  bizContent: Record<string, unknown>,
  options: { accessToken?: string; method?: "GET" | "POST" } = {},
): Promise<OpenApiResult> {
  let signed: string;
  try {
    ensureConfigured();
    signed = signParams(
      {
        appId: neteaseAppId(),
        signType: "RSA_SHA256",
        timestamp: Date.now(),
        encryptType: "server",
        device: devicePayload(),
        bizContent: JSON.stringify(bizContent),
        accessToken: options.accessToken,
      },
      neteasePrivateKey(),
    );
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "签名失败",
    };
  }

  const body = new URLSearchParams({
    appId: neteaseAppId(),
    signType: "RSA_SHA256",
    sign: signed,
    timestamp: String(Date.now()),
    encryptType: "server",
    device: devicePayload(),
    bizContent: JSON.stringify(bizContent),
  });
  if (options.accessToken) body.set("accessToken", options.accessToken);

  try {
    const response = await fetch(new URL(path, OPENAPI_ORIGIN), {
      method: options.method ?? "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok)
      return { ok: false, reason: `网易云接口返回 ${response.status}` };
    const text = await response.text();
    if (text.length > MAX_RESPONSE_CHARS)
      return { ok: false, reason: "网易云响应过大" };
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    // 不回传底层错误细节，避免把网络或证书信息暴露给浏览器。
    return { ok: false, reason: "暂时无法连接网易云，请稍后重试" };
  }
}
