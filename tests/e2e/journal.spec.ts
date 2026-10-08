import { test, expect, type Page } from "@playwright/test";

async function start(page: Page) {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "换一句", exact: true }),
  ).toBeEnabled();
}
async function recordMood(page: Page) {
  await page.getByRole("button", { name: "也可以先记下，此刻的心情" }).click();
  await page.getByRole("button", { name: "内心平静", exact: true }).click();
  await expect(page.locator(".card-bottomline")).toContainText("来自你的感受");
}
async function records(page: Page) {
  return page.evaluate(
    async () =>
      new Promise<
        {
          quote: { id: string; text: string };
          mood: string;
          date: string;
          style: string;
          favorite: boolean;
        }[]
      >((resolve, reject) => {
        const request = indexedDB.open("today-music-private", 1);
        request.onsuccess = () => {
          const db = request.result;
          const query = db
            .transaction("cards", "readonly")
            .objectStore("cards")
            .getAll();
          query.onsuccess = () => {
            db.close();
            resolve(query.result);
          };
          query.onerror = () => {
            db.close();
            reject(query.error);
          };
        };
        request.onerror = () => reject(request.error);
      }),
  );
}

test("未填写心情也可下载图片，不自动创建日记", async ({ page }, info) => {
  await start(page);
  const text = await page.locator(".card-copy blockquote").innerText();
  await page.getByRole("button", { name: "保存卡片", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("无需填写心情");
  await expect(page.getByAltText("今日听见分享卡片")).toBeVisible();
  await expect(page.getByRole("button", { name: "内心平静" })).toHaveCount(0);
  await page.locator(".export-text summary").click();
  await expect(page.locator(".export-text p")).toContainText(text);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载图片", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^今日听见-.*\.png$/);
  expect(await records(page)).toHaveLength(0);
  await page.screenshot({ path: info.outputPath("export.png") });
});

test("连续换句不循环两句，刷新后仍跳过已看内容", async ({ page }) => {
  await start(page);
  await recordMood(page);
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const text = await page.locator(".card-copy blockquote").innerText();
    expect(seen.has(text)).toBe(false);
    seen.add(text);
    await page.getByRole("button", { name: "换一句", exact: true }).click();
    await expect(page.locator(".card-copy blockquote")).not.toHaveText(text);
  }
  await page.reload();
  await expect(page.locator(".card-bottomline")).toContainText("来自你的感受");
  await page.getByRole("button", { name: "换一句", exact: true }).click();
  await expect
    .poll(async () =>
      seen.has(await page.locator(".card-copy blockquote").innerText()),
    )
    .toBe(false);
  expect((await records(page))[0].mood).toBe("calm");
});

test("改变风格不改变心情，偏好和主卡一致持久化", async ({ page }) => {
  await start(page);
  await recordMood(page);
  await page.locator(".style-pill").click();
  await page.getByRole("button", { name: "明亮 收藏日常的小欢喜" }).click();
  await expect(page.locator(".style-pill")).toContainText("明亮");
  await page.reload();
  await expect(page.locator(".mood-title")).toHaveText("慢慢来，也很好");
  await expect(page.locator(".style-pill")).toContainText("明亮");
  expect((await records(page))[0]).toMatchObject({
    mood: "calm",
    style: "bright",
  });
});

test("收藏、历史、取消删除与确认清除", async ({ page }) => {
  await start(page);
  await recordMood(page);
  await page.getByRole("button", { name: "收藏今日句子", exact: true }).click();
  await page.getByRole("button", { name: "往日", exact: true }).click();
  await page.getByRole("button", { name: "只看收藏", exact: true }).click();
  await expect(page.locator(".history-card")).toHaveCount(1);
  await page.getByRole("button", { name: "我的", exact: true }).click();
  await page.getByRole("button", { name: "删除本机全部记录" }).click();
  await page.getByRole("button", { name: "先留着" }).click();
  expect(await records(page)).toHaveLength(1);
  await page.getByRole("button", { name: "删除本机全部记录" }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".card-bottomline")).toContainText(
    "尚未读取听歌记录",
  );
  expect(await records(page)).toHaveLength(0);
});

