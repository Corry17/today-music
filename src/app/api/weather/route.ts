import { cities } from "@/lib/weather/model";
import { getWeather, weatherConfigured } from "@/lib/weather/service";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("city");
  const city = cities.find((entry) => entry.id === id);
  if (!city) return Response.json({ code: "INVALID_CITY", message: "请选择支持的城市" }, { status: 400, headers });
  if (!weatherConfigured()) return Response.json({ code: "NOT_CONFIGURED", message: "天气服务尚未配置，暂时提供室内建议。" }, { status: 503, headers });
  try {
    return Response.json(await getWeather(city), { headers });
  } catch {
    return Response.json({ code: "UNAVAILABLE", message: "天气暂时无法获取，稍后可以重试。" }, { status: 502, headers });
  }
}
