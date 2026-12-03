import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import { createUlid } from "../../shared/ids";
import { addDaysToDayKey, dayKey } from "../../shared/time";
import { en } from "../../shared/i18n/en";
import { accounts, cards, phaseOneSchema, restaurants } from "../lib/schema";
import { createAuth } from "../lib/auth";
import type { AdminActor } from "./authentication";
import { generateCardCode } from "./cards/codes";
import { decryptChipPassword, encryptChipPassword, generateChipPassword } from "./cards/crypto";
import { qrSvg } from "./cards/qr";

type AdminRoutesEnvironment = { Bindings: Env; Variables: { actor: AdminActor } };
export const adminRoutes = new Hono<AdminRoutesEnvironment>();

adminRoutes.get("/dashboard", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const [accountRows, cardRows] = await Promise.all([
    db.select().from(accounts).all(),
    db.select().from(cards).all(),
  ]);
  const today = dayKey(new Date());
  const dueEnd = addDaysKey(today, 7);
  const accountsByStatus = { trial: 0, active: 0, unpaid: 0, paused: 0, cancelled: 0 };
  for (const row of accountRows) accountsByStatus[row.status] += 1;
  const dueNextSevenDays = accountRows.filter((row) => row.paidUntil !== null && row.paidUntil >= today && row.paidUntil <= dueEnd)
    .map(({ id, businessName, paidUntil, ownerPhone }) => ({ id, business_name: businessName, paid_until: paidUntil, owner_phone: ownerPhone }));
  return context.json({ data: {
    cards_total: cardRows.length,
    cards_active: cardRows.filter((row) => row.status === "active").length,
    accounts_by_status: accountsByStatus,
    paid_count: accountsByStatus.active,
    unpaid_count: accountsByStatus.unpaid,
    paused_count: accountsByStatus.paused,
    trials_count: accountsByStatus.trial,
    due_next_7_days: dueNextSevenDays,
  } });
});

const RestaurantCreateSchema = z.strictObject({
  account_id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  address: z.string().trim().max(300).optional(),
  location: z.union([
    z.string().trim().url(),
    z.strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  ]).optional(),
});

adminRoutes.get("/restaurants", async (context) => {
  const query = z.object({ q: z.string().trim().max(100).optional(), status: z.enum(["trial", "active", "unpaid", "paused", "cancelled"]).optional() }).safeParse(context.req.query());
  if (!query.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).orderBy(desc(restaurants.createdAt)).all();
  const items = joined.filter(({ restaurant, account }) => {
    const search = query.data.q;
    const matchesText = search === undefined || `${restaurant.name} ${restaurant.slug} ${account.businessName}`.toLocaleLowerCase().includes(search.toLocaleLowerCase());
    return matchesText && (query.data.status === undefined || account.status === query.data.status);
  });
  return context.json({ data: { items } });
});

adminRoutes.get("/restaurants/:id", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const restaurant = await db.select().from(restaurants).where(eq(restaurants.id, context.req.param("id"))).get();
  if (restaurant === undefined) return apiError("not_found", 404, en.notFound);
  const [account, paymentRows] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.id, restaurant.accountId)).get(),
    db.select().from(phaseOneSchema.payments).where(eq(phaseOneSchema.payments.accountId, restaurant.accountId)).orderBy(desc(phaseOneSchema.payments.paidOn)).all(),
  ]);
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  return context.json({ data: { restaurant, account, payments: paymentRows } });
});

adminRoutes.post("/restaurants", async (context) => {
  const raw = await parseJson(context.req.raw);
  const parsed = RestaurantCreateSchema.safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, parsed.data.account_id)).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const name = parsed.data.name;
  const slugBase = slugify(name) || "restaurant";
  let slug = slugBase;
  for (let suffix = 2; await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.slug, slug)).get(); suffix += 1) {
    slug = `${slugBase}-${suffix}`;
  }
  const location = parseLocation(parsed.data.location);
  if (location === "invalid") return apiError("invalid_request", 400, en.invalidRequest);
  const id = createUlid();
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("INSERT INTO restaurants (id, account_id, name, slug, address, lat, lng, radius_m, default_language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 100, 'en', ?)")
      .bind(id, account.id, name, slug, parsed.data.address ?? null, location?.lat ?? null, location?.lng ?? null, now),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "restaurant.create", id, JSON.stringify({ name, account_id: account.id }), now),
  ]);
  return context.json({ data: { id, account_id: account.id, name, slug, address: parsed.data.address ?? null } }, 201);
});

