import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const derive = (passphrase: string, salt: string) => new Promise<Buffer>((accept, reject) => {
  scrypt(passphrase, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
    if (error) reject(error);
    else accept(key);
  });
});
const dummy = `${"00".repeat(16)}:${"00".repeat(64)}`;

export function handleOf(value: unknown) {
  if (typeof value !== "string") return null;
  const handle = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{2,23}$/.test(handle) ? handle : null;
}

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && value.length <= 128;
}

export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(value, salt);
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(value: string, encoded: string | undefined) {
  const [salt, key] = (encoded ?? dummy).split(":");
  const candidate = await derive(value, salt);
  return timingSafeEqual(candidate, Buffer.from(key, "hex")) && Boolean(encoded);
}
