"use client";

import { useCallback, useEffect, useState } from "react";
import { z } from "zod";

const statusSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  color: z.string(),
  officialUrl: z.string(),
  configured: z.boolean(),
  connected: z.boolean(),
  canConnect: z.boolean(),
  canSync: z.boolean(),
  reason: z.string(),
  missingConfig: z.array(z.string()),
  permissions: z.object({
    readRecent: z.boolean(),
    analyze: z.boolean(),
    displayMetadata: z.boolean(),
    retainCard: z.boolean(),
    exportCard: z.boolean(),
  }),
});
const responseSchema = z.object({ providers: z.array(statusSchema) });
export type ProviderStatusView = z.infer<typeof statusSchema>;

export function useMusicStatus() {
  const [providers, setProviders] = useState<ProviderStatusView[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/music", { cache: "no-store" });
      if (!response.ok) throw new Error("状态获取失败");
      const parsed = responseSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("状态格式异常");
      setProviders(parsed.data.providers);
    } catch {
      setMessage("暂时无法获取连接状态。");
    } finally {
      setReady(true);
    }
  }, []);

  // 首次加载放到微任务里，避免在 effect 同步路径上直接触发状态更新。
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void refresh();
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  const sync = useCallback(
    async (id: string) => {
      setBusy(id);
      setSummary("");
      try {
        const response = await fetch(`/api/music/${id}/sync`, {
          method: "POST",
        });
        const body: unknown = await response.json().catch(() => null);
        const payload =
          body && typeof body === "object"
            ? (body as Record<string, unknown>)
            : {};
        if (!response.ok || payload.ok !== true) {
          setMessage(
            typeof payload.message === "string"
              ? payload.message
              : "同步没有成功，请稍后重试。",
          );
          return;
        }
        setMessage("");
        const count =
          typeof payload.trackCount === "number" ? payload.trackCount : 0;
        const labeled =
          typeof payload.labeledCount === "number" ? payload.labeledCount : 0;
        const analysis = payload.analysis as
          { atmosphere?: string } | undefined;
        setSummary(
          analysis?.atmosphere === "insufficient"
            ? `已读取 ${count} 首最近歌曲，可用音乐线索还不够，暂不解读。`
            : `已读取 ${count} 首最近歌曲，其中 ${labeled} 首带有可用的曲风信息。`,
        );
        await refresh();
      } catch {
        setMessage("同步没有成功，请稍后重试。");
      } finally {
        setBusy(null);
      }
    },
    [refresh],
  );

  const disconnect = useCallback(
    async (id: string) => {
      setBusy(id);
      setSummary("");
      try {
        const response = await fetch(`/api/music/${id}/disconnect`, {
          method: "POST",
        });
        const body: unknown = await response.json().catch(() => null);
        const payload =
          body && typeof body === "object"
            ? (body as Record<string, unknown>)
            : {};
        if (!response.ok) {
          setMessage("断开失败，请重试。");
          return;
        }
        setMessage("");
        setSummary(
          typeof payload.message === "string"
            ? payload.message
            : "已断开连接。",
        );
        await refresh();
      } catch {
        setMessage("断开失败，请重试。");
      } finally {
        setBusy(null);
      }
    },
    [refresh],
  );

  return {
    providers,
    ready,
    busy,
    message,
    summary,
    refresh,
    sync,
    disconnect,
  };
}
