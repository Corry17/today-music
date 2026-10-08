import type { Mood } from "../domain";
import { fresh, outdoorAllowed, type Weather } from "./model";

export type Advice = { id: string; title: string; detail: string; duration: string; icon: "cup" | "leaf" | "moon" | "pen" | "sun"; outdoor: boolean };
const indoor: Advice[] = [
  { id: "warm-water", title: "泡一杯温水，慢慢喝", detail: "把手机放在一旁，感受手心里的温度。不用着急做下一件事。", duration: "2 分钟", icon: "cup", outdoor: false },
  { id: "stretch", title: "放松一下肩膀", detail: "在室内轻轻活动肩颈，用舒服的姿势坐一会儿。不适时就停下来。", duration: "3 分钟", icon: "leaf", outdoor: false },
  { id: "small-note", title: "留一句话给自己", detail: "拿出纸笔，写下此刻最想对自己说的话。不用完整，也不用给别人看。", duration: "5 分钟", icon: "pen", outdoor: false },
  { id: "screen-break", title: "给眼睛一个小小的假期", detail: "暂时放下屏幕，看一看室内远处。让注意力从信息里慢慢回来。", duration: "2 分钟", icon: "moon", outdoor: false },
];
const outside: Advice = { id: "short-walk", title: "去附近，轻轻走一小段", detail: "如果身边的天气也合适，可以在熟悉的地方慢走。随时可以返回，不必走很远。", duration: "5 分钟", icon: "sun", outdoor: true };

export function getAdvice(mood: Mood | null, weather: Weather | null, index = 0, now = new Date()): Advice & { reason: string } {
  const canGoOutside = mood !== "tired" && outdoorAllowed(weather, now);
  const pool = canGoOutside ? [outside, ...indoor] : mood === "tired" ? [indoor[3], indoor[0], indoor[1]] : indoor;
  const selection = pool[((index % pool.length) + pool.length) % pool.length];
  let reason = "天气信息还不完整，先给你一个不依赖天气的小建议。";
  if (weather?.alerts && fresh(weather.alerts.fetchedAt, 15, now) && !weather.alerts.knownClear) reason = weather.alerts.headlines.length > 0
    ? "当地有预警信息，今天优先在室内照顾自己，并留意官方提醒。"
    : "预警信息尚不能确认，先选择室内活动，并留意官方提醒。";
  else if (weather?.current && fresh(weather.current.fetchedAt, 30, now)) {
    if (weather.current.precipitationType && !["none", "unknown"].includes(weather.current.precipitationType)) reason = "当地有降水，给你留一个室内的小选择。";
    else if (canGoOutside) reason = "城市天气目前较适宜；出门前仍请看看身边的实际情况。";
    else reason = "结合现有天气信息，今天先选一件室内就能做的小事。";
  }
  return { ...selection, reason };
}
