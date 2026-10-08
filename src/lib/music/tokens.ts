import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  chmod,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const DIRECTORY = path.join(process.cwd(), ".data");
const FILE = path.join(DIRECTORY, "music-tokens.json");

export const musicTokenSchema = z.object({
  accessToken: z.string().min(1).max(4096),
  refreshToken: z.string().min(1).max(4096).optional(),
  unionId: z.string().max(200).optional(),
  obtainedAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional(),
});
export type MusicToken = z.infer<typeof musicTokenSchema>;
const storeSchema = z.record(z.string().max(30), musicTokenSchema);

// 密钥必须由服务端提供：32 字节的 base64。缺失时拒绝保存，而不是退化成明文。
function encryptionKey(): Buffer {
  const raw = process.env.MUSIC_TOKEN_SECRET ?? "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32)
    throw new Error("服务端尚未配置 32 字节的令牌加密密钥");
  return key;
}

export function tokenStorageReady(): boolean {
  try {
    encryptionKey();
    return true;
  } catch {
    return false;
  }
}

// AES-256-GCM 认证加密，随机 IV 与认证标签一起存储，防止密文被篡改后仍能解密。
function encrypt(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const payload = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    payload.toString("base64"),
  ].join(".");
}

function decrypt(sealed: string): string {
  const [iv, tag, payload] = sealed.split(".");
  if (!iv || !tag || !payload) throw new Error("令牌密文格式不正确");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(payload, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

async function readStore(): Promise<Record<string, MusicToken>> {
  let sealed: string;
  try {
    sealed = await readFile(FILE, "utf8");
  } catch {
    return {};
  }
  try {
    const parsed = storeSchema.safeParse(JSON.parse(decrypt(sealed)));
    return parsed.success ? parsed.data : {};
  } catch {
    // 密钥轮换或文件损坏时按未连接处理，不抛出内容细节。
    return {};
  }
}

async function writeStore(store: Record<string, MusicToken>) {
  await mkdir(DIRECTORY, { recursive: true, mode: 0o700 });
  const temporary = `${FILE}.${randomBytes(6).toString("hex")}.tmp`;
  await writeFile(temporary, encrypt(JSON.stringify(store)), { mode: 0o600 });
  await rename(temporary, FILE);
  await chmod(FILE, 0o600).catch(() => undefined);
}

export async function readToken(provider: string): Promise<MusicToken | null> {
  const store = await readStore();
  return store[provider] ?? null;
}

export async function saveToken(
  provider: string,
  token: MusicToken,
): Promise<void> {
  const store = await readStore();
  await writeStore({ ...store, [provider]: musicTokenSchema.parse(token) });
}

export async function removeToken(provider: string): Promise<void> {
  const store = await readStore();
  if (!(provider in store)) return;
  const next = { ...store };
  delete next[provider];
  if (Object.keys(next).length === 0) {
    await unlink(FILE).catch(() => undefined);
    return;
  }
  await writeStore(next);
}

// 会话过期判定：有 expiresAt 且已过期时视为不可用，交由续期流程处理。
export function tokenExpired(token: MusicToken, now = new Date()): boolean {
  return (
    Boolean(token.expiresAt) && Date.parse(token.expiresAt!) <= now.getTime()
  );
}
