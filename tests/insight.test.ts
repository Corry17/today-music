import { describe, expect, it } from "vitest";
import { analyzeMusic, type MusicTrack } from "@/lib/insight/analyze";
import {
  pickQuote,
  quoteLibrary,
  rememberQuoteIds,
} from "@/lib/insight/quotes";
import { dayKey, localDay, makeCard, styles } from "@/lib/domain";
import { connectionStatus, providers } from "@/lib/music/registry";

const now = new Date("2026-08-01T12:00:00Z");
const track = (
  id: number,
  atmosphere: MusicTrack["atmosphere"] = "soothing",
): MusicTrack => ({
  id: String(id),
  provider: "netease",
  atmosphere,
  labelPermitted: true,
});

describe("音乐氛围边界", () => {
  it("空记录和错误结构不生成推断", () => {
    expect(analyzeMusic([], now).atmosphere).toBe("insufficient");
    expect(analyzeMusic({ songs: [] }, now).atmosphere).toBe("insufficient");
  });
  it("不足五首不同曲目时不推断", () => {
    expect(
      analyzeMusic(
        Array.from({ length: 20 }, () => track(1)),
        now,
      ).atmosphere,
    ).toBe("insufficient");
  });
  it("不使用未经允许的氛围标签", () => {
    expect(
      analyzeMusic(
        Array.from({ length: 10 }, (_, index) => ({
          ...track(index),
          labelPermitted: false,
        })),
        now,
      ).atmosphere,
    ).toBe("insufficient");
  });
  it("只有覆盖率和主氛围达到阈值才输出单一氛围", () => {
    expect(
      analyzeMusic(
        Array.from({ length: 10 }, (_, i) =>
          track(i, i < 6 ? "soothing" : "bright"),
        ),
        now,
      ).atmosphere,
    ).toBe("soothing");
    expect(
      analyzeMusic(
        Array.from({ length: 10 }, (_, i) =>
          track(i, i < 5 ? "soothing" : "bright"),
        ),
        now,
      ).atmosphere,
    ).toBe("mixed");
    const sparse = Array.from({ length: 10 }, (_, i) =>
      i < 5 ? track(i) : { ...track(i), atmosphere: undefined },
    );
    expect(analyzeMusic(sparse, now).atmosphere).toBe("insufficient");
  });
  it("无播放时间的近期列表不伪装成今天记录", () => {
    const result = analyzeMusic(
      Array.from({ length: 6 }, (_, i) => track(i)),
      now,
    );
    expect(result.evidence).toContain("缺少完整播放时间");
    expect(result).not.toHaveProperty("playCount");
  });
  it("排除七天前和未来播放事件", () => {
    const items = ["2026-01-01T12:00:00Z", "2027-01-01T12:00:00Z"].flatMap(
      (playedAt, offset) =>
        Array.from({ length: 5 }, (_, i) => ({
          ...track(i + offset * 10),
          playedAt,
        })),
    );
    expect(analyzeMusic(items, now).total).toBe(0);
  });
  it("使用 ISRC 合并同一录音，不凭名字合并", () => {
    const items = [
      { ...track(1), isrc: "USAAA2600001" },
      { ...track(2), provider: "apple", isrc: "USAAA2600001" },
      track(3),
    ];
    expect(analyzeMusic(items, now).total).toBe(2);
  });
  it("分析最多五十首不同歌曲", () => {
    expect(
      analyzeMusic(
        Array.from({ length: 80 }, (_, i) => track(i)),
        now,
      ).total,
    ).toBe(50);
  });
});

describe("句子、日期与权限", () => {
  it("五种风格各二十条，原创与引用不混淆", () => {
    styles.forEach((style) => {
      expect(quoteLibrary[style.id]).toHaveLength(20);
      expect(new Set(quoteLibrary[style.id].map((q) => q.id)).size).toBe(20);
    });
    quoteLibrary.classic.forEach((quote) => {
      expect(quote.author).toBeTruthy();
      expect(quote.sourceUrl).toMatch(/^https:\/\/zh\.wikisource\.org\//);
    });
    expect(
      quoteLibrary.gentle.every(
        (quote) => !quote.author && quote.kind === "original",
      ),
    ).toBe(true);
  });
  it("相同输入选句稳定，换句跳过当前及近期句子", () => {
    const first = pickQuote("gentle", "calm", "2026-08-01");
    expect(pickQuote("gentle", "calm", "2026-08-01")).toEqual(first);
    expect(pickQuote("gentle", "calm", "2026-08-01", [first.id]).id).not.toBe(
      first.id,
    );
  });
  it("连续换句先遍历句库，耗尽后回到最久未展示的句子", () => {
    let ids: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const quote = pickQuote("gentle", "calm", "2026-08-01", ids);
      expect(seen.has(quote.id)).toBe(false);
      seen.add(quote.id);
      ids = rememberQuoteIds(ids, quote.id);
    }
    expect(pickQuote("gentle", "calm", "2026-08-01", ids).id).toBe(ids[0]);
  });
  it("已看句子记录有界且按最近展示重新排序", () => {
    expect(rememberQuoteIds(["a", "b"], "a")).toEqual(["b", "a"]);
    expect(
      rememberQuoteIds(
        Array.from({ length: 100 }, (_, i) => String(i)),
        "next",
      ),
    ).toHaveLength(100);
  });
  it("作品出处直达准确作者，子页面路径保留分隔符", () => {
    expect(decodeURI(quoteLibrary.classic[3].sourceUrl!)).toContain(
      "輞川集_(王維)/竹里館",
    );
    expect(decodeURI(quoteLibrary.classic[18].sourceUrl!)).toContain(
      "春曉_(孟浩然)",
    );
  });
  it("自述状态明确标记为 self", () => {
    expect(makeCard("low", "bright", quoteLibrary.bright[0], now).source).toBe(
      "self",
    );
    expect(makeCard("low", "bright", quoteLibrary.bright[0], now).mood).toBe(
      "low",
    );
  });
  it("跨时区不把不同本地日期混为一天", () => {
    const time = new Date("2026-08-01T23:30:00Z");
    expect(localDay(time, "Asia/Shanghai").date).toBe("2026-08-02");
    expect(localDay(time, "America/Los_Angeles").date).toBe("2026-08-01");
    expect(dayKey(time, "Asia/Shanghai")).not.toBe(
      dayKey(time, "America/Los_Angeles"),
    );
  });
  it("未验收平台始终不可读取或保存音乐派生数据", () => {
    providers.forEach(({ id }) => {
      const status = connectionStatus(id)!;
      expect(status.connected).toBe(false);
      expect(
        Object.values(status.permissions).every(
          (permission) => permission === false,
        ),
      ).toBe(true);
    });
    expect(connectionStatus("unknown")).toBeNull();
  });
});
