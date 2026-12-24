import { Hono, type Context } from "hono";
import { z } from "zod";
import { FEATURE_BLOCKS } from "../../shared/blocks";
import { BILLING_DEFAULT_TRIAL_DAYS, PRICING_DEFAULTS } from "../../shared/constants";
import { pricing } from "../../config/pricing";
import { createUlid } from "../../shared/ids";
import { en } from "../../shared/i18n/en";
import { ur } from "../../shared/i18n/ur";
import type { AdminActor } from "./authentication";

const PriceSchema = z.strictObject({
  base_card_rs: z.number().int().positive(), monthly_card_rs: z.number().int().positive(), yearly_card_rs: z.number().int().positive(),
  onetime_card_rs: z.number().int().positive(), basic_pack_rs: z.number().int().positive(), premium_pack_rs: z.number().int().positive(), advanced_pack_rs: z.number().int().positive(),
  change_fee_rs: z.number().int().nonnegative(), annual_increase_step_rs: z.number().int().nonnegative(), annual_increase_years: z.number().int().min(1).max(20),
  apply_increase_existing: z.boolean(), one_time_multiplier: z.number().int().min(1).max(100), physical_card_price_rs: z.number().int().nonnegative(), service_fee_rs: z.number().int().nonnegative(),
  addon_prices: z.record(z.enum(FEATURE_BLOCKS), z.number().int().positive().nullable()), every_feature_price_rs: z.number().int().positive().nullable(),
});
const BillingSchema = z.strictObject({
  billing_period_mode: z.enum(["anniversary", "calendar_month", "fixed_days"]), billing_period_days: z.union([z.literal(29), z.literal(30), z.literal(31)]),
  billing_grace_days: z.number().int().min(0).max(90), trial_days: z.number().int().min(0).max(90), billing_auto_block: z.boolean(),
  billing_allow_advance: z.boolean(), billing_reminder_days: z.array(z.number().int().min(0).max(30)).max(10), billing_reminder_template: z.string().trim().min(1).max(1000),
});
const PagesSchema = z.strictObject({
  paused_page: z.strictObject({ title_en: z.string().trim().min(1).max(100), title_ru: z.string().trim().min(1).max(100), message_en: z.string().trim().min(1).max(500), message_ru: z.string().trim().min(1).max(500) }),
  support_whatsapp: z.string().regex(/^\d{0,15}$/u), powered_by_footer: z.string().trim().min(1).max(100), fair_use_limit: z.number().int().min(0).max(100),
});
const SystemSchema = z.strictObject({ system_timezone: z.literal("Asia/Karachi"), system_date_format: z.enum(["dd MMM yyyy", "yyyy-MM-dd"]), system_currency: z.literal("Rs") });
const SectionSchema = z.enum(["pricing", "billing", "pages", "system"]);
type Section = z.infer<typeof SectionSchema>;

const defaults = {
  pricing: PriceSchema.parse({
    base_card_rs: PRICING_DEFAULTS.base.monthlyPerCard, monthly_card_rs: PRICING_DEFAULTS.base.monthlyPerCard, yearly_card_rs: PRICING_DEFAULTS.base.yearlyPerCard,
    onetime_card_rs: PRICING_DEFAULTS.base.monthlyPerCard * 10, basic_pack_rs: PRICING_DEFAULTS.packs.basic, premium_pack_rs: PRICING_DEFAULTS.packs.premium, advanced_pack_rs: PRICING_DEFAULTS.packs.advanced,
    change_fee_rs: 200, annual_increase_step_rs: 100, annual_increase_years: 2, apply_increase_existing: false, one_time_multiplier: 10, physical_card_price_rs: 500, service_fee_rs: 100,
    addon_prices: pricing.addons, every_feature_price_rs: pricing.everyFeature,
  }),
  billing: BillingSchema.parse({ billing_period_mode: "anniversary", billing_period_days: 30, billing_grace_days: 7, trial_days: BILLING_DEFAULT_TRIAL_DAYS, billing_auto_block: true, billing_allow_advance: true, billing_reminder_days: [3, 0], billing_reminder_template: en.billingReminderTemplate }),
  pages: PagesSchema.parse({ paused_page: { title_en: en.pausedServiceTitle, title_ru: ur.pausedServiceTitle, message_en: en.pausedServicePayMessage, message_ru: ur.pausedServicePayMessage }, support_whatsapp: "", powered_by_footer: en.poweredBy, fair_use_limit: 3 }),
  system: SystemSchema.parse({ system_timezone: "Asia/Karachi", system_date_format: "dd MMM yyyy", system_currency: "Rs" }),
};

