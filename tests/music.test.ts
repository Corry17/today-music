import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeMusic } from "@/lib/insight/analyze";
import { fetchRecentTracks } from "@/lib/music/adapters/netease";
import { atmosphereFromTags } from "@/lib/music/atmosphere";
import {
  buildAuthorizeUrl,
  callbackUrl,
  createState,
  stateMatches,
  validState,
} from "@/lib/music/auth";
import { neteaseConfigured } from "@/lib/music/openapi";
import {
  buildSignContent,
  normalizePrivateKey,
  safeEqual,
  signParams,
  signWithPrivateKey,
} from "@/lib/music/sign";
import {
  readToken,
  removeToken,
  saveToken,
  tokenExpired,
  tokenStorageReady,
} from "@/lib/music/tokens";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const privatePem = privateKey
  .export({ type: "pkcs8", format: "pem" })
  .toString();

function configureNetease() {
  vi.stubEnv("NETEASE_APP_ID", "testappid");
  vi.stubEnv("NETEASE_PRIVATE_KEY", privatePem);
  vi.stubEnv("NETEASE_DEVICE_TYPE", "openapi");
  vi.stubEnv("NETEASE_DEVICE_OS", "openapi");
  vi.stubEnv("NETEASE_CLIENT_IP", "203.0.113.7");
  vi.stubEnv("MUSIC_REDIRECT_ORIGIN", "https://example.test");
  vi.stubEnv(
    "MUSIC_TOKEN_SECRET",
    Buffer.from("0123456789abcdef0123456789abcdef").toString("base64"),
  );
}

