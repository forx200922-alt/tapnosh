import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { GamesEnabledSchema, GamesSelectionResponseSchema, premiumGames } from "../../shared/game-access";
import { en } from "../../shared/i18n/en";
import { phaseOneSchema, restaurants } from "../lib/schema";
import { getPanelRestaurantAccess, type PanelActor } from "./access";
type EnvContext = { Bindings: Env; Variables: { actor: PanelActor } };
export const panelGameRoutes = new Hono<EnvContext>();
panelGameRoutes.get("/games", async (context) => {
  const query = GamesQuery.safeParse(context.req.query()); if (!query.success) return error("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, query.data.restaurant_id, context.get("actor").accountId, "games");
  if (!access.ok) return error(access.code, access.code === "not_found" ? 404 : 403);
  if (access.packs.advanced) return error("forbidden", 403);
  return context.json(GamesSelectionResponseSchema.parse({ data: { games_enabled: premiumGames(parseJson(access.restaurant.gamesEnabled)) } }));
});
panelGameRoutes.put("/games", async (context) => {
  const body = RequestBody.safeParse(await context.req.json().catch(() => null)); if (!body.success) return error("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, body.data.restaurant_id, context.get("actor").accountId, "games");
  if (!access.ok) return error(access.code, access.code === "not_found" ? 404 : 403);
  if (access.packs.advanced) return error("forbidden", 403);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  await db.update(restaurants).set({ gamesEnabled: JSON.stringify(body.data.games_enabled) }).where(eq(restaurants.id, access.restaurant.id));
  return context.json(GamesSelectionResponseSchema.parse({ data: { games_enabled: body.data.games_enabled } }));
});
panelGameRoutes.get("/games/settings", async (context) => {
  const query = GamesQuery.safeParse(context.req.query()); if (!query.success) return error("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, query.data.restaurant_id, context.get("actor").accountId, "games");
  if (!access.ok) return error(access.code, access.code === "not_found" ? 404 : 403);
  return context.json(z.strictObject({ data: z.strictObject({ spicy_enabled: z.boolean() }) }).parse({ data: { spicy_enabled: access.restaurant.truthDareSpicyEnabled } }));
});
panelGameRoutes.put("/games/settings", async (context) => {
  const body = z.strictObject({ restaurant_id: z.string().min(1), spicy_enabled: z.boolean() }).safeParse(await context.req.json().catch(() => null));
  if (!body.success) return error("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, body.data.restaurant_id, context.get("actor").accountId, "games");
  if (!access.ok) return error(access.code, access.code === "not_found" ? 404 : 403);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  await db.update(restaurants).set({ truthDareSpicyEnabled: body.data.spicy_enabled }).where(eq(restaurants.id, access.restaurant.id));
  return context.json(z.strictObject({ data: z.strictObject({ spicy_enabled: z.boolean() }) }).parse({ data: { spicy_enabled: body.data.spicy_enabled } }));
});
const GamesQuery = z.strictObject({ restaurant_id: z.string().min(1) });
const RequestBody = z.strictObject({ restaurant_id: z.string().min(1), games_enabled: GamesEnabledSchema });
function parseJson(value: unknown): unknown { if (typeof value !== "string") return value; try { return JSON.parse(value) as unknown; } catch { return null; } }
function error(code: string, status: number) { const messages: Record<string, string> = { invalid_request: en.invalidRequest, not_found: en.notFound, forbidden: en.forbidden, pack_required: en.packRequired, server_features_disabled: en.serverFeaturesDisabled }; return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status }); }