function decode(raw: string | undefined): unknown { try { return raw === undefined ? null : JSON.parse(raw) as unknown; } catch { return null; } }
function value<T>(schema: z.ZodType<T>, raw: string | undefined, fallback: T): T { return schema.safeParse(decode(raw)).data ?? fallback; }
async function readValues(database: D1Database) {
  const rows = await database.prepare("SELECT key,value FROM settings").all<{ key: string; value: string }>();
  const map = new Map((rows.results ?? []).map((row) => [row.key, row.value]));
  const savedPrices = z.record(z.string(), z.unknown()).safeParse(decode(map.get("prices")));
  const priceFields = savedPrices.success ? savedPrices.data : {};
  const pricingValue = PriceSchema.safeParse({ ...defaults.pricing, ...priceFields,
    addon_prices: value(PriceSchema.shape.addon_prices, map.get("addon_prices"), defaults.pricing.addon_prices),
    every_feature_price_rs: value(PriceSchema.shape.every_feature_price_rs, map.get("every_feature_price_rs"), defaults.pricing.every_feature_price_rs),
  }).data ?? defaults.pricing;
  const billing = BillingSchema.parse(Object.fromEntries(Object.keys(defaults.billing).map((key) => {
    const name = key as keyof typeof defaults.billing;
    return [name, value(BillingSchema.shape[name], map.get(name), defaults.billing[name])];
  })));
  const pages = PagesSchema.parse(Object.fromEntries(Object.keys(defaults.pages).map((key) => {
    const name = key as keyof typeof defaults.pages;
    return [name, value(PagesSchema.shape[name], map.get(name), defaults.pages[name])];
  })));
  const system = SystemSchema.parse(Object.fromEntries(Object.keys(defaults.system).map((key) => {
    const name = key as keyof typeof defaults.system;
    return [name, value(SystemSchema.shape[name], map.get(name), defaults.system[name])];
  })));
  return { pricing: pricingValue, billing, pages, system };
}

function entries(section: Section, payload: unknown): Array<[string, unknown]> {
  if (section === "pricing") {
    const parsed = PriceSchema.parse(payload);
    const { addon_prices, every_feature_price_rs, ...prices } = parsed;
    return [["prices", prices], ["addon_prices", addon_prices], ["every_feature_price_rs", every_feature_price_rs]];
  }
  if (section === "billing") return Object.entries(BillingSchema.parse(payload));
  if (section === "pages") return Object.entries(PagesSchema.parse(payload));
  return Object.entries(SystemSchema.parse(payload));
}

type SettingsEnvironment = { Bindings: Env; Variables: { actor: AdminActor } };
export const adminSettingsRoutes = new Hono<SettingsEnvironment>();

adminSettingsRoutes.get("/", async (context) => context.json({ data: await readValues(context.env.DB) }, 200, { "Cache-Control": "no-store" }));

async function save(context: Context<SettingsEnvironment>, section: Section, payload: unknown) {
  let next: Array<[string, unknown]>;
  try { next = entries(section, payload); } catch { return Response.json({ error: { code: "invalid_request", message: en.invalidRequest } }, { status: 400 }); }
  const before = (await readValues(context.env.DB))[section];
  const now = Date.now();
  const actorId = context.get("actor").id;
  const statements = next.map(([key, settingValue]) => context.env.DB.prepare(
    "INSERT INTO settings(key,value,created_at,updated_at,updated_by) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,updated_by=excluded.updated_by",
  ).bind(key, JSON.stringify(settingValue), now, now, actorId));
  statements.push(context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
    .bind(createUlid(now), actorId, "settings.update", section, JSON.stringify({ before, after: payload }), now));
  await context.env.DB.batch(statements);
  return context.json({ data: { section, value: (await readValues(context.env.DB))[section] } }, 200, { "Cache-Control": "no-store" });
}

adminSettingsRoutes.put("/:section", async (context) => {
  const section = SectionSchema.safeParse(context.req.param("section"));
  if (!section.success) return context.json({ error: { code: "not_found", message: en.notFound } }, 404);
  const payload: unknown = await context.req.json().catch(() => null);
  return save(context, section.data, payload);
});
adminSettingsRoutes.post("/:section/reset", async (context) => {
  const section = SectionSchema.safeParse(context.req.param("section"));
  if (!section.success) return context.json({ error: { code: "not_found", message: en.notFound } }, 404);
  return save(context, section.data, defaults[section.data]);
});
