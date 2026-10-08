import { createSign } from "node:crypto";

export type SignValue = string | number | undefined;

// 网易云开放平台使用 RSA_SHA256 签名。参数拼接细则以官方《RSA加密》文档为准，
// 当前按参数名升序拼接，签名前排除 sign 自身、空值与空串。
export function buildSignContent(params: Record<string, SignValue>): string {
  return Object.keys(params)
    .filter(
      (key) =>
        key !== "sign" && params[key] !== undefined && params[key] !== "",
    )
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
}

// 私钥可能以三种形式配置：PEM 多行、含字面量 \n 的单行 PEM、控制台直接给出的 base64（PKCS8 DER）。
// 这里统一归一化为 PEM，便于直接交给 crypto 签名。
export function normalizePrivateKey(raw: string): string {
  const value = raw.replace(/\\n/g, "\n").trim();
  if (value.includes("-----BEGIN")) return value;
  const compact = value.replace(/\s+/g, "");
  if (compact.length > 100 && /^[A-Za-z0-9+/=]+$/.test(compact)) {
    const lines = compact.match(/.{1,64}/g) ?? [compact];
    return `-----BEGIN PRIVATE KEY-----\n${lines.join("\n")}\n-----END PRIVATE KEY-----`;
  }
  return value;
}

export function signWithPrivateKey(
  content: string,
  privateKey: string,
): string {
  if (!content) throw new Error("签名内容不能为空");
  const key = normalizePrivateKey(privateKey);
  if (!key) throw new Error("签名私钥未配置");
  return createSign("RSA-SHA256").update(content, "utf8").sign(key, "base64");
}

export function signParams(
  params: Record<string, SignValue>,
  privateKey: string,
): string {
  return signWithPrivateKey(buildSignContent(params), privateKey);
}

// 授权回调的 state 必须是 30 字符内的数字或字母，用 CSPRNG 生成后仅做等长比较。
export function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length || left.length === 0) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index++)
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}
