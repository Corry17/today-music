import { z } from "zod";
import { cities, weatherSchema, type City, type Weather } from "./model";

const quantity = (unit: string) => z.object({ value: z.number(), unit: z.literal(unit) });
const metadata = z.object({ attributions: z.array(z.string().max(2000)).max(20) });
const currentSchema = z.object({
  metadata, condition: z.object({ text: z.string().max(100), code: z.string() }), temperature: quantity("°C"),
  wind: z.object({ speed: quantity("m/s") }).optional(), windGust: quantity("m/s").optional(),
  precipitation: z.object({ type: z.string() }).optional(), uvIndex: z.number().optional(),
});
const forecastSchema = z.object({ metadata, hours: z.array(z.object({ forecastTime: z.string(), precipitation: z.object({ probability: z.number().min(0).max(1) }) })).max(240) });
const alertsSchema = z.object({ metadata: metadata.extend({ zeroResult: z.boolean() }), alerts: z.array(z.object({ headline: z.string().max(300) })).max(30) });
const airSchema = z.object({ metadata, indexes: z.array(z.object({ code: z.string(), category: z.string(), level: z.string() })).max(20) });

type ResponseEntry = { data: unknown; fetchedAt: string; expiresAt: number };
const cache = new Map<string, ResponseEntry>();
const pending = new Map<string, Promise<ResponseEntry>>();
let requestsInWindow = 0;
let windowStart = 0;

export function weatherConfigured() {
  return /^[a-z0-9-]+\.qweatherapi\.com$/.test(process.env.QWEATHER_API_HOST ?? "") && Boolean(process.env.QWEATHER_API_KEY);
}

// URL 仅由受信任的和风主机、固定接口和内置城市表产生，用户不能传入主机或路径。
export function weatherUrl(host: string, kind: "current" | "hourly" | "alerts" | "air", city: City) {
  if (!/^[a-z0-9-]+\.qweatherapi\.com$/.test(host)) throw new Error("天气主机配置不合法");
  if (!cities.some((item) => item.id === city.id && item.lat === city.lat && item.lon === city.lon)) throw new Error("城市不受支持");
  const prefix = { current: "weather/v1/current", hourly: "weather/v1/hourly", alerts: "weatheralert/v1/current", air: "airquality/v1/current" }[kind];
  const url = new URL(`https://${host}/${prefix}/${city.lat.toFixed(2)}/${city.lon.toFixed(2)}`);
  url.searchParams.set("lang", "zh");
  if (kind === "hourly") url.searchParams.set("hours", "3");
  return url;
}

async function request(kind: "current" | "hourly" | "alerts" | "air", city: City, minutes: number): Promise<ResponseEntry> {
  const url = weatherUrl(process.env.QWEATHER_API_HOST ?? "", kind, city);
  const key = url.toString();
  const now = Date.now();
  const existing = cache.get(key);
  if (existing && existing.expiresAt > now) return existing;
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;
  if (now - windowStart >= 60_000) { windowStart = now; requestsInWindow = 0; }
  if (requestsInWindow >= 80) throw new Error("天气请求繁忙");
  requestsInWindow++;
  const task = (async () => {
    const response = await fetch(url, {
      headers: { "X-QW-Api-Key": process.env.QWEATHER_API_KEY ?? "" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("天气服务暂时不可用");
    const text = await response.text();
    if (text.length > 256_000) throw new Error("天气响应过大");
    const data: unknown = JSON.parse(text);
    const schema = { current: currentSchema, hourly: forecastSchema, alerts: alertsSchema, air: airSchema }[kind];
    if (!schema.safeParse(data).success) throw new Error("天气数据格式发生变化");
    const fetchedAt = new Date().toISOString();
    const entry = { data, fetchedAt, expiresAt: Date.now() + minutes * 60_000 };
    if (cache.size >= 64) cache.delete(cache.keys().next().value!);
    cache.set(key, entry);
    return entry;
  })();
  pending.set(key, task);
  try { return await task; } finally { pending.delete(key); }
}

export async function getWeather(city: City): Promise<Weather> {
  if (!weatherConfigured()) throw new Error("尚未配置天气服务");
  const results = await Promise.allSettled([
    request("current", city, 10), request("hourly", city, 30), request("alerts", city, 5), request("air", city, 10),
  ]);
  const values = results.map((result) => result.status === "fulfilled" ? result.value : null);
  const [current, forecast, alerts, air] = values;
  if (values.every((value) => !value)) throw new Error("暂时没有可用天气数据");
  const c = current ? currentSchema.parse(current.data) : null;
  const f = forecast ? forecastSchema.parse(forecast.data) : null;
  const a = alerts ? alertsSchema.parse(alerts.data) : null;
  const q = air ? airSchema.parse(air.data) : null;
  const hour = f?.hours.find((item) => Date.parse(item.forecastTime) >= Date.now() - 30 * 60_000);
  // 只接受当前城市适用且中文类别明确为优/良的指数，不跨标准比较 AQI 数值。
  const airIndex = q?.indexes.find((item) => item.code !== "qaqi");
  return weatherSchema.parse({
    cityId: city.id, timeZone: "Asia/Shanghai", fetchedAt: new Date().toISOString(),
    current: c && current ? {
      fetchedAt: current.fetchedAt, text: c.condition.text, code: c.condition.code, temperature: c.temperature.value,
      wind: c.wind?.speed.value ?? null, gust: c.windGust?.value ?? null, precipitationType: c.precipitation?.type ?? null, uv: c.uvIndex ?? null,
    } : null,
    forecast: hour && forecast ? { fetchedAt: forecast.fetchedAt, time: hour.forecastTime, rainProbability: hour.precipitation.probability } : null,
    alerts: a && alerts ? { fetchedAt: alerts.fetchedAt, knownClear: a.metadata.zeroResult === true && a.alerts.length === 0, headlines: a.alerts.map((item) => item.headline) } : null,
    air: airIndex && air ? { fetchedAt: air.fetchedAt, category: airIndex.category, acceptable: ["优", "良"].includes(airIndex.category) } : null,
    attributions: [...new Set([c, f, a, q].flatMap((item) => item?.metadata.attributions ?? []))],
  });
}
