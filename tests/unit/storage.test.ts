import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../../src/server/lib/storage";

describe("photo storage contract fake", () => {
  it("puts, gets, lists by prefix and deletes objects", async () => {
    const storage = createMemoryStorage();
    const bytes = new TextEncoder().encode("RIFF0000WEBP");
    await storage.put("restaurants/r1/cover/a.webp", bytes, { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" });
    await storage.put("restaurants/r2/logo/b.webp", bytes, { contentType: "image/webp" });

    const object = await storage.get("restaurants/r1/cover/a.webp");
    expect(object?.contentType).toBe("image/webp");
    expect(object?.cacheControl).toBe("public, max-age=31536000, immutable");
    expect(new TextDecoder().decode(await new Response(object?.body).arrayBuffer())).toBe("RIFF0000WEBP");
    expect(await storage.list("restaurants/r1")).toMatchObject({ objects: [{ key: "restaurants/r1/cover/a.webp" }], truncated: false });

    await storage.delete("restaurants/r1/cover/a.webp");
    expect(await storage.get("restaurants/r1/cover/a.webp")).toBeNull();
  });
});
