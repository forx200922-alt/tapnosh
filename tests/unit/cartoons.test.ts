import { afterEach, describe, expect, it, vi } from "vitest";
import { parseYoutubeId } from "../../src/shared/cartoons";
import { CARTOON_ACTIVE_LIMIT } from "../../src/shared/constants";
import { adminApi } from "../../src/server/admin/authentication";
import { checkYoutubeVideo } from "../../src/server/admin/cartoons";
import { publicRoutes } from "../../src/server/public/routes";
import { createD1Harness } from "../helpers/d1";

vi.mock("../../src/server/lib/auth", () => ({
  createAuth: () => ({ api: { getSession: async ({ headers }: { headers: Headers }) => {
    const id = headers.get("x-test-user");
    return id === null ? null : { user: { id } };
  } } }),
}));

const videoId = "Abc_def-123";
const base = "https://tapnosh.example";
const envFor = (DB: D1Database) => ({ DB, BASE_URL: base } as unknown as Env);
const mutation = (method: string, data?: unknown, user = "admin") => ({
  method, headers: { origin: base, "x-test-user": user, "content-type": "application/json" },
  ...(data === undefined ? {} : { body: JSON.stringify(data) }),
});
function seedUsers(sql: ReturnType<typeof createD1Harness>["sql"]) {
  const insert = sql.prepare('INSERT INTO user (id, name, email, role, createdAt, updatedAt) VALUES (?, ?, ?, ?, 1, 1)');
  insert.run("admin", "Admin", "admin@example.test", "admin");
  insert.run("owner", "Owner", "owner@example.test", "owner");
}
function seedVideo(sql: ReturnType<typeof createD1Harness>["sql"], index: number, active = 1, status = "ok") {
  sql.prepare("INSERT INTO cartoons (id, youtube_id, title, sort_order, is_active, status, last_checked_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1)")
    .run(`id-${index}`, String(index).padStart(11, "0"), `Video ${index}`, index, active, status);
}
afterEach(() => vi.unstubAllGlobals());

describe("YouTube links", () => {
  it.each([
    `https://www.youtube.com/watch?v=${videoId}&t=12`, `https://youtu.be/${videoId}?si=abc`,
    `https://youtube.com/shorts/${videoId}`, `https://m.youtube.com/embed/${videoId}`, `youtube.com/watch?v=${videoId}`,
  ])("extracts the ID from %s", (url) => expect(parseYoutubeId(url)).toBe(videoId));
  it.each([
    videoId, "javascript:alert(1)", `https://youtube.com.evil.test/watch?v=${videoId}`,
    `https://youtube.com@evil.test/watch?v=${videoId}`, "https://youtube.com/watch?v=short",
    `https://youtube.com/watch?v=${videoId}&v=${videoId}`, `https://youtu.be/${videoId}/extra`,
    `https://youtube.com/channel/${videoId}`, `https://youtube.com:444/embed/${videoId}`,
  ])("rejects %s", (url) => expect(parseYoutubeId(url)).toBeNull());
});

