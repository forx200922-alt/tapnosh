export type StorageMetadata = {
  contentType: string;
  cacheControl?: string;
};

export type StoredObject = {
  key: string;
  body: ReadableStream<Uint8Array>;
  contentType: string | null;
  cacheControl: string | null;
  etag: string;
  size: number;
};

export type ListedObject = { key: string; size: number; etag: string };
export type StorageList = { objects: ListedObject[]; truncated: boolean; cursor: string | null };

export interface Storage {
  put(key: string, bytes: Uint8Array, metadata: StorageMetadata): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
  list(prefix?: string, cursor?: string, limit?: number): Promise<StorageList>;
}

export function createMediaStorage(env: { MEDIA?: R2Bucket; DB: D1Database }): Storage {
  const legacy = createD1Storage(env.DB);
  if (env.MEDIA === undefined) return legacy;
  const r2 = createR2Storage(env.MEDIA);
  return { ...r2, async get(key) { return await r2.get(key) ?? await legacy.get(key); }, async delete(key) { await r2.delete(key); await legacy.delete(key); } };
}

export function createD1Storage(db: D1Database): Storage {
  return {
    async put(key, bytes, metadata) {
      const etag = await digest(bytes);
      await db.prepare(
        "INSERT INTO media_objects (key, bytes, content_type, cache_control, etag, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET bytes = excluded.bytes, content_type = excluded.content_type, cache_control = excluded.cache_control, etag = excluded.etag, size = excluded.size, created_at = excluded.created_at",
      ).bind(key, bytes, metadata.contentType, metadata.cacheControl ?? null, etag, bytes.byteLength, Date.now()).run();
    },
    async get(key) {
      const row = await db.prepare(
        "SELECT key, bytes, content_type, cache_control, etag, size FROM media_objects WHERE key = ?",
      ).bind(key).first<{ key: string; bytes: ArrayBuffer | number[]; content_type: string; cache_control: string | null; etag: string; size: number }>();
      if (row === null) return null;
      const raw = row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : new Uint8Array(row.bytes);
      const bodyBytes = new Uint8Array(raw.byteLength);
      bodyBytes.set(raw);
      const body = new Blob([bodyBytes.buffer], { type: row.content_type }).stream() as ReadableStream<Uint8Array>;
      return {
        key: row.key,
        body,
        contentType: row.content_type,
        cacheControl: row.cache_control,
        etag: row.etag,
        size: row.size,
      };
    },
    async delete(key) {
      await db.prepare("DELETE FROM media_objects WHERE key = ?").bind(key).run();
    },
    async list(prefix = "", cursor, limit = 1000) {
      const rows = await db.prepare(
        "SELECT key, size, etag FROM media_objects WHERE key LIKE ? AND (? IS NULL OR key > ?) ORDER BY key ASC LIMIT ?",
      ).bind(`${prefix}%`, cursor ?? null, cursor ?? null, limit + 1).all<ListedObject>();
      const items = rows.results.slice(0, limit);
      const truncated = rows.results.length > limit;
      return {
        objects: items,
        truncated,
        cursor: truncated ? items.at(-1)?.key ?? null : null,
      };
    },
  };
}

export function createR2Storage(bucket: R2Bucket): Storage {
  return {
    async put(key, bytes, metadata) {
      await bucket.put(key, bytes, { httpMetadata: { contentType: metadata.contentType, ...(metadata.cacheControl === undefined ? {} : { cacheControl: metadata.cacheControl }) } });
    },
    async get(key) {
      const object = await bucket.get(key);
      if (object === null) return null;
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      return {
        key: object.key,
        body: object.body,
        contentType: headers.get("content-type"),
        cacheControl: headers.get("cache-control"),
        etag: object.httpEtag,
        size: object.size,
      };
    },
    async delete(key) {
      await bucket.delete(key);
    },
    async list(prefix = "", cursor, limit = 1000) {
      const result = await bucket.list({ prefix, limit, ...(cursor === undefined ? {} : { cursor }) });
      return {
        objects: result.objects.map((object) => ({ key: object.key, size: object.size, etag: object.httpEtag })),
        truncated: result.truncated,
        cursor: result.truncated ? result.cursor ?? null : null,
      };
    },
  };
}

/** In-memory storage fake for unit tests. Local Worker development uses Wrangler's R2 emulator. */
export function createMemoryStorage(): Storage {
  const objects = new Map<string, { bytes: Uint8Array; metadata: StorageMetadata; etag: string }>();
  return {
    async put(key, bytes, metadata) {
      const copy = bytes.slice();
      objects.set(key, { bytes: copy, metadata: { ...metadata }, etag: await digest(copy) });
    },
    async get(key) {
      const stored = objects.get(key);
      if (!stored) return null;
      const bodyBytes = new Uint8Array(stored.bytes.byteLength);
      bodyBytes.set(stored.bytes);
      const body = new Blob([bodyBytes.buffer], { type: stored.metadata.contentType }).stream() as ReadableStream<Uint8Array>;
      return {
        key,
        body,
        contentType: stored.metadata.contentType,
        cacheControl: stored.metadata.cacheControl ?? null,
        etag: stored.etag,
        size: stored.bytes.byteLength,
      };
    },
    async delete(key) { objects.delete(key); },
    async list(prefix = "", cursor, limit = 1000) {
      const keys = [...objects.keys()].filter((key) => key.startsWith(prefix)).sort();
      const offset = cursor === undefined ? 0 : Math.max(0, keys.findIndex((key) => key === cursor) + 1);
      const page = keys.slice(offset, offset + limit);
      const truncated = offset + page.length < keys.length;
      return {
        objects: page.map((key) => {
          const stored = objects.get(key)!;
          return { key, size: stored.bytes.byteLength, etag: stored.etag };
        }),
        truncated,
        cursor: truncated ? page.at(-1) ?? null : null,
      };
    },
  };
}

async function digest(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const hash = await crypto.subtle.digest("SHA-256", copy.buffer);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
