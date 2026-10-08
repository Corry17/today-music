import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { makeCard, cardSchema } from "@/lib/domain";
import { quoteLibrary } from "@/lib/insight/quotes";
import {
  clearLocal,
  loadLocal,
  retainedCards,
  saveCard,
  savePreferences,
} from "@/lib/storage/local";

beforeEach(async () => {
  await clearLocal();
});
describe("私人本机记录", () => {
  it("同一天替换主卡，刷新读取仍保留用户选择", async () => {
    const card = makeCard("low", "gentle", quoteLibrary.gentle[0]);
    await saveCard(card);
    await saveCard({ ...card, mood: "happy", favorite: true });
    const { cards } = await loadLocal();
    expect(cards).toHaveLength(1);
    expect(cards[0].mood).toBe("happy");
    expect(cards[0].favorite).toBe(true);
  });
  it("删除同时清理卡片与城市风格偏好", async () => {
    await saveCard(makeCard("quiet", "minimal", quoteLibrary.minimal[0]));
    await savePreferences({ cityId: "hangzhou", style: "minimal" });
    await clearLocal();
    const result = await loadLocal();
    expect(result.cards).toHaveLength(0);
    expect(result.preferences).toEqual({ cityId: null, style: "gentle" });
  });
  it("过期、未来和损坏的记录不会被读取", () => {
    const now = new Date("2026-08-01T12:00:00Z");
    const old = makeCard(
      "calm",
      "gentle",
      quoteLibrary.gentle[0],
      new Date("2026-06-01T12:00:00Z"),
    );
    const future = makeCard(
      "calm",
      "gentle",
      quoteLibrary.gentle[0],
      new Date("2027-01-01T12:00:00Z"),
    );
    const valid = makeCard("calm", "gentle", quoteLibrary.gentle[0], now);
    expect(
      retainedCards([old, future, valid, { text: "broken" }], now),
    ).toEqual([valid]);
  });
  it("旧版卡片仍可读，自动补齐版本与已看记录", () => {
    const original = makeCard("calm", "gentle", quoteLibrary.gentle[0]);
    const legacy = Object.fromEntries(
      Object.entries(original).filter(
        ([key]) => !["revision", "seenQuoteIds"].includes(key),
      ),
    );
    expect(cardSchema.parse(legacy)).toMatchObject({
      revision: 0,
      seenQuoteIds: [],
    });
  });
  it("多标签页旧版本不能覆盖最新记录", async () => {
    const first = await saveCard(
      makeCard("calm", "gentle", quoteLibrary.gentle[0]),
    );
    await saveCard(
      { ...first, mood: "happy" },
      { expectedRevision: first.revision },
    );
    await expect(
      saveCard(
        { ...first, mood: "tired" },
        { expectedRevision: first.revision },
      ),
    ).rejects.toThrow("其他页面");
    expect((await loadLocal()).cards[0].mood).toBe("happy");
  });
  it("删除后旧标签页不能复活卡片，偏好也不部分提交", async () => {
    const saved = await saveCard(
      makeCard("calm", "gentle", quoteLibrary.gentle[0]),
    );
    await clearLocal();
    await expect(
      saveCard(saved, {
        expectedRevision: saved.revision,
        preferences: { style: "bright", cityId: "hangzhou" },
      }),
    ).rejects.toThrow("删除");
    const result = await loadLocal();
    expect(result.cards).toHaveLength(0);
    expect(result.preferences.style).toBe("gentle");
  });
  it("风格与主卡一起成功保存", async () => {
    const saved = await saveCard(
      makeCard("calm", "gentle", quoteLibrary.gentle[0]),
    );
    await saveCard(
      { ...saved, style: "bright", quote: quoteLibrary.bright[0] },
      {
        expectedRevision: saved.revision,
        preferences: { style: "bright", cityId: null },
      },
    );
    const result = await loadLocal();
    expect(result.preferences.style).toBe("bright");
    expect(result.cards[0].style).toBe("bright");
  });
  it("跨日操作拒绝改写昨天的主卡", async () => {
    const yesterday = makeCard(
      "calm",
      "gentle",
      quoteLibrary.gentle[0],
      new Date(Date.now() - 86400_000),
    );
    const saved = await saveCard(yesterday);
    await expect(
      saveCard(
        { ...saved, quote: quoteLibrary.gentle[1] },
        { todayOnly: true },
      ),
    ).rejects.toThrow("日期已变化");
    expect((await loadLocal()).cards[0].quote.id).toBe(yesterday.quote.id);
  });
  it("打开时从数据库实际清理到期记录，即使它被收藏", async () => {
    const old = makeCard(
      "calm",
      "gentle",
      quoteLibrary.gentle[0],
      new Date(Date.now() - 31 * 86400_000),
    );
    await saveCard({ ...old, favorite: true });
    expect((await loadLocal()).cards).toHaveLength(0);
    const earlier = new Date(Date.parse(old.createdAt) + 1000);
    expect((await loadLocal(earlier)).cards).toHaveLength(0);
  });
});