describe("cartoon administration", () => {
  it("uses Cloudflare-compatible redirects and treats redirects as temporary failures", async () => {
    const fetcher = vi.fn(async (_input: RequestInfo | URL, options?: RequestInit) => {
      expect(options?.redirect).toBe("manual");
      return Response.redirect("https://example.com/", 302);
    });
    expect(await checkYoutubeVideo(videoId, fetcher)).toEqual({ kind: "temporary" });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("requires an admin for every operation", async () => {
    const { sql, database } = createD1Harness();
    try {
      seedUsers(sql);
      for (const [path, method] of [["/cartoons", "GET"], ["/cartoons", "POST"], ["/cartoons/id", "PATCH"], ["/cartoons/id", "DELETE"], ["/cartoons/reorder", "POST"], ["/cartoons/check", "POST"]] as const) {
        const anonymous = await adminApi.request(path, { method }, envFor(database));
        const owner = await adminApi.request(path, mutation(method, method === "GET" ? undefined : {}, "owner"), envFor(database));
        expect(anonymous.status).toBe(401); expect(owner.status).toBe(403);
      }
    } finally { sql.close(); }
  });
  it("checks oEmbed on creation, limits active videos and handles reactivation", async () => {
    const { sql, database } = createD1Harness();
    try {
      seedUsers(sql);
      const fetcher = vi.fn(async () => Response.json({ title: "Official cartoon", html: "<iframe>ignored</iframe>" }));
      vi.stubGlobal("fetch", fetcher);
      const response = await adminApi.request("/cartoons", mutation("POST", { url: `https://youtu.be/${videoId}` }), envFor(database));
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({ data: { youtube_id: videoId, title: "Official cartoon", status: "ok" } });
      expect(fetcher).toHaveBeenCalledOnce();
      expect((await adminApi.request("/cartoons", mutation("POST", { url: `https://youtu.be/${videoId}` }), envFor(database))).status).toBe(409);
      for (let index = 1; index < CARTOON_ACTIVE_LIMIT; index++) seedVideo(sql, index);
      seedVideo(sql, 99, 0);
      expect((await adminApi.request("/cartoons", mutation("POST", { url: "https://youtu.be/abcdefghijk" }), envFor(database))).status).toBe(409);
      expect((await adminApi.request("/cartoons/id-99", mutation("PATCH", { is_active: true }), envFor(database))).status).toBe(409);
      expect(() => seedVideo(sql, 100)).toThrow();
      expect((await adminApi.request("/cartoons/id-1", mutation("PATCH", { title: "New title", is_active: false }), envFor(database))).status).toBe(200);
      expect((await adminApi.request("/cartoons/id-99", mutation("PATCH", { is_active: true }), envFor(database))).status).toBe(200);
    } finally { sql.close(); }
  });
  it("keeps status on network errors and marks confirmed broken links unavailable", async () => {
    const { sql, database } = createD1Harness();
    try {
      seedUsers(sql); seedVideo(sql, 1); seedVideo(sql, 2); seedVideo(sql, 3);
      vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(new Response(null, { status: 403 })));
      const response = await adminApi.request("/cartoons/check", mutation("POST"), envFor(database));
      expect(await response.json()).toEqual({ data: { temporary: 2 } });
      expect(sql.prepare("SELECT status, last_checked_at FROM cartoons ORDER BY sort_order").all()).toEqual([
        expect.objectContaining({ status: "unavailable", last_checked_at: expect.any(Number) }),
        expect.objectContaining({ status: "ok", last_checked_at: 1 }),
        expect.objectContaining({ status: "ok", last_checked_at: 1 }),
      ]);
    } finally { sql.close(); }
  });
  it("reorders only the complete list and deletes the selected video", async () => {
    const { sql, database } = createD1Harness();
    try {
      seedUsers(sql); seedVideo(sql, 1); seedVideo(sql, 2);
      const env = envFor(database);
      expect((await adminApi.request("/cartoons/reorder", mutation("POST", { ids: ["id-2"] }), env)).status).toBe(400);
      expect((await adminApi.request("/cartoons/reorder", mutation("POST", { ids: ["id-2", "id-1"] }), env)).status).toBe(200);
      expect(sql.prepare("SELECT id FROM cartoons ORDER BY sort_order").all()).toEqual([{ id: "id-2" }, { id: "id-1" }]);
      expect((await adminApi.request("/cartoons/id-2", mutation("DELETE"), env)).status).toBe(200);
      expect(sql.prepare("SELECT id FROM cartoons").all()).toEqual([{ id: "id-1" }]);
    } finally { sql.close(); }
  });
});

describe("public cartoons", () => {
  it("returns only ordered active available videos for live pages with Kids' Corner", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.exec(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, pack_premium, created_at)
        VALUES ('a', 'Cafe', 'Owner', '000', 'monthly', 'trial', '2099-01-01', 1, 1, 1)`);
      const insert = sql.prepare("INSERT INTO restaurants (id, account_id, name, slug, blocks, created_at) VALUES (?, 'a', 'Cafe', ?, ?, 1)");
      insert.run("r", "cafe", JSON.stringify([{ key: "kids_corner", enabled: true }]));
      insert.run("r2", "no-kids", JSON.stringify([{ key: "kids_corner", enabled: false }]));
      seedVideo(sql, 2); seedVideo(sql, 1); seedVideo(sql, 3, 0); seedVideo(sql, 4, 1, "unavailable");
      const response = await publicRoutes.request("/restaurants/cafe/cartoons", {}, envFor(database));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: [
        { youtube_id: "00000000001", title: "Video 1" }, { youtube_id: "00000000002", title: "Video 2" },
      ] });
      expect((await publicRoutes.request("/restaurants/no-kids/cartoons", {}, envFor(database))).status).toBe(404);
      expect((await publicRoutes.request("/restaurants/missing/cartoons", {}, envFor(database))).status).toBe(404);
      sql.exec("UPDATE accounts SET manual_paused = 1 WHERE id = 'a'");
      expect((await publicRoutes.request("/restaurants/cafe/cartoons", {}, envFor(database))).status).toBe(404);
    } finally { sql.close(); }
  });
});
