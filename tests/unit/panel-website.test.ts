import { afterAll, expect, it } from "vitest";
import { Hono } from "hono";
import { createWebsitePageRoutes } from "../../src/server/admin/website";
import { createD1Harness } from "../helpers/d1";

const harness = createD1Harness();
afterAll(() => harness.sql.close());

it("only allows an owner to read and update their restaurant website", async () => {
  harness.sql.exec(`INSERT INTO user (id,name,email,createdAt,updatedAt,role) VALUES ('owner','Owner','owner@example.invalid',1,1,'owner');
    INSERT INTO accounts (id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,created_at) VALUES ('a','A','A','03000000000','monthly','trial','2099-01-01',1,1), ('b','B','B','03000000000','monthly','trial','2099-01-01',1,1);
    INSERT INTO restaurants (id,account_id,name,slug,created_at) VALUES ('ra','a','A','a',1), ('rb','b','B','b',1);`);
  const app = new Hono<{ Bindings: Env; Variables: { actor: { id: string; accountId: string; role: string } } }>();
  app.use("*", async (context, next) => { context.set("actor", { id: "owner", accountId: "a", role: "owner" }); await next(); });
  app.route("/", createWebsitePageRoutes(true));
  const env = { DB: harness.database } as Env;
  expect((await app.request("/restaurants/ra/page", {}, env)).status).toBe(200);
  expect((await app.request("/restaurants/rb/page", {}, env)).status).toBe(404);
  const patch = { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Changed" }) };
  expect((await app.request("/restaurants/rb/page", patch, env)).status).toBe(404);
  expect((await app.request("/restaurants/ra/page", patch, env)).status).toBe(200);
  expect(harness.sql.prepare("SELECT name FROM restaurants WHERE id='rb'").get()).toEqual({ name: "B" });
});
