import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { FEEDBACK_DEVICE_RATE_WINDOW_MS } from "../../shared/constants";
import { createUlid } from "../../shared/ids";
import { nowTimestamp } from "../../shared/time";
import { accountBillingSnapshot } from "../admin/accounts/billing-repository";
import { loadEnabledAccountFeatures } from "../admin/accounts/feature-repository";
import { accounts, cards, phaseOneSchema, restaurants } from "../lib/schema";
import { findDevice } from "./device";
import { verifyTurnstile } from "./turnstile";

type FeedbackEnvironment = { Bindings: Env };
export const publicFeedbackRoutes = new Hono<FeedbackEnvironment>();

const FeedbackSubmissionSchema = z.strictObject({
  restaurant_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  card_code: z.string().regex(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u).optional(),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(3).max(1200),
  name: z.string().trim().max(80).optional(),
  turnstile: z.string().min(1).max(2048),
});

publicFeedbackRoutes.post("/feedback", async (context) => {
  const body = FeedbackSubmissionSchema.safeParse(await context.req.json().catch(() => null));
  if (!body.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(body.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);

  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, account: accounts })
    .from(restaurants).innerJoin(accounts, eq(accounts.id, restaurants.accountId))
    .where(and(eq(restaurants.slug, body.data.restaurant_slug), isNull(restaurants.deletedAt))).get();
  if (joined === undefined) return error("not_found", 404);
  const features = await loadEnabledAccountFeatures(context.env.DB, joined.account);
  if (!features.has("feedback")) return error("pack_required", 403);
  const billing = await accountBillingSnapshot(context.env.DB, joined.account);
  if (!["trial", "active", "grace", "one_time"].includes(billing.status)) return error("page_not_live", 403);

  let tableNumber: number | null = null;
  if (body.data.card_code !== undefined) {
    const card = await db.select({ tableNumber: cards.tableNumber }).from(cards)
      .where(and(eq(cards.code, body.data.card_code), eq(cards.restaurantId, joined.restaurant.id), eq(cards.status, "active"))).get();
    if (card === undefined) return error("invalid_card", 404);
    tableNumber = card.tableNumber;
  }

  const now = nowTimestamp();
  const id = createUlid(now);
  const inserted = await context.env.DB.prepare(`INSERT INTO restaurant_feedback
    (id, restaurant_id, device_id, rating, message, name, table_number, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM restaurant_feedback WHERE restaurant_id = ? AND device_id = ? AND created_at >= ?)`)
    .bind(id, joined.restaurant.id, device.id, body.data.rating, body.data.message, body.data.name || null, tableNumber, now,
      joined.restaurant.id, device.id, now - FEEDBACK_DEVICE_RATE_WINDOW_MS).run();
  if ((inserted.meta?.changes ?? 0) === 0) return error("rate_limited", 429);
  return context.json(z.strictObject({ data: z.strictObject({ saved: z.literal(true) }) }).parse({ data: { saved: true } }), 201, { "Cache-Control": "no-store" });
});

function error(code: string, status: number): Response {
  return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } });
}
