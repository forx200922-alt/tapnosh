import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AdminActor } from "../../src/server/admin/authentication";
import { adminRiddleRoutes } from "../../src/server/admin/riddles";
import { createD1Harness } from "../helpers/d1";

const content = {
  question_en: "What has keys but cannot open a lock?", question_ru: "Kis cheez ke paas keys hain?",
  options_en: ["A piano", "A window", "A book", "A clock"], options_ru: ["Piano", "Khirkhi", "Kitab", "Ghadi"],
  correct_index: 0, hint_en: "It makes music.", hint_ru: "Yeh music bajata hai.", explanation_en: "A piano has musical keys.", explanation_ru: "Piano ki keys music ke liye hoti hain.",
  category: "general", difficulty: "easy", active: true,
};

describe("admin riddles", () => {
  it("validates and previews imports, detects duplicates, and commits valid rows", async () => {
    const { sql, database } = createD1Harness();
    try {
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/", adminRiddleRoutes);
      const item = { ...content };
      const payload = JSON.stringify({ format: "json", content: JSON.stringify([content, item]) });
      const preview = await app.request("http://localhost/riddles/import/preview", { method: "POST", headers: { "content-type": "application/json" }, body: payload }, { DB: database } as Env);
      expect(preview.status).toBe(200);
      expect((await preview.json() as { data: { valid_count: number; duplicate_rows: number[]; imported_count: number; committed: boolean } }).data).toMatchObject({ valid_count: 1, duplicate_rows: [2], imported_count: 0, committed: false });
      const imported = await app.request("http://localhost/riddles/import", { method: "POST", headers: { "content-type": "application/json" }, body: payload }, { DB: database } as Env);
      expect((await imported.json() as { data: { imported_count: number; committed: boolean } }).data).toMatchObject({ imported_count: 1, committed: true });
      const listed = await app.request("http://localhost/riddles", {}, { DB: database } as Env);
      expect((await listed.json() as { data: { items: unknown[] } }).data.items).toHaveLength(1);
      const invalid = await app.request("http://localhost/riddles/import/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ format: "json", content: "[{\"question_en\":\"bad\"}]" }) }, { DB: database } as Env);
      expect(invalid.status).toBe(400);
    } finally { sql.close(); }
  });
});
