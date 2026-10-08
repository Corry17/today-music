"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CloudSun,
  Coffee,
  Heart,
  Headphones,
  Leaf,
  MapPin,
  Moon,
  Music2,
  PenLine,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  WifiOff,
  Share2,
  Copy,
} from "lucide-react";
import {
  dayKey,
  localDay,
  makeCard,
  moods,
  styles,
  type Mood,
  type Quote,
  type QuoteStyle,
} from "@/lib/domain";
import {
  pickQuote,
  quoteLibrary,
  rememberQuoteIds,
} from "@/lib/insight/quotes";
import { cities, fresh } from "@/lib/weather/model";
import { getAdvice } from "@/lib/weather/advice";
import { downloadCard, exportCard } from "@/lib/export-card";
import { QuietArtwork, WaveMark } from "./artwork";
import { Sheet } from "./sheet";
import { useJournal } from "./use-journal";
import { useMusicStatus } from "./use-music-status";
import { useWeather } from "./use-weather";

type Tab = "today" | "history" | "settings";
type Modal =
  | "mood"
  | "style"
  | "city"
  | "connections"
  | "privacy"
  | "delete"
  | "evidence"
  | "export"
  | "past"
  | "install"
  | null;
const moodIcons = {
  happy: Sun,
  calm: Leaf,
  low: CloudSun,
  restless: AudioLines,
  tired: Moon,
  unsure: Sparkles,
  quiet: Headphones,
};
const adviceIcons = {
  cup: Coffee,
  leaf: Leaf,
  moon: Moon,
  pen: PenLine,
  sun: Sun,
};

function QuoteCredit({ quote }: { quote: Quote }) {
  const reference = quoteLibrary.classic.find((entry) => entry.id === quote.id);
  if (quote.kind === "quotation" && reference)
    return (
      <a
        className="quote-credit"
        href={reference.sourceUrl}
        target="_blank"
        rel="noreferrer"
      >
        {quote.author} ·《{quote.work}》
        <span className="sr-only">（查看出处，在新窗口打开）</span>
      </a>
    );
  return <span className="quote-credit">今日听见 · 原创</span>;
}

export default function MusicJournal() {
  const journal = useJournal();
  const key = `${journal.now ? dayKey(journal.now) : "loading"}|${journal.resetVersion}`;
  return <JournalView key={key} journal={journal} />;
}

