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
