"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  defaultPreferences,
  type DailyCard,
  type Preferences,
} from "@/lib/domain";
import {
  clearLocal,
  loadLocal,
  retainedCards,
  saveCard,
  savePreferences,
  type SaveCardOptions,
} from "@/lib/storage/local";

export function useJournal() {
  const [cards, setCards] = useState<DailyCard[]>([]);
  const [preferences, setPreferences] =
    useState<Preferences>(defaultPreferences);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  const lock = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const requestVersion = useRef(0);
  const [resetVersion, setResetVersion] = useState(0);
  const refreshRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (lock.current) return;
      const version = ++requestVersion.current;
      setNow(new Date());
      try {
        const data = await loadLocal();
        if (active && !lock.current && version === requestVersion.current) {
          setCards(data.cards);
          setPreferences(data.preferences);
        }
      } catch {
        if (active)
          setWarning("本机存储暂不可用；请允许此网站保存数据后重试。");
      } finally {
        if (active) {
          setNow(new Date());
          setReady(true);
        }
      }
    };
    refreshRef.current = refresh;
    void refresh();
    let midnight: ReturnType<typeof setTimeout>;
    const scheduleMidnight = () => {
      const current = new Date();
      const next = new Date(current);
      next.setHours(24, 0, 0, 0);
      midnight = setTimeout(
        () => {
          setNow(new Date());
          void refresh();
          scheduleMidnight();
        },
        next.getTime() - current.getTime() + 50,
      );
    };
    scheduleMidnight();
    const tick = setInterval(() => {
      setNow(new Date());
      void refresh();
    }, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("today-music-local-changes");
      channel.current.onmessage = (event) => {
        requestVersion.current++;
        if (event.data === "cleared") setResetVersion((value) => value + 1);
        void refresh();
      };
    }
    return () => {
      active = false;
      clearInterval(tick);
      clearTimeout(midnight);
      document.removeEventListener("visibilitychange", onVisible);
      channel.current?.close();
    };
  }, []);

  const mutate = useCallback(
    async (operation: () => Promise<void>, event = "changed") => {
      if (lock.current) return false;
      lock.current = true;
      requestVersion.current++;
      setBusy(true);
      try {
        await operation();
        setWarning("");
        channel.current?.postMessage(event);
        return true;
      } catch (error) {
        setWarning(error instanceof Error ? error.message : "保存失败，请重试");
        return false;
      } finally {
        lock.current = false;
        setBusy(false);
        void refreshRef.current();
      }
    },
    [],
  );

  const upsert = (card: DailyCard, options: SaveCardOptions = {}) =>
    mutate(async () => {
      const current = cards.find((entry) => entry.id === card.id);
      const saved = await saveCard(card, {
        expectedRevision: current?.revision ?? null,
        ...options,
      });
      setCards((previous) =>
        retainedCards([
          saved,
          ...previous.filter((entry) => entry.id !== saved.id),
        ]),
      );
      if (options.preferences) setPreferences(options.preferences);
      setNow(new Date());
    });
  const updatePreferences = (next: Preferences) =>
    mutate(async () => {
      await savePreferences(next);
      setPreferences(next);
    });
  const clear = () =>
    mutate(async () => {
      await clearLocal();
      setCards([]);
      setPreferences(defaultPreferences);
      setNow(new Date());
      setResetVersion((value) => value + 1);
    }, "cleared");
  return {
    cards,
    preferences,
    ready,
    busy,
    warning,
    now,
    resetVersion,
    upsert,
    updatePreferences,
    clear,
    refresh: () => refreshRef.current(),
  };
}
