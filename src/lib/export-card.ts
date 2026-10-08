import type { DailyCard } from "./domain";

export type ExportCard = Pick<DailyCard, "date" | "quote">;

export function wrapQuote(
  text: string,
  measure: (text: string) => number,
  width: number,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const character of Array.from(text)) {
    if (
      line &&
      measure(line + character) > width &&
      !/[，。！？；：、”’）》]/u.test(character)
    ) {
      lines.push(line);
      line = character;
    } else line += character;
  }
  if (line) lines.push(line);
  return lines;
}

export async function exportCard(card: ExportCard): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1440;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器不支持图片生成");
  context.fillStyle = "#f7f5ef";
  context.fillRect(0, 0, 1080, 1440);
  context.fillStyle = "#e4eadd";
  context.beginPath();
  context.arc(820, 330, 180, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#ecd7b5";
  context.beginPath();
  context.arc(830, 285, 75, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#354b40";
  context.font = '32px -apple-system, "PingFang SC", sans-serif';
  context.fillText("今日听见", 96, 132);
  context.font = "22px sans-serif";
  context.fillStyle = "#717769";
  context.fillText("A LITTLE MOMENT, JUST FOR YOU", 96, 183);
  context.fillStyle = "#364b3e";
  context.font = '54px "Songti SC", "Noto Serif CJK SC", serif';
  const lines = wrapQuote(
    card.quote.text,
    (text) => context.measureText(text).width,
    810,
  );
  const start = 640 - (lines.length - 1) * 45;
  lines.forEach((text, index) =>
    context.fillText(text, 96, start + index * 92),
  );
  context.fillStyle = "#6b7468";
  context.font = '26px -apple-system, "PingFang SC", sans-serif';
  const attribution =
    card.quote.kind === "quotation"
      ? `${card.quote.author} ·《${card.quote.work}》`
      : "今日听见 · 原创";
  context.fillText(attribution, 96, start + lines.length * 92 + 35, 865);
  context.strokeStyle = "#d8dece";
  context.beginPath();
  context.moveTo(96, 1190);
  context.lineTo(984, 1190);
  context.stroke();
  context.font = "26px sans-serif";
  context.fillText(card.date.replaceAll("-", " / "), 96, 1260);
  context.font = '24px -apple-system, "PingFang SC", sans-serif';
  context.fillText("听见音乐，也听见自己。", 96, 1330);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("生成图片失败"))),
      "image/png",
    ),
  );
}

export function downloadCard(blob: Blob, date: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `今日听见-${date}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
