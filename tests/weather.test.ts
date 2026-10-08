import { describe, expect, it } from "vitest";
import { cities, fresh, outdoorAllowed, type Weather } from "@/lib/weather/model";
import { getAdvice } from "@/lib/weather/advice";
import { weatherUrl } from "@/lib/weather/service";

const now = new Date("2026-08-01T04:00:00Z");
function clearWeather(): Weather {
  const fetchedAt = now.toISOString();
  return {
    cityId: "hangzhou", timeZone: "Asia/Shanghai", fetchedAt,
    current: { fetchedAt, text: "晴", code: "100", temperature: 24, wind: 2, gust: 4, uv: 3, precipitationType: "none" },
    forecast: { fetchedAt, time: fetchedAt, rainProbability: 0.1 },
    alerts: { fetchedAt, knownClear: true, headlines: [] },
    air: { fetchedAt, category: "优", acceptable: true }, attributions: [],
  };
}

describe("安全优先的天气建议", () => {
  it("天气齐全且适宜才允许户外建议", () => { expect(outdoorAllowed(clearWeather(), now)).toBe(true); });
  it.each(["current", "forecast", "alerts", "air"] as const)("缺少 %s 时不允许户外建议", (key) => {
    expect(outdoorAllowed({ ...clearWeather(), [key]: null }, now)).toBe(false);
  });
  it("查询不到预警不等于无预警", () => {
    const weather = clearWeather();
    weather.alerts!.knownClear = false;
    expect(outdoorAllowed(weather, now)).toBe(false);
  });
  it.each(["2026-08-01T03:44:00Z", "2026-08-01T05:00:00Z"])("过期或未来的预警查询时间 %s 不可信", (fetchedAt) => {
    const weather = clearWeather(); weather.alerts!.fetchedAt = fetchedAt;
    expect(outdoorAllowed(weather, now)).toBe(false);
  });
  it("危险天气、降水概率边界和空气质量差禁用户外建议", () => {
    const hot = clearWeather(); hot.current!.temperature = 31;
    const windy = clearWeather(); windy.current!.gust = 8;
    const rainy = clearWeather(); rainy.forecast!.rainProbability = 0.4;
    const dirty = clearWeather(); dirty.air!.acceptable = false;
    [hot, windy, rainy, dirty].forEach((weather) => expect(outdoorAllowed(weather, now)).toBe(false));
  });
  it("深夜不因为旧的晴天天气输出户外建议", () => {
    expect(outdoorAllowed(clearWeather(), new Date("2026-08-01T16:00:00Z"))).toBe(false);
  });
  it("没有天气时，反复换建议仍全部是室内", () => {
    for (let i = 0; i < 20; i++) expect(getAdvice("low", null, i, now).outdoor).toBe(false);
  });
  it("自述疲惫时，即使天气好也保持低负担室内建议", () => {
    for (let i = 0; i < 10; i++) expect(getAdvice("tired", clearWeather(), i, now).outdoor).toBe(false);
  });
  it("非法时间不会被当成新数据", () => { expect(fresh("invalid", 30, now)).toBe(false); });
});

describe("天气请求地址边界", () => {
  it.each(["127.0.0.1", "localhost", "qweatherapi.com.evil.test", "example.qweatherapi.com/path", "example.qweatherapi.com:443", "user@example.qweatherapi.com"])("拒绝非固定天气主机 %s", (host) => {
    expect(() => weatherUrl(host, "current", cities[0])).toThrow();
  });
  it("仅允许内置城市与固定接口", () => {
    expect(weatherUrl("example.qweatherapi.com", "current", cities[0]).pathname).toBe("/weather/v1/current/30.27/120.15");
    expect(() => weatherUrl("example.qweatherapi.com", "current", { ...cities[0], lat: 0 })).toThrow();
    expect(weatherUrl("example.qweatherapi.com", "hourly", cities[0]).searchParams.get("hours")).toBe("3");
  });
});
