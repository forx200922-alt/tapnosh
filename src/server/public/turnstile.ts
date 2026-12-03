import { z } from "zod";

const TurnstileResponseSchema = z.object({ success: z.boolean() });

export async function createTurnstileSession(deviceId: string, secret: string): Promise<string> {
  const payload = toBase64Url(new TextEncoder().encode(deviceId));
  return `${payload}.${await sign(payload, secret)}`;
}

export async function verifyTurnstileSession(value: string | undefined, deviceId: string, secret: string): Promise<boolean> {
  if (value === undefined || secret.length === 0) return false;
  const [payload, signature, extra] = value.split(".");
  if (payload === undefined || signature === undefined || extra !== undefined) return false;
  if (!constantTimeEqual(signature, await sign(payload, secret))) return false;
  try { return new TextDecoder().decode(fromBase64Url(payload)) === deviceId; }
  catch { return false; }
}

async function sign(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

function toBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

export async function verifyTurnstile(token: string, ip: string | null, secret: string): Promise<boolean> {
  if (token.length === 0 || secret.length === 0) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip !== null) body.set("remoteip", ip);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!response.ok) return false;
    const payload: unknown = await response.json();
    return TurnstileResponseSchema.safeParse(payload).success && TurnstileResponseSchema.parse(payload).success;
  } catch {
    return false;
  }
}