adminRoutes.get("/cards", async (context) => {
  const query = z.object({ restaurant_id: z.string().optional(), status: z.enum(["active", "retired"]).optional(), q: z.string().trim().max(100).optional() }).safeParse(context.req.query());
  if (!query.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ card: cards, restaurant: restaurants, account: accounts }).from(cards)
    .innerJoin(restaurants, eq(cards.restaurantId, restaurants.id)).innerJoin(accounts, eq(restaurants.accountId, accounts.id))
    .orderBy(desc(cards.createdAt)).all();
  const items = joined.filter(({ card }) => {
    const textMatches = query.data.q === undefined || `${card.code} ${card.tableNumber}`.toLowerCase().includes(query.data.q.toLowerCase());
    return textMatches && (query.data.restaurant_id === undefined || card.restaurantId === query.data.restaurant_id)
      && (query.data.status === undefined || card.status === query.data.status);
  }).map(({ card, restaurant, account }) => ({
    id: card.id, code: card.code, restaurant_id: restaurant.id, restaurant_name: restaurant.name,
    slug: restaurant.slug, table_number: card.tableNumber, status: card.status, chip_type: card.chipType,
    write_protected: card.writeProtected, owner_name: account.ownerName, owner_phone: account.ownerPhone, company: account.businessName,
  }));
  return context.json({ data: { items } });
});

const CreateCardsSchema = z.strictObject({
  restaurant_id: z.string().min(1),
  tables: z.union([z.array(z.number().int().positive().max(9999)).min(1).max(200), z.strictObject({ count: z.number().int().min(1).max(200), start_at: z.number().int().positive().max(9999).default(1) })]),
  chip_type: z.string().trim().min(1).max(40).default("NTAG213"),
});

adminRoutes.post("/cards", async (context) => {
  const raw = await parseJson(context.req.raw);
  const parsed = CreateCardsSchema.safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const restaurant = await db.select().from(restaurants).where(eq(restaurants.id, parsed.data.restaurant_id)).get();
  if (restaurant === undefined) return apiError("not_found", 404, en.notFound);
  if (!context.env.CHIP_KEY) return apiError("server_error", 500, en.serverError);
  let tableNumbers: number[];
  if (Array.isArray(parsed.data.tables)) {
    tableNumbers = parsed.data.tables;
  } else {
    const range = parsed.data.tables as { count: number; start_at: number };
    tableNumbers = Array.from({ length: range.count }, (_, index) => range.start_at + index);
  }
  if (new Set(tableNumbers).size !== tableNumbers.length || tableNumbers.some((value) => value > 9999)) return apiError("invalid_request", 400, en.invalidRequest);
  const existing = new Set((await db.select({ tableNumber: cards.tableNumber }).from(cards).where(eq(cards.restaurantId, restaurant.id)).all()).map((row) => row.tableNumber));
  if (tableNumbers.some((number) => existing.has(number))) return apiError("table_already_used", 409, en.invalidRequest);

  const now = Date.now();
  const created: Array<{ id: string; code: string; table_number: number }> = [];
  const usedCodes = new Set((await db.select({ code: cards.code }).from(cards).all()).map((row) => row.code));
  const statements: D1PreparedStatement[] = [];
  for (const tableNumber of tableNumbers) {
    const id = createUlid(now + created.length);
    let code = generateCardCode();
    while (usedCodes.has(code)) code = generateCardCode();
    usedCodes.add(code);
    const chipPassword = generateChipPassword();
    const encrypted = await encryptChipPassword(chipPassword, context.env.CHIP_KEY);
    statements.push(context.env.DB.prepare("INSERT INTO cards (id, code, restaurant_id, table_number, chip_type, write_protected, chip_password_enc, status, notes, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, 'active', NULL, ?)")
      .bind(id, code, restaurant.id, tableNumber, parsed.data.chip_type, encrypted, now));
    created.push({ id, code, table_number: tableNumber });
  }
  statements.push(context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(createUlid(now + created.length), context.get("actor").id, "cards.create", restaurant.id, JSON.stringify({ count: created.length }), now));
  await context.env.DB.batch(statements);
  return context.json({ data: { items: created } }, 201);
});

adminRoutes.get("/cards/:id/qr.svg", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const row = await db.select({ code: cards.code }).from(cards).where(eq(cards.id, context.req.param("id"))).get();
  if (row === undefined) return apiError("not_found", 404, en.notFound);
  const url = new URL(`/t/${row.code}`, context.env.BASE_URL);
  return new Response(qrSvg(url.toString()), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; style-src 'none'" } });
});

