import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as weather } from "@/app/api/weather/route";
import { GET as music } from "@/app/api/music/[provider]/route";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
describe("接口降级与隐私", () => {
  it("未配置天气时返回明确错误，不向外发起请求", async () => {
    vi.stubEnv("QWEATHER_API_HOST", ""); vi.stubEnv("QWEATHER_API_KEY", "");
    const fetch = vi.spyOn(globalThis, "fetch");
    const response = await weather(new Request("https://example.test/api/weather?city=hangzhou"));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "NOT_CONFIGURED" });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("未知城市不能作为出站请求参数", async () => {
    const response = await weather(new Request("https://example.test/api/weather?city=http://127.0.0.1"));
    expect(response.status).toBe(400);
  });
  it("音乐接口不伪造授权或敏感令牌", async () => {
    const response = await music(new Request("https://example.test/api/music/netease"), { params: Promise.resolve({ provider: "netease" }) });
    const body = await response.json();
    expect(body.connected).toBe(false);
    expect(body.permissions.readRecent).toBe(false);
    expect(body).not.toHaveProperty("token");
    expect(response.headers.get("cache-control")).toContain("private");
  });
  it("未知平台返回 404", async () => {
    const response = await music(new Request("https://example.test/api/music/unknown"), { params: Promise.resolve({ provider: "unknown" }) });
    expect(response.status).toBe(404);
  });
});
