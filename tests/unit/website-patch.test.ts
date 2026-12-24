import { afterAll, afterEach, expect, it } from "vitest";
import { Hono } from "hono";
import { websiteRoutes } from "../../src/server/admin/website";
import type { AdminActor } from "../../src/server/admin/authentication";
import { createD1Harness } from "../helpers/d1";
import { WebsitePatchSchema } from "../../src/shared/website";

const harness = createD1Harness();
afterAll(() => harness.sql.close());
// Audit rows retain a foreign key to the authenticated actor.
harness.sql.exec("INSERT INTO user (id,name,email,createdAt,updatedAt,role) VALUES ('test-admin','Admin','admin@example.invalid',1,1,'admin');");
afterEach(() => { harness.sql.exec("DELETE FROM audit_log; DELETE FROM restaurants; DELETE FROM accounts;"); });
it("patches only changed fields and retains images and other sections", async () => {
  harness.sql.exec(`INSERT INTO accounts (id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,created_at) VALUES ('a','Test','Test','03000000000','monthly','trial','2099-01-01',1,1);
    INSERT INTO restaurants (id,account_id,name,slug,tagline,logo_key,cover_key,social,created_at) VALUES ('r','a','Before','test','Keep me','logo.webp','cover.webp','[]',1);`);
  const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
  app.use("*", async (c, next) => { c.set("actor", { id: "test-admin", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
  app.route("/", websiteRoutes);
  const response = await app.request("/restaurants/r/page", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "After" }) }, { DB: harness.database } as Env);
  expect(response.status).toBe(200);
  expect(harness.sql.prepare("SELECT name,tagline,logo_key,cover_key,social FROM restaurants WHERE id='r'").get()).toEqual({ name: "After", tagline: "Keep me", logo_key: "logo.webp", cover_key: "cover.webp", social: "[]" });
});
it("accepts the coordinate representation returned by the editor GET", () => {
  expect(WebsitePatchSchema.safeParse({ google_map_location: "24.8,67.1" }).success).toBe(true);
  expect(WebsitePatchSchema.safeParse({ google_map_location: "invalid" }).success).toBe(false);
});
