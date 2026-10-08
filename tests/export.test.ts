import { describe, expect, it } from "vitest";
import { wrapQuote } from "@/lib/export-card";

describe("分享卡片中文排版", () => {
  const measure = (text: string) => Array.from(text).length;
  it("换行不丢失原文且不以句号逗号开头", () => {
    const text = "行到水穷处，坐看云起时。";
    const lines = wrapQuote(text, measure, 5);
    expect(lines.join("")).toBe(text);
    expect(lines.every((line) => !/^[，。！？]/.test(line))).toBe(true);
  });
  it("短句不产生空行", () => {
    expect(wrapQuote("慢一点。", measure, 12)).toEqual(["慢一点。"]);
  });
});
