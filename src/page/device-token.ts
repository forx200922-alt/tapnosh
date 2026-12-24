import { z } from "zod";

const STORAGE_KEY = "tapnosh-device-token";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/u;
const DeviceResponseSchema = z.object({ data: z.object({ token: z.string().regex(TOKEN_PATTERN) }) });
let bootstrap: Promise<string> | undefined;

// Share one request between page initialization and any concurrent heart taps.
export function ensureDeviceToken(): Promise<string> {
  if (bootstrap !== undefined) return bootstrap;
  bootstrap = initializeDevice().catch((error: unknown) => { bootstrap = undefined; throw error; });
  return bootstrap;
}

async function initializeDevice(): Promise<string> {
  const saved = await loadToken();
  const response = await fetch("/api/public/heart-device", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saved === null ? {} : { token: saved }),
  });
  const result: unknown = await response.json();
  const parsed = DeviceResponseSchema.safeParse(result);
  if (!response.ok || !parsed.success) throw new Error("device_failed");
  const token = parsed.data.data.token;
  try { localStorage.setItem(STORAGE_KEY, token); } catch { /* Storage can be disabled. The cookie remains available. */ }
  await accessTokenStore(token);
  return token;
}

async function loadToken(): Promise<string | null> {
  try {
    const local = localStorage.getItem(STORAGE_KEY);
    if (local !== null && TOKEN_PATTERN.test(local)) return local;
  } catch { /* Try IndexedDB. */ }
  const stored = await accessTokenStore();
  return stored !== null && TOKEN_PATTERN.test(stored) ? stored : null;
}

function accessTokenStore(token?: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open("tapnosh-device", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("tokens");
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("tokens")) { database.close(); resolve(null); return; }
        const transaction = database.transaction("tokens", token === undefined ? "readonly" : "readwrite");
        const store = transaction.objectStore("tokens");
        const operation = token === undefined ? store.get("device") : store.put(token, "device");
        transaction.oncomplete = () => { const value: unknown = operation.result; database.close(); resolve(typeof value === "string" ? value : null); };
        transaction.onerror = transaction.onabort = () => { database.close(); resolve(null); };
      };
    } catch { resolve(null); }
  });
}
