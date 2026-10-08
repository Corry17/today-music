import {
  cardSchema,
  preferencesSchema,
  defaultPreferences,
  dayKey,
  type DailyCard,
  type Preferences,
} from "../domain";

const DB_NAME = "today-music-private";
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("cards", { keyPath: "id" });
      request.result.createObjectStore("settings");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(new Error("此浏览器暂时无法保存记录"));
    request.onblocked = () => reject(new Error("请关闭其他页面后重试"));
  });
}

export function retainedCards(input: unknown[], now = new Date()): DailyCard[] {
  return input
    .flatMap((item) => {
      const parsed = cardSchema.safeParse(item);
      if (!parsed.success) return [];
      const age = now.getTime() - Date.parse(parsed.data.createdAt);
      return age >= 0 && age < MAX_AGE ? [parsed.data] : [];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadLocal(
  now = new Date(),
): Promise<{ cards: DailyCard[]; preferences: Preferences }> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["cards", "settings"], "readwrite");
    const store = transaction.objectStore("cards");
    const cardRequest = store.getAll();
    const keysRequest = store.getAllKeys();
    const settingsRequest = transaction
      .objectStore("settings")
      .get("preferences");
    let cards: DailyCard[] = [];
    keysRequest.onsuccess = () => {
      cards = retainedCards(cardRequest.result, now);
      const keep = new Set(cards.map((card) => card.id));
      keysRequest.result.forEach((key) => {
        if (!keep.has(String(key))) store.delete(key);
      });
    };
    transaction.oncomplete = () => {
      db.close();
      const settings = preferencesSchema.safeParse(settingsRequest.result);
      resolve({
        cards,
        preferences: settings.success ? settings.data : defaultPreferences,
      });
    };
    transaction.onerror = () => {
      db.close();
      reject(new Error("无法读取本机记录"));
    };
    transaction.onabort = () => {
      db.close();
      reject(new Error("读取被中断"));
    };
  });
}

async function write(
  store: "cards" | "settings",
  value: unknown,
  key?: IDBValidKey,
) {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).put(value, key);
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(new Error("没有保存成功，请检查浏览器存储空间"));
    };
    transaction.onabort = () => {
      db.close();
      reject(new Error("保存被中断"));
    };
  });
}
export type SaveCardOptions = {
  expectedRevision?: number | null;
  todayOnly?: boolean;
  preferences?: Preferences;
};

export async function saveCard(
  card: DailyCard,
  options: SaveCardOptions = {},
): Promise<DailyCard> {
  const next = cardSchema.parse(card);
  const preferences = options.preferences
    ? preferencesSchema.parse(options.preferences)
    : null;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["cards", "settings"], "readwrite");
    const store = transaction.objectStore("cards");
    const request = store.get(next.id);
    let failure = "没有保存成功，请检查浏览器存储空间";
    let saved = next;
    request.onsuccess = () => {
      const parsed = cardSchema.safeParse(request.result);
      const previous = parsed.success ? parsed.data : null;
      if (options.todayOnly && next.id !== dayKey()) {
        failure = "日期已变化，请在今天的卡片上重新操作。";
        transaction.abort();
        return;
      }
      if (
        options.expectedRevision !== undefined &&
        (previous?.revision ?? null) !== options.expectedRevision
      ) {
        failure = "记录已在其他页面更新或删除，请查看最新内容后重试。";
        transaction.abort();
        return;
      }
      saved = { ...next, revision: (previous?.revision ?? 0) + 1 };
      store.put(saved);
      if (preferences)
        transaction.objectStore("settings").put(preferences, "preferences");
    };
    transaction.oncomplete = () => {
      db.close();
      resolve(saved);
    };
    transaction.onerror = () => {
      db.close();
      reject(new Error(failure));
    };
    transaction.onabort = () => {
      db.close();
      reject(new Error(failure));
    };
  });
}
export function savePreferences(settings: Preferences) {
  return write("settings", preferencesSchema.parse(settings), "preferences");
}

export async function clearLocal() {
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(["cards", "settings"], "readwrite");
    transaction.objectStore("cards").clear();
    transaction.objectStore("settings").clear();
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(new Error("未能删除，请重试"));
    };
    transaction.onabort = () => {
      db.close();
      reject(new Error("删除被中断"));
    };
  });
}