test("天气未配置时说明原因，换建议保持室内", async ({ page }) => {
  await start(page);
  await page.locator(".city-pill").click();
  await page.getByRole("button", { name: "杭州", exact: true }).click();
  await expect(page.locator(".weather-panel")).toContainText(
    "天气服务尚未配置",
  );
  for (let i = 0; i < 5; i++) {
    await expect(page.locator(".duration")).toContainText("室内");
    await page.getByRole("button", { name: "换个建议", exact: true }).click();
  }
});

test("午夜后重置当日界面，旧卡保留原日期", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-01T15:59:55Z") });
  await start(page);
  await recordMood(page);
  const before = (await records(page))[0];
  await page.clock.fastForward(10_000);
  await expect(page.locator(".card-bottomline")).toContainText(
    "尚未读取听歌记录",
  );
  await page.getByRole("button", { name: "换一句", exact: true }).click();
  expect((await records(page))[0]).toEqual(before);
});

test("多标签页删除立即关闭另一页的旧图片与详情", async ({ page, context }) => {
  await start(page);
  await recordMood(page);
  const other = await context.newPage();
  await start(other);
  await expect(other.locator(".card-bottomline")).toContainText("来自你的感受");
  await other.getByRole("button", { name: "保存卡片", exact: true }).click();
  await expect(other.getByAltText("今日听见分享卡片")).toBeVisible();
  await page.getByRole("button", { name: "我的", exact: true }).click();
  await page.getByRole("button", { name: "删除本机全部记录" }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(other.getByRole("dialog")).toHaveCount(0);
  await expect(other.locator(".card-bottomline")).toContainText(
    "尚未读取听歌记录",
  );
  expect(await records(other)).toHaveLength(0);
});

test("离线可重新打开并保留日记，缓存不含私人接口", async ({
  page,
  context,
}) => {
  await start(page);
  await recordMood(page);
  const before = (await records(page))[0];
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const keys = await caches.keys();
        const requests = await Promise.all(
          keys.map(async (key) => (await caches.open(key)).keys()),
        );
        return requests
          .flat()
          .filter((request) => request.url.includes("/_next/static/")).length;
      }),
    )
    .toBeGreaterThan(2);
  await page.reload();
  await expect(page.locator(".card-bottomline")).toContainText("来自你的感受");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".card-copy blockquote")).toHaveText(
    before.quote.text,
  );
  await expect(page.locator(".notice")).toContainText("当前离线");
  const cachedUrls = await page.evaluate(async () => {
    const keys = await caches.keys();
    return (
      await Promise.all(
        keys.map(async (key) =>
          (await (await caches.open(key)).keys()).map((request) => request.url),
        ),
      )
    ).flat();
  });
  expect(cachedUrls.some((url) => url.includes("/api/"))).toBe(false);
  await context.setOffline(false);
});

for (const width of [320, 390, 460, 1440]) {
  test(`${width}px 布局无横向溢出且无运行错误`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 844 });
    await start(page);
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
    expect(await overflow()).toBe(false);
    await page.screenshot({
      path: info.outputPath(`today-${width}.png`),
      fullPage: true,
    });
    await page.locator(".city-pill").click();
    expect(await overflow()).toBe(false);
    await page.getByRole("button", { name: "关闭", exact: true }).click();
    await page.getByRole("button", { name: "我的", exact: true }).click();
    expect(await overflow()).toBe(false);
    expect(errors).toEqual([]);
  });
}

test("音乐连接在未配置时如实显示尚未接入", async ({ page }) => {
  await start(page);
  await expect(page.locator(".status-note")).toContainText("尚未连接");
  await page.getByRole("button", { name: "查看音乐连接" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("网易云音乐");
  await expect(sheet).toContainText("尚未接入");
  await expect(sheet.getByRole("link", { name: "前往官方授权" })).toHaveCount(0);
  await expect(sheet).not.toContainText("同步最近的歌曲");
});
