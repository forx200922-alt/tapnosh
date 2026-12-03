import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
const workerUrl = new URL("../../src/page/service-worker.ts", import.meta.url);
describe("game service worker privacy policy", () => {
  it("only caches diner app assets and explicitly allowed game photos", async () => {
    const script = await readFile(workerUrl, "utf8");
    expect(script).toContain("url.pathname.startsWith(`${APP_BASE}assets/`)");
    expect(script).toContain("gamePhotos.has(url.href)");
    expect(script).toContain("urls: z.array(z.string().url()).max(12)");
  });
  it("excludes API, Admin, Panel and cookie-bearing responses", async () => {
    const script = await readFile(workerUrl, "utf8");
    expect(script).toContain("path.startsWith(\"/api/\")");
    expect(script).toContain("path.startsWith(\"/admin/\")");
    expect(script).toContain("path.startsWith(\"/panel/\")");
    expect(script).toContain("!response.headers.has(\"Set-Cookie\")");
    expect(script).toContain("credentials: \"omit\"");
  });
});