beforeEach(async () => {
  await removeToken("netease");
});
afterEach(async () => {
  await removeToken("netease");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("开放平台签名", () => {
  it("按参数名升序拼接并排除 sign 与空值", () => {
    expect(
      buildSignContent({
        bizContent: "{}",
        appId: "a",
        sign: "ignored",
        empty: "",
      }),
    ).toBe("appId=a&bizContent={}");
  });
  it("同一内容签名稳定且可用公钥验证", () => {
    const content = "appId=a&timestamp=1";
    const first = signParams({ appId: "a", timestamp: 1 }, privatePem);
    expect(signParams({ appId: "a", timestamp: 1 }, privatePem)).toBe(first);
    const verifier = createVerify("RSA-SHA256").update(content, "utf8");
    expect(
      verifier.verify(
        publicKey.export({ type: "spki", format: "pem" }).toString(),
        Buffer.from(first, "base64"),
      ),
    ).toBe(true);
  });
  it("环境变量中的字面量换行会被还原", () => {
    expect(normalizePrivateKey("line1\\nline2")).toBe("line1\nline2");
  });
  it("控制台直接给出的 base64 私钥会被补成 PEM 并可完成签名验签", () => {
    const base64 = privateKey
      .export({ type: "pkcs8", format: "der" })
      .toString("base64");
    const normalized = normalizePrivateKey(base64);
    expect(normalized.startsWith("-----BEGIN PRIVATE KEY-----")).toBe(true);
    expect(normalized.endsWith("-----END PRIVATE KEY-----")).toBe(true);
    const signature = signWithPrivateKey("probe", base64);
    const verifier = createVerify("RSA-SHA256").update("probe", "utf8");
    expect(
      verifier.verify(
        publicKey.export({ type: "spki", format: "pem" }).toString(),
        Buffer.from(signature, "base64"),
      ),
    ).toBe(true);
  });
  it("私钥为空或格式非法时拒绝签名", () => {
    expect(() => signWithPrivateKey("probe", "")).toThrow();
    expect(() => signWithPrivateKey("probe", "not-a-key")).toThrow();
  });
  it("等长比较拒绝不同长度与空值", () => {
    expect(safeEqual("abcd", "abcd")).toBe(true);
    expect(safeEqual("abcd", "abce")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(false);
  });
});

describe("曲风到氛围的保守映射", () => {
  it("唯一指向时输出氛围", () => {
    expect(atmosphereFromTags(["华语", "轻音乐"])).toBe("soothing");
    expect(atmosphereFromTags(["电子舞曲"])).toBe("intense");
  });
  it("指向冲突或标签过于宽泛时不判断", () => {
    expect(atmosphereFromTags(["轻音乐", "金属"])).toBeUndefined();
    expect(atmosphereFromTags(["流行", "韩国流行"])).toBeUndefined();
    expect(atmosphereFromTags([])).toBeUndefined();
  });
});

describe("授权流程", () => {
  it("state 为 30 字符内的数字字母", () => {
    const state = createState();
    expect(state).toMatch(/^[0-9a-zA-Z]{16,30}$/);
    expect(validState(state)).toBe(true);
    expect(validState("短")).toBe(false);
    expect(validState("a".repeat(31))).toBe(false);
    expect(validState("state=with;special+chars")).toBe(false);
  });
  it("回调必须与 cookie 中的 state 完全一致", () => {
    const state = createState();
    expect(stateMatches(state, state)).toBe(true);
    expect(stateMatches(state, "0".repeat(state.length))).toBe(false);
    expect(stateMatches(undefined, state)).toBe(false);
    expect(stateMatches(state, null)).toBe(false);
    expect(stateMatches(state, state.slice(1))).toBe(false);
  });
  it("未配置凭据时不生成授权地址", () => {
    expect(neteaseConfigured()).toBe(false);
    expect(() => buildAuthorizeUrl("1234567890abcdef")).toThrow();
  });
  it("授权地址使用 web 端类型与登记的固定回调地址", () => {
    configureNetease();
    expect(neteaseConfigured()).toBe(true);
    expect(callbackUrl()).toBe(
      "https://example.test/api/music/netease/callback",
    );
    const url = new URL(buildAuthorizeUrl("1234567890abcdef"));
    expect(url.origin + url.pathname).toBe(
      "https://music.163.com/st/platform/oauth/authorize",
    );
    expect(url.searchParams.get("clientType")).toBe("web");
    expect(url.searchParams.get("clientId")).toBe("testappid");
    expect(url.searchParams.get("redirectUrl")).toBe(
      "https://example.test/api/music/netease/callback",
    );
  });
  it("回调地址必须是公网 https", () => {
    vi.stubEnv("MUSIC_REDIRECT_ORIGIN", "http://example.test");
    expect(() => callbackUrl()).toThrow();
    vi.stubEnv("MUSIC_REDIRECT_ORIGIN", "https://example.test/");
    expect(callbackUrl()).toBe(
      "https://example.test/api/music/netease/callback",
    );
  });
});

describe("令牌加密托管", () => {
  it("缺少密钥时拒绝保存", async () => {
    expect(tokenStorageReady()).toBe(false);
    await expect(
      saveToken("netease", {
        accessToken: "x".repeat(512),
        obtainedAt: new Date().toISOString(),
      }),
    ).rejects.toThrow();
  });
  it("密钥正确时往返一致，删除后不再可读", async () => {
    configureNetease();
    const token = {
      accessToken: "a".repeat(512),
      refreshToken: "b".repeat(64),
      obtainedAt: new Date().toISOString(),
    };
    await saveToken("netease", token);
    expect(await readToken("netease")).toMatchObject(token);
    await removeToken("netease");
    expect(await readToken("netease")).toBeNull();
  });
  it("过期判定以 expiresAt 为准", () => {
    const base = { accessToken: "x", obtainedAt: new Date().toISOString() };
    expect(tokenExpired(base)).toBe(false);
    expect(
      tokenExpired({
        ...base,
        expiresAt: new Date(Date.now() - 1000).toISOString(),
      }),
    ).toBe(true);
    expect(
      tokenExpired({
        ...base,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).toBe(false);
  });
});

describe("最近播放适配器", () => {
  it("未配置或未授权时明确失败，不发起请求", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    expect(await fetchRecentTracks()).toMatchObject({
      ok: false,
      reason: "网易云接入尚未配置完成",
    });
    configureNetease();
    expect(await fetchRecentTracks()).toMatchObject({
      ok: false,
      reason: "还没有连接网易云账号",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("归一化只保留必要字段，过滤无版权歌曲，并按许可决定标签用途", async () => {
    configureNetease();
    vi.stubEnv("NETEASE_LABEL_PERMITTED", "true");
    await saveToken("netease", {
      accessToken: "t".repeat(512),
      obtainedAt: new Date().toISOString(),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              code: 200,
              data: {
                songListVo: [
                  {
                    id: "A1",
                    name: "歌一",
                    artistName: "歌手",
                    songTag: ["轻音乐"],
                    visible: true,
                    playUrl: "http://x/1.mp3",
                    songMd5: "deadbeef",
                  },
                  { id: "A2", name: "歌二", songTag: ["流行"], visible: true },
                  {
                    id: "A3",
                    name: "已下架",
                    songTag: ["金属"],
                    visible: false,
                  },
                ],
              },
            }),
            { status: 200 },
          ),
      ),
    );
    const result = await fetchRecentTracks(10);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.tracks).toHaveLength(2);
    expect(result.tracks[0]).toEqual({
      provider: "netease",
      id: "A1",
      atmosphere: "soothing",
      labelPermitted: true,
    });
    expect(result.tracks[0]).not.toHaveProperty("playUrl");
    expect(result.tracks[0]).not.toHaveProperty("songMd5");
    expect(result.tracks[1].atmosphere).toBeUndefined();
    expect(result.samples).toEqual([]);
  });
  it("未获得标签许可时，分析不会给出氛围结论", async () => {
    configureNetease();
    await saveToken("netease", {
      accessToken: "t".repeat(512),
      obtainedAt: new Date().toISOString(),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              code: 200,
              data: {
                songListVo: Array.from({ length: 10 }, (_, i) => ({
                  id: `B${i}`,
                  songTag: ["轻音乐"],
                  visible: true,
                })),
              },
            }),
            { status: 200 },
          ),
      ),
    );
    const result = await fetchRecentTracks(10);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.tracks.every((track) => track.labelPermitted === false)).toBe(
      true,
    );
    expect(analyzeMusic(result.tracks).atmosphere).toBe("insufficient");
  });
  it("接口返回异常状态或格式变化时明确失败", async () => {
    configureNetease();
    await saveToken("netease", {
      accessToken: "t".repeat(512),
      obtainedAt: new Date().toISOString(),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: 10007 }), { status: 200 }),
      ),
    );
    expect(await fetchRecentTracks()).toMatchObject({
      ok: false,
      reason: "网易云未能返回最近播放列表",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not-json", { status: 200 })),
    );
    expect(await fetchRecentTracks()).toMatchObject({ ok: false });
  });
});
