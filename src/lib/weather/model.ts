import { z } from "zod";

export const cities = [
  { id: "hangzhou", name: "杭州", lat: 30.27, lon: 120.15 },
  { id: "shanghai", name: "上海", lat: 31.23, lon: 121.47 },
  { id: "beijing", name: "北京", lat: 39.90, lon: 116.41 },
  { id: "shenzhen", name: "深圳", lat: 22.54, lon: 114.06 },
  { id: "guangzhou", name: "广州", lat: 23.13, lon: 113.26 },
  { id: "chengdu", name: "成都", lat: 30.57, lon: 104.07 },
  { id: "nanjing", name: "南京", lat: 32.06, lon: 118.80 },
  { id: "suzhou", name: "苏州", lat: 31.30, lon: 120.59 },
  { id: "wuhan", name: "武汉", lat: 30.59, lon: 114.31 },
  { id: "chongqing", name: "重庆", lat: 29.56, lon: 106.55 },
  { id: "xian", name: "西安", lat: 34.34, lon: 108.94 },
  { id: "changsha", name: "长沙", lat: 28.23, lon: 112.94 },
  { id: "xiamen", name: "厦门", lat: 24.48, lon: 118.09 },
  { id: "qingdao", name: "青岛", lat: 36.07, lon: 120.38 },
  { id: "tianjin", name: "天津", lat: 39.08, lon: 117.20 },
  { id: "kunming", name: "昆明", lat: 25.04, lon: 102.72 },
];
export type City = typeof cities[number];

export const weatherSchema = z.object({
  cityId: z.string(),
  timeZone: z.literal("Asia/Shanghai"),
  fetchedAt: z.string().datetime(),
  current: z.object({
    fetchedAt: z.string().datetime(), text: z.string().max(100), code: z.string(),
    temperature: z.number().min(-90).max(65), wind: z.number().min(0).nullable(),
    gust: z.number().min(0).nullable(), precipitationType: z.string().nullable(), uv: z.number().min(0).nullable(),
  }).nullable(),
  forecast: z.object({ fetchedAt: z.string().datetime(), time: z.string(), rainProbability: z.number().min(0).max(1) }).nullable(),
  alerts: z.object({ fetchedAt: z.string().datetime(), knownClear: z.boolean(), headlines: z.array(z.string().max(300)).max(30) }).nullable(),
  air: z.object({ fetchedAt: z.string().datetime(), category: z.string(), acceptable: z.boolean() }).nullable(),
  attributions: z.array(z.string().max(2000)).max(40),
});
export type Weather = z.infer<typeof weatherSchema>;

export function fresh(time: string, minutes: number, now: Date) {
  const age = now.getTime() - Date.parse(time);
  return Number.isFinite(age) && age >= 0 && age <= minutes * 60_000;
}

export function outdoorAllowed(weather: Weather | null, now = new Date()): boolean {
  if (!weather?.current || !weather.forecast || !weather.alerts || !weather.air) return false;
  const { current, forecast, alerts, air } = weather;
  if (!fresh(current.fetchedAt, 30, now) || !fresh(forecast.fetchedAt, 60, now) || !fresh(alerts.fetchedAt, 15, now) || !fresh(air.fetchedAt, 30, now)) return false;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: weather.timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
  const forecastOffset = Date.parse(forecast.time) - now.getTime();
  return hour >= 7 && hour < 21 && Number(current.code) >= 100 && Number(current.code) < 150
    && current.temperature >= 5 && current.temperature <= 30
    && current.wind !== null && current.wind < 8 && current.gust !== null && current.gust < 8
    && current.uv !== null && current.uv <= 5 && current.precipitationType === "none"
    && Number.isFinite(forecastOffset) && forecastOffset >= -30 * 60_000 && forecastOffset <= 90 * 60_000
    && forecast.rainProbability < 0.4 && alerts.knownClear && alerts.headlines.length === 0 && air.acceptable;
}
