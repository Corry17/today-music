"use client";

import { useEffect, useState } from "react";
import { weatherSchema, type Weather } from "@/lib/weather/model";

export function useWeather(cityId: string | null) {
  const [data, setData] = useState<Weather | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!cityId) return;
    let active = true;
    let controller: AbortController | null = null;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      controller?.abort();
      const currentController = new AbortController();
      controller = currentController;
      const { signal } = currentController;
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        currentController.abort();
      }, 10_000);
      setLoading(true);
      setMessage("");
      try {
        const response = await fetch(
          `/api/weather?city=${encodeURIComponent(cityId)}`,
          { cache: "no-store", signal },
        );
        if (!response.ok) {
          if (response.status === 503)
            throw new Error("天气服务尚未配置，暂时提供室内建议。");
          throw new Error("暂时没能取得天气，稍后可以重试。");
        }
        const result = weatherSchema.parse(await response.json());
        if (result.cityId !== cityId) throw new Error("天气城市不匹配");
        if (active && controller === currentController && !signal.aborted) {
          setData(result);
          setMessage("");
        }
      } catch (error) {
        if (
          active &&
          controller === currentController &&
          (!signal.aborted || timedOut)
        ) {
          setData(null);
          setMessage(
            timedOut
              ? "天气查询超时，已保留室内建议。"
              : error instanceof Error
                ? error.message
                : "天气暂不可用，已保留室内建议。",
          );
        }
      } finally {
        clearTimeout(timeout);
        if (active && controller === currentController) setLoading(false);
      }
    };
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = setInterval(() => {
      void load();
    }, 5 * 60_000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [cityId, retry]);

  return {
    data: cityId && data?.cityId === cityId ? data : null,
    message: cityId ? message : "",
    loading: Boolean(cityId) && loading,
    reload: () => setRetry((value) => value + 1),
  };
}