function JournalView({ journal }: { journal: ReturnType<typeof useJournal> }) {
  const { now, cards, preferences, ready, busy } = journal;
  const [tab, setTab] = useState<Tab>("today");
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState("");
  const [citySearch, setCitySearch] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [previewQuote, setPreviewQuote] = useState<{
    style: QuoteStyle;
    quote: Quote;
  } | null>(null);
  const [adviceIndex, setAdviceIndex] = useState(0);
  const [temporaryDone, setTemporaryDone] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportData, setExportData] = useState<{
    blob: Blob;
    url: string;
    date: string;
    text: string;
  } | null>(null);
  const [exportMessage, setExportMessage] = useState("");
  const seenQuotes = useRef<string[]>([]);
  const exportRequest = useRef(0);
  const [offline, setOffline] = useState(false);
  const weather = useWeather(preferences.cityId);
  const music = useMusicStatus();
  const refreshMusic = music.refresh;
  const connectedMusic = music.providers.filter(
    (entry) => entry.connected,
  ).length;
  const todayKey = now ? dayKey(now) : "";
  const card = cards.find((entry) => entry.id === todayKey);
  const selectedCard = cards.find((entry) => entry.id === selectedCardId);
  const currentStyle = card?.style ?? preferences.style;
  const quote =
    card?.quote ??
    (previewQuote?.style === currentStyle
      ? previewQuote.quote
      : quoteLibrary[currentStyle][0]);
  const currentMood = moods.find((entry) => entry.id === card?.mood);
  const city = cities.find((entry) => entry.id === preferences.cityId);
  const advice = getAdvice(
    card?.mood ?? null,
    weather.data,
    adviceIndex,
    now ?? new Date(0),
  );
  const AdviceIcon = adviceIcons[advice.icon];
  const done = (card ? card.doneActionId : temporaryDone) === advice.id;
  const weatherCurrent =
    now &&
    weather.data?.current &&
    fresh(weather.data.current.fetchedAt, 30, now)
      ? weather.data.current
      : null;
  const dateText = now
    ? new Intl.DateTimeFormat("zh-CN", {
        month: "long",
        day: "numeric",
        weekday: "long",
      }).format(now)
    : "给今天留一点时间";

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then((registration) => {
          const urls = performance
            .getEntriesByType("resource")
            .map((entry) => entry.name)
            .filter((name) => {
              const url = new URL(name);
              return (
                url.origin === location.origin &&
                url.pathname.startsWith("/_next/static/")
              );
            });
          registration.active?.postMessage({ type: "CACHE_STATIC", urls });
        })
        .catch(() => undefined);
    }
  }, []);
  useEffect(
    () => () => {
      if (exportData) URL.revokeObjectURL(exportData.url);
    },
    [exportData],
  );
  useEffect(
    () => () => {
      exportRequest.current++;
    },
    [],
  );

  // 授权回跳只读固定参数名，用完从地址栏清除，避免刷新时重复提示。
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("music");
    if (!outcome) return;
    const messages: Record<string, string> = {
      connected: "网易云已连接，可以同步最近听过的歌曲了。",
      denied: "你取消了授权，没有读取任何数据。",
      invalid: "授权校验没有通过，请重新尝试。",
      unavailable: "授权没有完成，请稍后重试。",
    };
    const text = messages[outcome] ?? "授权流程已结束。";
    queueMicrotask(() => setToast(text));
    void refreshMusic();
    params.delete("music");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`,
    );
  }, [refreshMusic]);

  function recentQuoteIds() {
    const cutoff = (now?.getTime() ?? 0) - 7 * 86400_000;
    return cards
      .filter((entry) => Date.parse(entry.createdAt) >= cutoff)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .flatMap((entry) => rememberQuoteIds(entry.seenQuoteIds, entry.quote.id));
  }
  async function chooseMood(mood: Mood) {
    const time = new Date();
    const next = makeCard(
      mood,
      currentStyle,
      pickQuote(currentStyle, mood, localDay(time).date, [
        ...recentQuoteIds(),
        ...seenQuotes.current,
        quote.id,
      ]),
      time,
    );
    if (card?.id === next.id) next.createdAt = card.createdAt;
    next.seenQuoteIds = rememberQuoteIds(
      card?.seenQuoteIds ?? [],
      quote.id,
      next.quote.id,
    );
    if (await journal.upsert(next, { todayOnly: true })) {
      seenQuotes.current = next.seenQuoteIds;
      setModal(null);
      setAdviceIndex(0);
      setToast("已记下此刻的感受，只留在这台设备里。");
    }
  }
  async function changeQuote(style = currentStyle, updatePreference = false) {
    if (todayKey !== dayKey()) {
      await journal.refresh();
      return false;
    }
    const trail = rememberQuoteIds(
      card?.seenQuoteIds ?? seenQuotes.current,
      quote.id,
    );
    const nextQuote = pickQuote(
      style,
      card?.mood ?? "unsure",
      now ? localDay(now).date : "today",
      [...recentQuoteIds(), ...trail],
    );
    const nextTrail = rememberQuoteIds(trail, nextQuote.id);
    const nextPreferences = { ...preferences, style };
    if (card) {
      if (
        !(await journal.upsert(
          {
            ...card,
            style,
            quote: nextQuote,
            seenQuoteIds: nextTrail,
            favorite: false,
            updatedAt: new Date().toISOString(),
          },
          {
            todayOnly: true,
            ...(updatePreference ? { preferences: nextPreferences } : {}),
          },
        ))
      )
        return false;
    } else {
      if (
        updatePreference &&
        !(await journal.updatePreferences(nextPreferences))
      )
        return false;
      setPreviewQuote({ style, quote: nextQuote });
    }
    seenQuotes.current = nextTrail;
    return true;
  }
  async function chooseStyle(style: QuoteStyle) {
    if (style === currentStyle && style === preferences.style) {
      setModal(null);
      return;
    }
    if (await changeQuote(style, true)) setModal(null);
  }
  async function chooseCity(cityId: string | null) {
    if (await journal.updatePreferences({ ...preferences, cityId })) {
      setModal(null);
      setCitySearch("");
      setAdviceIndex(0);
    }
  }
  async function toggleFavorite(target = card) {
    if (!target) {
      setModal("mood");
      return;
    }
    if (
      await journal.upsert(
        {
          ...target,
          favorite: !target.favorite,
          updatedAt: new Date().toISOString(),
        },
        { expectedRevision: target.revision },
      )
    )
      setToast(target.favorite ? "已取消收藏" : "已收进喜欢的句子");
  }
  async function saveImage(target = card) {
    const snapshot = target ?? { date: localDay(new Date()).date, quote };
    const request = ++exportRequest.current;
    setExporting(true);
    setExportMessage("");
    setExportData(null);
    setModal("export");
    try {
      const blob = await exportCard(snapshot);
      if (request !== exportRequest.current) return;
      const credit =
        snapshot.quote.kind === "quotation"
          ? `${snapshot.quote.author}《${snapshot.quote.work}》`
          : "今日听见 · 原创";
      setExportData({
        blob,
        url: URL.createObjectURL(blob),
        date: snapshot.date,
        text: `${snapshot.quote.text}\n——${credit}`,
      });
    } catch {
      if (request === exportRequest.current)
        setExportMessage("图片暂时没能生成，请关闭后重试。");
    } finally {
      if (request === exportRequest.current) setExporting(false);
    }
  }
  async function copyQuote() {
    if (!exportData) return;
    try {
      await navigator.clipboard.writeText(exportData.text);
      setExportMessage("句子与署名已复制。");
    } catch {
      setExportMessage("浏览器不支持复制，请长按下方文字选取。");
    }
  }
  async function shareImage() {
    if (!exportData) return;
    try {
      const file = new File(
        [exportData.blob],
        `今日听见-${exportData.date}.png`,
        { type: "image/png" },
      );
      if (!navigator.canShare?.({ files: [file] })) {
        setExportMessage("此浏览器不支持系统分享，可以下载或长按图片保存。");
        return;
      }
      await navigator.share({ files: [file], title: "今日听见" });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        setExportMessage("分享暂不可用，可以下载或长按图片保存。");
    }
  }
  async function finishAction() {
    if (card) {
      if (
        !(await journal.upsert(
          {
            ...card,
            doneActionId: done ? null : advice.id,
            updatedAt: new Date().toISOString(),
          },
          { todayOnly: true },
        ))
      )
        return;
    } else setTemporaryDone(done ? null : advice.id);
    if (!done) setToast("这一点点照顾自己，就很好。");
  }
  function navigate(next: Tab) {
    setTab(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function closeModal() {
    setModal(null);
    if (modal === "export") {
      exportRequest.current++;
      setExportData(null);
      setExporting(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          className="brand"
          onClick={() => navigate("today")}
          aria-label="今日听见首页"
        >
          <span className="brand-symbol">
            <WaveMark />
          </span>
          <span>
            今日听见<small>LISTEN TO YOUR DAY</small>
          </span>
        </button>
        <button
          className="icon-button header-settings"
          onClick={() => navigate("settings")}
          aria-label="打开设置"
        >
          <Settings2 size={21} strokeWidth={1.6} />
        </button>
      </header>
      <main id="main-content">
        {offline && (
          <div className="notice">
            <WifiOff size={16} />
            当前离线 · 本机日记仍可阅读
          </div>
        )}
        {journal.warning && (
          <div className="notice warning" role="alert">
            {journal.warning}
          </div>
        )}
        {tab === "today" && (
          <div className="page-enter">
            <div className="day-heading">
              <span>{dateText}</span>
              <button className="city-pill" onClick={() => setModal("city")}>
                <MapPin size={13} />
                {city?.name ?? "选择城市"}
                <ChevronDown size={13} />
              </button>
            </div>
            <div className="intro">
              <h1>
                听见音乐，
                <br />
                也听见自己<span className="accent-dot">。</span>
              </h1>
              <p>让最近的旋律，成为今天的一句回声。</p>
            </div>
            <section
              className={`daily-card mood-${card?.mood ?? "calm"}`}
              aria-label="今日状态卡"
            >
              <div className="card-topline">
                <span className="eyebrow">
                  <span className="tiny-dot" />
                  {card ? "你记录的此刻" : "送给今天的你"}
                </span>
                <button
                  className={`icon-button heart-button ${card?.favorite ? "is-favorite" : ""}`}
                  onClick={() => void toggleFavorite()}
                  disabled={!ready || busy}
                  aria-label={card?.favorite ? "取消收藏" : "收藏今日句子"}
                >
                  <Heart
                    size={19}
                    fill={card?.favorite ? "currentColor" : "none"}
                  />
                </button>
              </div>
              <QuietArtwork />
              <div className="card-copy">
                <p className="mood-title">
                  {currentMood?.title ?? "给今天，留一小片温柔"}
                </p>
                <blockquote key={quote.id}>{quote.text}</blockquote>
                <QuoteCredit quote={quote} />
              </div>
              <div className="card-rule">
                <span />
                <WaveMark />
                <span />
              </div>
              <div className="card-bottomline">
                <button
                  className="style-pill"
                  onClick={() => setModal("style")}
                >
                  <Sparkles size={13} />
                  {styles.find((style) => style.id === currentStyle)?.label}
                  <ChevronDown size={12} />
                </button>
                <span>
                  {card
                    ? "来自你的感受 · 非听歌分析"
                    : "日常随笺 · 尚未读取听歌记录"}
                </span>
              </div>
            </section>
            <div className="card-actions">
              <button
                className="text-button"
                onClick={() => void changeQuote()}
                disabled={!ready || busy}
              >
                <RefreshCw size={16} />
                换一句
              </button>
              <span />
              <button
                className="text-button"
                onClick={() => void saveImage()}
                disabled={!ready || busy || exporting}
              >
                <ArrowDownToLine size={16} />
                {exporting ? "正在生成" : "保存卡片"}
              </button>
            </div>
            <button
              className="feeling-button"
              onClick={() => setModal("mood")}
              disabled={!ready || busy}
            >
              <PenLine size={16} />
              <span>{card ? "其实我此刻……" : "也可以先记下，此刻的心情"}</span>
              <ArrowRight size={16} />
            </button>

            <section className="music-panel">
              <div className="section-label">
                <Headphones size={15} />
                <span>旋律的来处</span>
                <span className="status-note">
                  {connectedMusic > 0
                    ? `已连接 ${connectedMusic} 个平台`
                    : "尚未连接"}
                </span>
              </div>
              <div className="music-panel-body">
                <div className="platform-stack" aria-hidden="true">
                  <span className="platform-dot netease">
                    <Music2 size={17} />
                  </span>
                  <span className="platform-dot qq">
                    <Music2 size={17} />
                  </span>
                  <span className="platform-dot apple">
                    <Music2 size={17} />
                  </span>
                </div>
                <div>
                  <h2>把最近的旋律，带到这里</h2>
                  <p>网易云 · QQ 音乐 · Apple Music</p>
                </div>
              </div>
              <button
                className="connect-button"
                onClick={() => setModal("connections")}
              >
                <span>查看音乐连接</span>
                <ArrowRight size={16} />
              </button>
            </section>

            <section className="advice-section">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">A LITTLE KINDNESS</span>
                  <h2>对自己好一点</h2>
                </div>
                <span className="small-tag">一件小事就好</span>
              </div>
              <div className="advice-card">
                <div className="advice-icon">
                  <AdviceIcon size={25} strokeWidth={1.35} />
                </div>
                <div className="advice-content">
                  <span className="duration">
                    {advice.duration} · {advice.outdoor ? "附近" : "室内"}
                  </span>
                  <h3>{advice.title}</h3>
                  <p>{advice.detail}</p>
                </div>
                <div className="advice-buttons">
                  <button
                    className={`done-button ${done ? "done" : ""}`}
                    onClick={() => void finishAction()}
                    disabled={busy}
                  >
                    <Check size={15} />
                    {done ? "照顾过自己了" : "做到了"}
                  </button>
                  <button
                    className="text-button"
                    onClick={() => setAdviceIndex((value) => value + 1)}
                  >
                    <RefreshCw size={14} />
                    换个建议
                  </button>
                </div>
              </div>
              <p className="advice-reason">
                <CircleHelp size={13} />
                {advice.reason}
              </p>
            </section>

            <section className="weather-panel" aria-label="当地天气">
              <div className="weather-top">
                <CloudSun size={26} strokeWidth={1.3} />
                <div>
                  <h2>
                    {weatherCurrent
                      ? `${city?.name} · ${weatherCurrent.text} ${Math.round(weatherCurrent.temperature)}°C`
                      : city
                        ? `${city.name}的天气`
                        : "你所在城市的天气"}
                  </h2>
                  <p>
                    {weather.loading
                      ? "正在向天气服务查询…"
                      : weatherCurrent
                        ? "城市区域参考 · 不代表精确位置"
                        : city
                          ? weather.message || "天气数据暂不可用"
                          : "选一个城市，让小建议更贴近日常"}
                  </p>
                </div>
                <button
                  className="icon-button"
                  onClick={() => setModal("city")}
                  aria-label="选择天气城市"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
              {city && !weather.loading && (
                <button
                  className="weather-refresh text-button"
                  onClick={weather.reload}
                >
                  <RefreshCw size={12} />
                  更新天气
                </button>
              )}
              {weatherCurrent && (
                <p className="weather-time">
                  获取于{" "}
                  {new Date(weatherCurrent.fetchedAt).toLocaleTimeString(
                    "zh-CN",
                    { hour: "2-digit", minute: "2-digit" },
                  )}{" "}
                  · 不等于观测时间
                </p>
              )}
              {weather.data?.alerts?.headlines.map((headline) => (
                <p key={headline} className="weather-alert">
                  {headline}
                </p>
              ))}
              {weather.data && (
                <details className="attributions">
                  <summary>天气来源与声明 · 和风天气</summary>
                  {weather.data.attributions.map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                </details>
              )}
            </section>
            <button
              className="evidence-link"
              onClick={() => setModal("evidence")}
            >
              <ShieldCheck size={14} />
              你比任何算法，都更了解自己
              <ChevronRight size={13} />
            </button>
            <footer className="page-footer">
              <span className="footer-line" />
              只是一点陪伴，不是对你的定义
              <span className="footer-line" />
            </footer>
          </div>
        )}

        {tab === "history" && (
          <div className="page-enter history-page">
            <div className="page-title">
              <span className="eyebrow">THE DAYS WE KEEP</span>
              <h1>
                往日回声<span className="accent-dot">。</span>
              </h1>
              <p>有些瞬间，值得轻轻收好。</p>
            </div>
            <div className="history-controls">
              <span>本机保存 · 最近 30 天</span>
              <button
                className={onlyFavorites ? "filter active" : "filter"}
                aria-pressed={onlyFavorites}
                onClick={() => setOnlyFavorites((value) => !value)}
              >
                <Heart size={14} />
                只看收藏
              </button>
            </div>
            {cards.filter((entry) => !onlyFavorites || entry.favorite)
              .length === 0 ? (
              <div className="empty-state">
                <QuietArtwork small />
                <h2>
                  {onlyFavorites
                    ? "喜欢的句子，会留在这里"
                    : "你的故事，慢慢写"}
                </h2>
                <p>
                  {onlyFavorites
                    ? "在状态卡上点一下爱心，就能收好它。"
                    : "记下今天的心情，明天再回来看看。\n这里没有分数，也不用连续打卡。"}
                </p>
                <button
                  className="primary-button"
                  onClick={() => {
                    navigate("today");
                    if (!onlyFavorites) setModal("mood");
                  }}
                >
                  {onlyFavorites ? "看看今天" : "记下此刻"}
                  <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <div className="history-list">
                {cards
                  .filter((entry) => !onlyFavorites || entry.favorite)
                  .map((entry) => (
                    <button
                      className={`history-card mood-${entry.mood}`}
                      key={entry.id}
                      onClick={() => {
                        setSelectedCardId(entry.id);
                        setModal("past");
                      }}
                    >
                      <div className="history-card-meta">
                        <span>
                          {entry.date.replaceAll("-", " / ")}
                          {entry.id === todayKey ? " · 今天" : ""}
                        </span>
                        {entry.favorite ? (
                          <Heart size={15} fill="currentColor" />
                        ) : (
                          <ArrowRight size={15} />
                        )}
                      </div>
                      <p>{entry.quote.text}</p>
                      <div className="history-card-foot">
                        <span>
                          {moods.find((mood) => mood.id === entry.mood)?.label}
                        </span>
                        <span>由你记录</span>
                      </div>
                    </button>
                  ))}
              </div>
            )}
            <p className="storage-note">
              <ShieldCheck size={14} />
              只在当前浏览器保存；清除网站数据或更换设备后无法恢复。收藏也遵循
              30 天保留期限。
            </p>
          </div>
        )}

        {tab === "settings" && (
          <div className="page-enter settings-page">
            <div className="page-title">
              <span className="eyebrow">YOUR LITTLE SPACE</span>
              <h1>
                我的小角落<span className="accent-dot">。</span>
              </h1>
              <p>按自己的节奏，和这个世界相处。</p>
            </div>
            <div className="profile-panel">
              <span className="profile-avatar">
                <Leaf size={29} strokeWidth={1.3} />
              </span>
              <div>
                <h2>每一种感受，都被允许</h2>
                <p>不必注册，不必成为谁。</p>
              </div>
            </div>
            <h2 className="settings-label">让陪伴更合适</h2>
            <div className="settings-group">
              <button onClick={() => setModal("connections")}>
                <Headphones size={20} />
                <span>音乐平台</span>
                <small>0 个已连接</small>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => setModal("city")}>
                <MapPin size={20} />
                <span>所在城市</span>
                <small>{city?.name ?? "未设置"}</small>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => setModal("style")}>
                <Sparkles size={20} />
                <span>句子风格</span>
                <small>
                  {
                    styles.find((style) => style.id === preferences.style)
                      ?.label
                  }
                </small>
                <ChevronRight size={16} />
              </button>
            </div>
            <h2 className="settings-label">隐私与日常</h2>
            <div className="settings-group">
              <button onClick={() => setModal("privacy")}>
                <ShieldCheck size={20} />
                <span>我的数据，如何被使用</span>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => setModal("install")}>
                <ArrowDownToLine size={20} />
                <span>添加到手机主屏幕</span>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => setModal("delete")} className="danger">
                <Trash2 size={20} />
                <span>删除本机全部记录</span>
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="about-note">
              <WaveMark />
              <h3>今日听见</h3>
              <p>从喜欢的旋律里，找到生活的回声。</p>
              <small>V0.1 · 本地体验版 · 音乐接入待完成</small>
            </div>
          </div>
        )}
      </main>
      <nav className="bottom-nav" aria-label="主导航">
        {(
          [
            { id: "today", label: "今天", Icon: AudioLines },
            { id: "history", label: "往日", Icon: BookOpen },
            { id: "settings", label: "我的", Icon: Leaf },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => navigate(id)}
            aria-current={tab === id ? "page" : undefined}
          >
            <span className="nav-icon">
              <Icon size={21} strokeWidth={tab === id ? 1.9 : 1.5} />
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}

      {modal === "mood" && (
        <Sheet
          title="此刻的你，感觉怎么样？"
          subtitle="不用认真作答，选一个最接近的就好。你的感受，比任何推测都重要。"
          onClose={closeModal}
        >
          <div className="mood-options">
            {moods.map(({ id, label }) => {
              const Icon = moodIcons[id];
              return (
                <button
                  key={id}
                  onClick={() => void chooseMood(id)}
                  disabled={busy}
                  aria-pressed={card?.mood === id}
                  className={card?.mood === id ? "selected" : ""}
                >
                  <Icon size={22} strokeWidth={1.4} />
                  <span>{label}</span>
                  {card?.mood === id && <Check size={15} />}
                </button>
              );
            })}
          </div>
          <p className="sheet-footnote">
            选择后生成的是「自述状态卡」，并非音乐分析。记录仅在本机保留 30
            天，可以随时删除。
          </p>
        </Sheet>
      )}
      {modal === "style" && (
        <Sheet
          title="今天，想听怎样的一句话？"
          subtitle="风格只是表达方式，不会改变或定义你的心情。"
          onClose={closeModal}
        >
          <div className="style-options">
            {styles.map((style) => (
              <button
                key={style.id}
                className={currentStyle === style.id ? "selected" : ""}
                aria-pressed={currentStyle === style.id}
                disabled={busy}
                onClick={() => void chooseStyle(style.id)}
              >
                <div>
                  <strong>{style.label}</strong>
                  <span>{style.description}</span>
                </div>
                {currentStyle === style.id ? (
                  <Check size={18} />
                ) : (
                  <ChevronRight size={17} />
                )}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {modal === "city" && (
        <Sheet
          title="你在哪座城市？"
          subtitle="只用城市查询天气，不请求精确定位，也不记录你的行踪。"
          onClose={closeModal}
        >
          <label className="search-field">
            <Search size={18} />
            <input
              value={citySearch}
              onChange={(event) => setCitySearch(event.target.value)}
              placeholder="搜索城市"
              maxLength={30}
              aria-label="搜索城市"
            />
          </label>
          <div className="city-options">
            {cities
              .filter(
                (entry) =>
                  entry.name.includes(citySearch.trim()) ||
                  entry.id.includes(citySearch.trim().toLowerCase()),
              )
              .map((entry) => (
                <button
                  className={city?.id === entry.id ? "selected" : ""}
                  onClick={() => void chooseCity(entry.id)}
                  disabled={busy}
                  key={entry.id}
                >
                  {entry.name}
                  {city?.id === entry.id && <Check size={14} />}
                </button>
              ))}
          </div>
          {cities.every(
            (entry) =>
              !entry.name.includes(citySearch.trim()) &&
              !entry.id.includes(citySearch.trim().toLowerCase()),
          ) && (
            <p className="muted">暂未收录这座城市；不设置城市也可以使用。</p>
          )}
          <button
            className="text-button skip-city"
            disabled={busy}
            onClick={() => void chooseCity(null)}
          >
            暂不使用位置与天气
          </button>
          <p className="sheet-footnote">
            首版支持以上城市。设置后，仅将城市中心位置发送给和风天气获取区域天气；服务未配置时不会编造天气。
          </p>
        </Sheet>
      )}
      {modal === "connections" && (
        <Sheet
          title="连接你的音乐世界"
          subtitle="只通过平台官方授权读取近期歌曲，不需要把密码或 Cookie 交给我们。"
          onClose={closeModal}
        >
          <div className="connection-list">
            {music.providers.map((provider) => (
              <div className="connection-item" key={provider.id}>
                <div className="connection-name">
                  <span className={`platform-dot ${provider.id}`}>
                    <Music2 size={20} />
                  </span>
                  <h3>{provider.name}</h3>
                  <span className="unavailable-tag">
                    {provider.connected
                      ? "已连接"
                      : provider.canConnect
                        ? "可连接"
                        : "尚未接入"}
                  </span>
                </div>
                <p>{provider.reason}</p>
                {provider.missingConfig.length > 0 && (
                  <p className="connection-note">
                    服务端还缺少这些配置：{provider.missingConfig.join("、")}
                  </p>
                )}
                {provider.connected && (
                  <>
                    <div className="connection-actions">
                      <button
                        className="primary-button"
                        disabled={music.busy === provider.id}
                        onClick={() => void music.sync(provider.id)}
                      >
                        <RefreshCw size={15} />
                        {music.busy === provider.id
                          ? "正在同步"
                          : "同步最近的歌曲"}
                      </button>
                      <button
                        className="secondary-button"
                        disabled={music.busy === provider.id}
                        onClick={() => void music.disconnect(provider.id)}
                      >
                        断开连接
                      </button>
                    </div>
                    {!provider.permissions.analyze && (
                      <p className="connection-note">
                        平台的用途许可尚未开启，读取到的曲风标签暂不参与氛围解读。
                      </p>
                    )}
                  </>
                )}
                {provider.canConnect && (
                  <a
                    className="primary-button connection-connect"
                    href={`/api/music/${provider.id}/connect`}
                  >
                    前往官方授权
                    <ArrowRight size={15} />
                  </a>
                )}
                <a href={provider.officialUrl} target="_blank" rel="noreferrer">
                  查看官方平台
                  <ArrowRight size={13} />
                </a>
              </div>
            ))}
          </div>
          {(music.message || music.summary) && (
            <div className="info-box">
              <ShieldCheck size={20} />
              <p>{music.message || music.summary}</p>
            </div>
          )}
          <div className="info-box">
            <ShieldCheck size={20} />
            <p>
              {connectedMusic > 0
                ? "同步只在服务端读取最近听过的歌曲，不保存完整歌单，也不把访问令牌交给浏览器。"
                : "自动同步尚未启用，当前没有读取任何听歌记录。接入完成后，才会出现授权按钮；不以收藏歌单或示例数据替代近期播放。"}
            </p>
          </div>
        </Sheet>
      )}
      {modal === "evidence" && (
        <Sheet title="这张卡片，从哪里来？" onClose={closeModal}>
          <div className="prose">
            <h3>{card ? "依据：你亲自选择的感受" : "依据：原创日常随笺"}</h3>
            <p>
              {card
                ? `你选择了「${currentMood?.label}」，句子按你偏好的表达风格选取。你可以随时修正，不需要向系统证明。`
                : "音乐平台还没有连接。这里展示的是一条原创随笺或有出处的公版诗句，不是对你今日情绪的判断。"}
            </p>
            <h3>没有读取，也不会猜测</h3>
            <p>
              当前没有听歌数据，不会编造播放次数、深夜收听或失恋等经历。音乐氛围规则已预留，只有官方接入通过验证后才使用。
            </p>
            <h3>天气只影响小建议</h3>
            <p>
              天气不会用于判断你是否低落。信息不足、过期或有预警时，只给室内低负担建议。这里是日常陪伴，不是心理评估或医疗建议。
            </p>
          </div>
        </Sheet>
      )}
      {modal === "privacy" && (
        <Sheet title="你的感受，只属于你" onClose={closeModal}>
          <div className="prose">
            <h3>本机保存，30 天后清理</h3>
            <p>
              状态、句子、已看句子编号、收藏和偏好保存在当前浏览器的
              IndexedDB；打开页面时自动清理到期卡片。没有账号系统、云同步或广告追踪。
            </p>
            <h3>音乐与位置</h3>
            <p>
              当前未接入音乐账号，不收集平台密码、私钥或
              Cookie。天气只使用你主动选择的城市，不请求精确定位；有配置时会向和风天气发送城市中心位置。
            </p>
            <h3>分享由你决定</h3>
            <p>
              图片在本机生成，只包含句子、日期、署名与产品名，不包含心情标签、位置或音乐账号。
            </p>
            <h3>随时清除</h3>
            <p>
              「删除本机全部记录」会清除日记与偏好。更换设备或清除浏览器网站数据也会失去记录；没有云端备份可供恢复。
            </p>
          </div>
        </Sheet>
      )}
      {modal === "delete" && (
        <Sheet
          title="要清空这个小角落吗？"
          subtitle="本机所有状态卡、收藏、城市与风格偏好都会删除，且无法恢复。"
          onClose={closeModal}
        >
          <div className="confirm-actions">
            <button className="secondary-button" onClick={closeModal}>
              先留着
            </button>
            <button
              className="danger-button"
              disabled={busy}
              onClick={async () => {
                if (await journal.clear()) {
                  setPreviewQuote(null);
                  setTemporaryDone(null);
                  setSelectedCardId(null);
                  setExportData(null);
                  setAdviceIndex(0);
                  setModal(null);
                  setToast("本机记录与偏好已清空。");
                }
              }}
            >
              确认删除
            </button>
          </div>
        </Sheet>
      )}
      {modal === "install" && (
        <Sheet title="把这个角落，放到主屏幕" onClose={closeModal}>
          <div className="prose">
            <h3>iPhone / Safari</h3>
            <p>点击浏览器的「分享」按钮，选择「添加到主屏幕」。</p>
            <h3>Android / Chrome</h3>
            <p>
              打开浏览器菜单，选择「添加到主屏幕」或「安装应用」。是否可安装取决于浏览器与
              HTTPS 环境。
            </p>
            <p>
              添加到主屏幕后也不会后台监听音乐。天气和未来的音乐同步仍需要网络。
            </p>
          </div>
        </Sheet>
      )}
      {modal === "past" && selectedCard && (
        <Sheet
          title={`${selectedCard.date} 的回声`}
          subtitle="一张由你亲自记录的状态卡。"
          onClose={closeModal}
        >
          <div className="past-quote">
            <blockquote>{selectedCard.quote.text}</blockquote>
            <QuoteCredit quote={selectedCard.quote} />
          </div>
          <div className="past-meta">
            {moods.find((mood) => mood.id === selectedCard.mood)?.label} ·{" "}
            {selectedCard.timeZone}
          </div>
          <div className="confirm-actions">
            <button
              className="secondary-button"
              onClick={() => void toggleFavorite(selectedCard)}
              disabled={busy}
            >
              <Heart
                size={16}
                fill={selectedCard.favorite ? "currentColor" : "none"}
              />
              {selectedCard.favorite ? "取消收藏" : "收藏"}
            </button>
            <button
              className="primary-button"
              onClick={() => void saveImage(selectedCard)}
              disabled={exporting}
            >
              <ArrowDownToLine size={16} />
              保存图片
            </button>
          </div>
        </Sheet>
      )}
      {modal === "export" && (
        <Sheet
          title="收好今天的这一句话"
          subtitle="无需填写心情。图片只含句子、日期和署名，不会自动保存日记或对外分享。"
          onClose={closeModal}
        >
          {exporting && (
            <p className="export-loading" role="status">
              正在把这句话装进卡片……
            </p>
          )}
          {exportData && (
            <>
              <Image
                className="export-preview"
                src={exportData.url}
                alt="今日听见分享卡片"
                width={1080}
                height={1440}
                unoptimized
              />
              <div className="export-buttons">
                <button
                  className="primary-button"
                  onClick={() => downloadCard(exportData.blob, exportData.date)}
                >
                  <ArrowDownToLine size={17} />
                  下载图片
                </button>
                <button
                  className="secondary-button"
                  onClick={() => void shareImage()}
                >
                  <Share2 size={17} />
                  系统分享
                </button>
              </div>
              <button
                className="text-button full-width"
                onClick={() => void copyQuote()}
              >
                <Copy size={15} />
                复制句子与署名
              </button>
              <details className="export-text">
                <summary>查看可复制文字</summary>
                <p>{exportData.text}</p>
              </details>
              <p className="sheet-footnote">
                iPhone
                也可以长按图片保存；系统分享是否可用取决于浏览器。不会附带城市、感受或账号。
              </p>
            </>
          )}
          {exportMessage && (
            <p className="export-message" role="status">
              {exportMessage}
            </p>
          )}
        </Sheet>
      )}
    </div>
  );
}
