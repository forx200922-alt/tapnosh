import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { createUlid } from "../../shared/ids";
import { devices, phaseOneSchema } from "../lib/schema";

export const DEVICE_COOKIE = "tn_device";
const DEVICE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/u;

export type ResolvedDevice = { id: string; token: string; created: boolean };

export async function issueOrResolveDevice(request: Request, database: D1Database, suppliedToken?: string): Promise<ResolvedDevice> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const token = suppliedToken ?? readCookie(request.headers.get("cookie"), DEVICE_COOKIE);
  if (token !== undefined && DEVICE_TOKEN_PATTERN.test(token)) {
    const tokenHash = await hashDeviceToken(token);
    const existing = await db.select({ id: devices.id }).from(devices).where(eq(devices.tokenHash, tokenHash)).get();
    if (existing !== undefined) {
      await database.prepare("UPDATE devices SET last_seen = ? WHERE id = ?").bind(Date.now(), existing.id).run();
      return { id: existing.id, token, created: false };
    }
  }

  const newToken = randomToken();
  const id = createUlid();
  const now = Date.now();
  await database.prepare("INSERT INTO devices (id, token_hash, first_seen, last_seen) VALUES (?, ?, ?, ?)")
    .bind(id, await hashDeviceToken(newToken), now, now).run();
  return { id, token: newToken, created: true };
}

export async function findDevice(request: Request, database: D1Database): Promise<{ id: string; token: string } | null> {
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.match(/^Bearer ([A-Za-z0-9_-]{22})$/u)?.[1];
  const token = bearer ?? readCookie(request.headers.get("cookie"), DEVICE_COOKIE);
  if (token === undefined || !DEVICE_TOKEN_PATTERN.test(token)) return null;
  const tokenHash = await hashDeviceToken(token);
  const db = drizzle(database, { schema: phaseOneSchema });
  const existing = await db.select({ id: devices.id }).from(devices).where(eq(devices.tokenHash, tokenHash)).get();
  if (existing === undefined) return null;
  const now = Date.now();
  await database.prepare("UPDATE devices SET last_seen = ? WHERE id = ?").bind(now, existing.id).run();
  return { id: existing.id, token };
}

export function deviceCookie(token: string): string {
  return `${DEVICE_COOKIE}=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;
}

export async function hashDeviceToken(token: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (cookieHeader === null) return undefined;
  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator >= 0 && cookie.slice(0, separator).trim() === name) return cookie.slice(separator + 1).trim();
  }
  return undefined;
}
