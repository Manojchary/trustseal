import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "./config";

/** Envelope encryption: a fresh data key per value, wrapped by the master key (both AES-256-GCM). */
function gcm(key: Buffer, data: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
}
function ungcm(key: Buffer, box: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key, box.subarray(0, 12));
  d.setAuthTag(box.subarray(-16));
  return Buffer.concat([d.update(box.subarray(12, -16)), d.final()]);
}
export function encrypt(value: unknown): string {
  const dataKey = randomBytes(32);
  return `${gcm(config.masterKey, dataKey).toString("base64")}.${gcm(dataKey, Buffer.from(JSON.stringify(value))).toString("base64")}`;
}
export function decrypt<T>(box: string): T {
  const [k, v] = box.split(".");
  return JSON.parse(ungcm(ungcm(config.masterKey, Buffer.from(k, "base64")), Buffer.from(v, "base64")).toString());
}
export const hashHex = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const hmacKey = createHmac("sha256", config.masterKey).update("trustseal-lookup").digest();
export const lookup = (s: string) => createHmac("sha256", hmacKey).update(s.trim().toLowerCase()).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
export const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
