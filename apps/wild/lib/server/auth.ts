import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const derive = (passphrase: string, salt: string) => new Promise<Buffer>((accept, reject) => {
  scrypt(passphrase, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
    if (error) reject(error);
    else accept(key);
  });
});
const blocked = new Set(["admin", "administrator", "support", "moderator", "system", "spore", "spor", "sporwild", "wild", "coingecko", "geckoterminal", "help"]);
let active = 0;

export class AuthBusy extends Error {}

async function passwordKey(passphrase: string, salt: string) {
  if (active >= 4) throw new AuthBusy();
  active++;
  try { return await derive(passphrase, salt); }
  finally { active--; }
}

const dummy = `${"00".repeat(16)}:${"00".repeat(64)}`;

export function handleOf(value: unknown) {
  if (typeof value !== "string") return null;
  const handle = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{2,23}$/.test(handle) ? handle : null;
}

export const reservedHandle = (handle: string) => blocked.has(handle);

export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 12 && value.length <= 128;
}

export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await passwordKey(value, salt);
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(value: string, encoded: string | undefined) {
  const supported = typeof encoded === "string" && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(encoded);
  const [salt, key] = (supported ? encoded : dummy).split(":");
  const candidate = await passwordKey(value, salt);
  return timingSafeEqual(candidate, Buffer.from(key, "hex")) && supported;
}
