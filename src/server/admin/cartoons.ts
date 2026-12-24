import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { CartoonCreateSchema, CartoonIdSchema, CartoonReorderSchema, CartoonSchema, CartoonTitleSchema, CartoonUpdateSchema, parseYoutubeId } from "../../shared/cartoons";
import { CARTOON_ACTIVE_LIMIT, CARTOON_CHECK_CONCURRENCY, CARTOON_CHECK_TIMEOUT_MS } from "../../shared/constants";
import { createUlid } from "../../shared/ids";
import { nowTimestamp } from "../../shared/time";
import { cartoons } from "../lib/schema";

export const adminCartoonRoutes = new Hono<{ Bindings: Env }>();
const OembedSchema = z.object({ title: CartoonTitleSchema });
type LinkCheck = { kind: "ok"; title: string } | { kind: "unavailable" } | { kind: "temporary" };

export async function checkYoutubeVideo(id: string, fetcher: typeof fetch = fetch): Promise<LinkCheck> {
  const endpoint = new URL("https://www.youtube.com/oembed");
  endpoint.searchParams.set("url", `https://www.youtube.com/watch?v=${id}`);
  endpoint.searchParams.set("format", "json");
  try {
    // Cloudflare Workers supports manual/follow redirects. Never follow an
    // upstream redirect away from the fixed YouTube endpoint.
    const response = await fetcher(endpoint, { signal: AbortSignal.timeout(CARTOON_CHECK_TIMEOUT_MS), redirect: "manual" });
    // A 403 can come from an intermediary or temporary request blocking.
    if ([400, 401, 404, 410].includes(response.status)) return { kind: "unavailable" };
    if (!response.ok) return { kind: "temporary" };
    const parsed = OembedSchema.safeParse(await response.json());
    return parsed.success ? { kind: "ok", title: parsed.data.title } : { kind: "temporary" };
  } catch { return { kind: "temporary" }; }
}

function serialize(row: typeof cartoons.$inferSelect) {
  return CartoonSchema.parse({ id: row.id, youtube_id: row.youtubeId, title: row.title, sort_order: row.sortOrder,
    is_active: row.isActive, status: row.status, last_checked_at: row.lastCheckedAt.getTime(),
    created_at: row.createdAt.getTime(), updated_at: row.updatedAt.getTime() });
}
function failure(code: string, status: number) { return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } }); }
async function body(request: Request): Promise<unknown> { try { return await request.json(); } catch { return null; } }
async function rows(database: D1Database) {
  return drizzle(database).select().from(cartoons).orderBy(asc(cartoons.sortOrder), asc(cartoons.id)).all();
}

adminCartoonRoutes.get("/cartoons", async (context) => context.json({ data: { items: (await rows(context.env.DB)).map(serialize), active_limit: CARTOON_ACTIVE_LIMIT } }, 200, { "Cache-Control": "no-store" }));

adminCartoonRoutes.post("/cartoons", async (context) => {
  const input = CartoonCreateSchema.safeParse(await body(context.req.raw));
  const id = input.success ? parseYoutubeId(input.data.url) : null;
  if (id === null) return failure("invalid_youtube_link", 400);
  const existing = await rows(context.env.DB);
  if (existing.some((row) => row.youtubeId === id)) return failure("duplicate_video", 409);
  if (existing.filter((row) => row.isActive).length >= CARTOON_ACTIVE_LIMIT) return failure("cartoon_active_limit", 409);
  const check = await checkYoutubeVideo(id);
  if (check.kind !== "ok") return failure(check.kind === "unavailable" ? "video_unavailable" : "video_check_failed", 422);
  const now = nowTimestamp();
  const row = { id: createUlid(now), youtubeId: id, title: check.title, sortOrder: existing.reduce((max, item) => Math.max(max, item.sortOrder + 1), 0),
    isActive: true, status: "ok" as const, lastCheckedAt: new Date(now), createdAt: new Date(now), updatedAt: new Date(now) };
  try { await drizzle(context.env.DB).insert(cartoons).values(row).run(); }
  catch (error) {
    const current = await rows(context.env.DB);
    if (current.some((item) => item.youtubeId === id)) return failure("duplicate_video", 409);
    if (current.filter((item) => item.isActive).length >= CARTOON_ACTIVE_LIMIT) return failure("cartoon_active_limit", 409);
    throw error;
  }
  return context.json({ data: serialize(row) }, 201);
});