const ReassignSchema = z.strictObject({ card_id: z.string().min(1), restaurant_id: z.string().min(1), table_number: z.number().int().positive().max(9999) });
adminRoutes.post("/cards/reassign", async (context) => {
  const parsed = ReassignSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const [card, restaurant] = await Promise.all([
    db.select({ id: cards.id }).from(cards).where(eq(cards.id, parsed.data.card_id)).get(),
    db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.id, parsed.data.restaurant_id)).get(),
  ]);
  if (card === undefined || restaurant === undefined) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE cards SET restaurant_id = ?, table_number = ? WHERE id = ?").bind(restaurant.id, parsed.data.table_number, card.id),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now), context.get("actor").id, "card.reassign", card.id, JSON.stringify({ restaurant_id: restaurant.id, table_number: parsed.data.table_number }), now),
  ]);
  return context.json({ data: { id: card.id, restaurant_id: restaurant.id, table_number: parsed.data.table_number } });
});

adminRoutes.patch("/cards/:id/status", async (context) => {
  const parsed = z.strictObject({ status: z.enum(["active", "retired"]) }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const now = Date.now();
  const result = await context.env.DB.prepare("UPDATE cards SET status = ? WHERE id = ?").bind(parsed.data.status, context.req.param("id")).run();
  if (result.meta.changes === 0) return apiError("not_found", 404, en.notFound);
  await context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(createUlid(now), context.get("actor").id, "card.status", context.req.param("id"), JSON.stringify({ status: parsed.data.status }), now).run();
  return context.json({ data: { id: context.req.param("id"), status: parsed.data.status } });
});

const ExportSchema = z.strictObject({ card_ids: z.array(z.string().min(1)).min(1).max(200), password: z.string().min(1).max(256) });
adminRoutes.post("/cards/export", async (context) => {
  const parsed = ExportSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const auth = createAuth(context.env);
  let verified = false;
  try {
    const verification = await auth.api.verifyPassword({ body: { password: parsed.data.password }, headers: context.req.raw.headers });
    verified = verification.status;
  } catch { verified = false; }
  if (!verified) return apiError("password_rejected", 403, en.invalidCredentials);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: cards.id, code: cards.code, tableNumber: cards.tableNumber, chipPasswordEnc: cards.chipPasswordEnc, slug: restaurants.slug })
    .from(cards).innerJoin(restaurants, eq(cards.restaurantId, restaurants.id)).all();
  const requested = new Set(parsed.data.card_ids);
  const selected = rows.filter((row) => requested.has(row.id));
  if (selected.length !== requested.size) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  const baseUrl = context.env.BASE_URL;
  let csv: string;
  try {
    const lines = ["code,url,table,chip_password"];
    for (const row of selected) {
      if (row.chipPasswordEnc === null) throw new Error("Missing encrypted card password");
      const chipPassword = await decryptChipPassword(row.chipPasswordEnc, context.env.CHIP_KEY);
      const address = new URL(`/t/${row.code}`, baseUrl).toString();
      lines.push([row.code, address, String(row.tableNumber), chipPassword].map(csvCell).join(","));
    }
    csv = `${lines.join("\r\n")}\r\n`;
  } catch { return apiError("server_error", 500, en.serverError); }
  await context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(createUlid(now), context.get("actor").id, "cards.export", "cards", JSON.stringify({ count: selected.length }), now).run();
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=programming-sheet.csv", "Cache-Control": "private, no-store" } });
});

function parseLocation(value: z.infer<typeof RestaurantCreateSchema>['location']): { lat: number; lng: number } | null | "invalid" {
  if (value === undefined) return null;
  if (typeof value !== "string") return value;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !/(^|\.)google\.[a-z.]+$/iu.test(url.hostname) && !url.hostname.endsWith("maps.app.goo.gl")) return "invalid";
    const query = url.searchParams.get("q") ?? url.searchParams.get("ll");
    const match = query?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/u);
    if (match?.[1] === undefined || match[2] === undefined) return "invalid";
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : "invalid";
  } catch { return "invalid"; }
}

function slugify(value: string): string { return value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/gu, "").replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "").slice(0, 50); }
function csvCell(value: string): string { return `"${value.replaceAll('"', '""')}"`; }
function addDaysKey(key: string, days: number): string { return addDaysToDayKey(key, days); }
async function parseJson(request: Request): Promise<unknown | null> { try { return await request.clone().json(); } catch { return null; } }
function apiError(code: string, status: number, message: string): Response { return Response.json({ error: { code, message } }, { status }); }
