import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { adminSupportRoutes } from "../../src/server/admin/support";
import { createD1Harness } from "../helpers/d1";

const app = new Hono<{ Bindings: Env }>().route("/support", adminSupportRoutes);

describe("admin support inbox", () => {
  let close: (() => void) | undefined;
  afterEach(() => { close?.(); close = undefined; });

  it("lists, marks as read, saves internal notes, and persists resolved status", async () => {
    const { sql, database } = createD1Harness(); close = () => sql.close();
    sql.prepare(`INSERT INTO support_messages (id, name, restaurant_name, phone, email, subject, message, status, created_at)
      VALUES ('message-1', 'Amina', 'Cafe Noor', '03001234567', NULL, 'Menu update', 'Please help me update the menu.', 'new', 1798761600000)`).run();
    const environment = { DB: database } as Env;

    const list = await app.request("/support?status=new&q=Menu", {}, environment);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({ data: { total: 1, items: [{ id: "message-1", status: "new", restaurant_name: "Cafe Noor" }] } });
    expect(await (await app.request("/support/unread-count", {}, environment)).json()).toEqual({ data: { count: 1 } });

    const detail = await app.request("/support/message-1", {}, environment);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ data: { status: "read", message: "Please help me update the menu." } });
    expect(await (await app.request("/support/unread-count", {}, environment)).json()).toEqual({ data: { count: 0 } });

    const update = await app.request("/support/message-1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "resolved", internal_note: "Sent menu instructions." }) }, environment);
    expect(update.status).toBe(200);
    expect(sql.prepare("SELECT status, internal_note FROM support_messages WHERE id='message-1'").get()).toEqual({ status: "resolved", internal_note: "Sent menu instructions." });
  });
});