adminCartoonRoutes.patch("/cartoons/:id", async (context) => {
  const id = CartoonIdSchema.safeParse(context.req.param("id"));
  const input = CartoonUpdateSchema.safeParse(await body(context.req.raw));
  if (!id.success || !input.success) return failure("invalid_request", 400);
  const existing = await rows(context.env.DB);
  const row = existing.find((item) => item.id === id.data);
  if (!row) return failure("not_found", 404);
  if (input.data.is_active && !row.isActive && existing.filter((item) => item.isActive).length >= CARTOON_ACTIVE_LIMIT) return failure("cartoon_active_limit", 409);
  const changes = { ...(input.data.title === undefined ? {} : { title: input.data.title }),
    ...(input.data.is_active === undefined ? {} : { isActive: input.data.is_active }), updatedAt: new Date(nowTimestamp()) };
  try { await drizzle(context.env.DB).update(cartoons).set(changes).where(eq(cartoons.id, id.data)).run(); }
  catch (error) {
    if ((await rows(context.env.DB)).filter((item) => item.isActive).length >= CARTOON_ACTIVE_LIMIT) return failure("cartoon_active_limit", 409);
    throw error;
  }
  return context.json({ data: serialize({ ...row, ...changes }) });
});

adminCartoonRoutes.post("/cartoons/reorder", async (context) => {
  const input = CartoonReorderSchema.safeParse(await body(context.req.raw));
  if (!input.success) return failure("invalid_request", 400);
  const existing = await rows(context.env.DB);
  const ids = new Set(existing.map((row) => row.id));
  if (input.data.ids.length !== ids.size || input.data.ids.some((id) => !ids.has(id))) return failure("invalid_request", 400);
  const db = drizzle(context.env.DB);
  const updatedAt = new Date(nowTimestamp());
  const updates = input.data.ids.map((id, sortOrder) => db.update(cartoons).set({ sortOrder, updatedAt }).where(eq(cartoons.id, id)));
  if (updates.length > 0) await db.batch(updates as [typeof updates[number], ...typeof updates[number][]]);
  return context.json({ data: { reordered: true } });
});

adminCartoonRoutes.delete("/cartoons/:id", async (context) => {
  const id = CartoonIdSchema.safeParse(context.req.param("id"));
  if (!id.success) return failure("invalid_request", 400);
  if (!(await rows(context.env.DB)).some((row) => row.id === id.data)) return failure("not_found", 404);
  await drizzle(context.env.DB).delete(cartoons).where(eq(cartoons.id, id.data)).run();
  return context.json({ data: { deleted: true } });
});

adminCartoonRoutes.post("/cartoons/check", async (context) => {
  const existing = await rows(context.env.DB);
  let temporary = 0;
  const db = drizzle(context.env.DB);
  // Bound concurrent requests while keeping a slow link from delaying the entire list.
  for (let start = 0; start < existing.length; start += CARTOON_CHECK_CONCURRENCY) {
    const batch = existing.slice(start, start + CARTOON_CHECK_CONCURRENCY);
    const checks = await Promise.all(batch.map(async (row) => ({ row, check: await checkYoutubeVideo(row.youtubeId) })));
    for (const { row, check } of checks) {
      if (check.kind === "temporary") { temporary += 1; continue; }
      const now = new Date(nowTimestamp());
      await db.update(cartoons).set({ status: check.kind === "ok" ? "ok" : "unavailable", lastCheckedAt: now, updatedAt: now }).where(eq(cartoons.id, row.id)).run();
    }
  }
  return context.json({ data: { temporary } });
});
