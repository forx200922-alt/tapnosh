import { Hono } from "hono";
import { z } from "zod";
import { getPanelRestaurantAccess, type PanelActor } from "./access";
import { createUlid } from "../../shared/ids";

type SpinPanelEnvironment = { Bindings: Env; Variables: { actor: PanelActor } };
export const panelSpinPrizeRoutes = new Hono<SpinPanelEnvironment>();
const PrizeInputSchema = z.strictObject({ name: z.string().trim().min(1).max(80), weight: z.number().int().min(1).max(100), daily_cap: z.number().int().min(1).max(200).nullable(), is_try_again: z.boolean(), active: z.boolean() });

panelSpinPrizeRoutes.get("/:restaurantId/spin-prizes", async (context) => {
  const access = await getPanelRestaurantAccess(context.env.DB, context.req.param("restaurantId"), context.get("actor").accountId, "daily_spin");
  if (!access.ok) return apiError(access.code, access.code === "not_found" ? 404 : 403);
  await ensureTryAgain(context.env.DB, access.restaurant.id);
  const result = await context.env.DB.prepare("SELECT id, name, weight, daily_cap, is_try_again, active, sort FROM spin_prizes WHERE restaurant_id = ? ORDER BY sort, created_at")
    .bind(access.restaurant.id).all<PrizeRecord>();
  return context.json({ data: { prizes: (result.results ?? []).map((row) => ({ ...row, is_try_again: Boolean(row.is_try_again), active: Boolean(row.active) })) } });
});

panelSpinPrizeRoutes.post("/:restaurantId/spin-prizes", async (context) => {
  const parsed = PrizeInputSchema.safeParse(await json(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, context.req.param("restaurantId"), context.get("actor").accountId, "daily_spin");
  if (!access.ok) return apiError(access.code, access.code === "not_found" ? 404 : 403);
  const counts = await activeCounts(context.env.DB, access.restaurant.id);
  if ((parsed.data.active && counts.total >= 8) || (parsed.data.active && !parsed.data.is_try_again && counts.real >= 4)) return apiError("prize_limit_reached", 409);
  const now = Date.now();
  const id = createUlid(now);
  await context.env.DB.prepare("INSERT INTO spin_prizes (id, restaurant_id, name, weight, daily_cap, is_try_again, active, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, access.restaurant.id, parsed.data.name, parsed.data.weight, parsed.data.daily_cap, Number(parsed.data.is_try_again), Number(parsed.data.active), counts.total, now, now).run();
  return context.json({ data: { id } }, 201);
});

panelSpinPrizeRoutes.put("/:restaurantId/spin-prizes/:id", async (context) => {
  const parsed = PrizeInputSchema.safeParse(await json(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, context.req.param("restaurantId"), context.get("actor").accountId, "daily_spin");
  if (!access.ok) return apiError(access.code, access.code === "not_found" ? 404 : 403);
  const id = context.req.param("id");
  const existing = await context.env.DB.prepare("SELECT id, is_try_again, active FROM spin_prizes WHERE id = ? AND restaurant_id = ?").bind(id, access.restaurant.id).first<PrizeRecord>();
  if (existing === null) return apiError("not_found", 404);
  if (Boolean(existing.is_try_again) !== parsed.data.is_try_again) return apiError("invalid_request", 400);
  const counts = await activeCounts(context.env.DB, access.restaurant.id);
  if (parsed.data.active && !Boolean(existing.active) && (counts.total >= 8 || (!parsed.data.is_try_again && counts.real >= 4))) return apiError("prize_limit_reached", 409);
  if (Boolean(existing.is_try_again) && parsed.data.active === false) {
    const another = await context.env.DB.prepare("SELECT id FROM spin_prizes WHERE restaurant_id = ? AND active = 1 AND is_try_again = 1 AND id != ? LIMIT 1").bind(access.restaurant.id, id).first<{ id: string }>();
    if (another === null) return apiError("try_again_required", 409);
  }
  await context.env.DB.prepare("UPDATE spin_prizes SET name = ?, weight = ?, daily_cap = ?, active = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?")
    .bind(parsed.data.name, parsed.data.weight, parsed.data.daily_cap, Number(parsed.data.active), Date.now(), id, access.restaurant.id).run();
  return context.json({ data: { saved: true } });
});

panelSpinPrizeRoutes.delete("/:restaurantId/spin-prizes/:id", async (context) => {
  const access = await getPanelRestaurantAccess(context.env.DB, context.req.param("restaurantId"), context.get("actor").accountId, "daily_spin");
  if (!access.ok) return apiError(access.code, access.code === "not_found" ? 404 : 403);
  const id = context.req.param("id");
  const prize = await context.env.DB.prepare("SELECT id, is_try_again FROM spin_prizes WHERE id = ? AND restaurant_id = ?").bind(id, access.restaurant.id).first<PrizeRecord>();
  if (prize === null) return apiError("not_found", 404);
  if (Boolean(prize.is_try_again)) {
    const other = await context.env.DB.prepare("SELECT id FROM spin_prizes WHERE restaurant_id = ? AND active = 1 AND is_try_again = 1 AND id != ? LIMIT 1").bind(access.restaurant.id, id).first<{ id: string }>();
    if (other === null) return apiError("try_again_required", 409);
  }
  const won = await context.env.DB.prepare("SELECT id FROM vouchers WHERE prize_id = ? LIMIT 1").bind(id).first<{ id: string }>();
  if (won !== null) return apiError("prize_has_vouchers", 409);
  await context.env.DB.prepare("DELETE FROM spin_prizes WHERE id = ? AND restaurant_id = ?").bind(id, access.restaurant.id).run();
  return context.json({ data: { deleted: true } });
});

async function ensureTryAgain(database: D1Database, restaurantId: string) {
  const existing = await database.prepare("SELECT id FROM spin_prizes WHERE restaurant_id = ? AND is_try_again = 1 LIMIT 1").bind(restaurantId).first<{ id: string }>();
  if (existing !== null) return;
  const now = Date.now();
  await database.prepare("INSERT INTO spin_prizes (id, restaurant_id, name, weight, daily_cap, is_try_again, active, sort, created_at, updated_at) VALUES (?, ?, ?, 1, NULL, 1, 1, 0, ?, ?)")
    .bind(createUlid(now), restaurantId, "Try again", now, now).run();
}
async function activeCounts(database: D1Database, restaurantId: string) {
  const row = await database.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN is_try_again = 0 THEN 1 ELSE 0 END) AS real FROM spin_prizes WHERE restaurant_id = ? AND active = 1").bind(restaurantId).first<{ total: number; real: number | null }>();
  return { total: row?.total ?? 0, real: row?.real ?? 0 };
}
async function json(request: Request): Promise<unknown> { try { return await request.json(); } catch { return null; } }
function apiError(code: string, status: number) { return Response.json({ error: { code } }, { status }); }
type PrizeRecord = { id: string; is_try_again: number; active: number; [key: string]: unknown };
