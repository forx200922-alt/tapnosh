import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import { and, desc, eq, isNotNull, isNull, like, or } from "drizzle-orm";
import { z } from "zod";
import { dayKey, dayNumber, karachiDayStartUtcMs } from "../../../shared/time";
import { createUlid } from "../../../shared/ids";
import { en } from "../../../shared/i18n/en";
import { accounts, payments, phaseOneSchema } from "../../lib/schema";
import { user } from "../../lib/auth-schema";
import { createAuth } from "../../lib/auth";
import type { AdminActor } from "../authentication";
import { CreateAccountSchema, createAccountDraft, generateTemporaryPassword, generateUsername } from "./create";
import { recordPayment } from "./payments";
import { MarkPaidSchema, advancePaymentAllowed, createBillingPeriods, deriveBillingState } from "./billing-engine";
import { accountBillingSnapshot, loadAccountPeriods, loadBillingSettings } from "./billing-repository";
import { loadAccountFeatureSelection, loadEnabledAccountFeatures } from "./feature-repository";
import { FeatureKeySchema, getEnabledFeatures } from "../../../shared/entitlements";
import { loadPricingSettings, loadTrialDays } from "./pricing-repository";
import { accountAddons } from "../../lib/schema";
import { accountLedgerRecompute } from "./ledger-sql";
import { makePlanChangeAudit } from "./plan-change";
import { accountDeleteRoutes } from "./delete";

type AdminAccountsEnvironment = { Bindings: Env; Variables: { actor: AdminActor } };
export const accountRoutes = new Hono<AdminAccountsEnvironment>();
accountRoutes.route("/", accountDeleteRoutes);

const PageQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), page_size: z.coerce.number().int().min(1).max(100).default(25), q: z.string().trim().max(100).optional() });
const PackKeySchema = z.enum(["basic", "premium", "advanced"]);

accountRoutes.get("/options", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: accounts.id, businessName: accounts.businessName })
    .from(accounts).orderBy(desc(accounts.createdAt)).all();
  const response = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({ id: z.string().min(1), businessName: z.string() })) }) })
    .parse({ data: { items: rows } });
  return context.json(response, 200, { "Cache-Control": "no-store" });
});

accountRoutes.get("/pricing", async (context) => {
  const [currentPricing, trialDays] = await Promise.all([loadPricingSettings(context.env.DB), loadTrialDays(context.env.DB)]);
  return context.json({ data: { pricing: currentPricing, trial_days: trialDays } });
});

accountRoutes.get("/", async (context) => {
  const parsed = PageQuerySchema.safeParse(context.req.query());
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const { page, page_size, q } = parsed.data;
  const where = q === undefined ? undefined : or(like(accounts.businessName, `%${escapeLike(q)}%`), like(accounts.ownerName, `%${escapeLike(q)}%`));
  const rows = await db.select().from(accounts).where(where).orderBy(desc(accounts.createdAt))
    .limit(page_size).offset((page - 1) * page_size).all();
  const items = await Promise.all(rows.map(async (account) => {
    const billing = await accountBillingSnapshot(context.env.DB, account);
    const latest = await db.select({ id: payments.id }).from(payments).where(and(eq(payments.accountId, account.id), isNull(payments.voidedAt), or(isNotNull(payments.periodEnd), eq(payments.kind, "onetime"))))
      .orderBy(desc(payments.periodEnd)).get();
    return { ...account, status: displayBillingStatus(billing.status), paidUntil: billing.paidUntil, dueDate: billing.dueDate, daysRemaining: billing.daysRemaining, latestPaymentId: latest?.id ?? null };
  }));
  return context.json({ data: { items, page, page_size } });
});

accountRoutes.post("/", async (context) => {
  let raw: unknown;
  try { raw = await context.req.json(); } catch { return apiError("invalid_request", 400, en.invalidRequest); }
  const parsed = CreateAccountSchema.safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const [currentPricing, trialDays] = await Promise.all([loadPricingSettings(context.env.DB), loadTrialDays(context.env.DB)]);
  if (parsed.data.packs.some(({ pack, amount_rs }) => amount_rs !== currentPricing.packs[pack])
    || parsed.data.addons.some(({ feature_key, price_paid }) => price_paid !== currentPricing.addons[feature_key])) {
    return apiError("price_changed", 409, en.invalidRequest);
  }

  const now = Date.now();
  const today = dayKey(new Date(now));
  let draft: ReturnType<typeof createAccountDraft>;
  try { draft = createAccountDraft({ ...parsed.data, trial_days: trialDays }, today, now); draft.account.pricePerCardSnapshot = currentPricing.base.monthlyPerCard; } catch { return apiError("invalid_request", 400, en.invalidRequest); }

  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const auth = createAuth(context.env);
  const password = generateTemporaryPassword();
  let ownerId: string | undefined;
  let ownerUsername = "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const suffix = randomSuffix();
    ownerUsername = generateUsername(parsed.data.business_name, suffix);
    if (await db.select({ id: user.id }).from(user).where(eq(user.username, ownerUsername)).get()) continue;
    try {
      const created = await auth.api.signUpEmail({
        body: {
          name: parsed.data.owner_name,
          email: `${ownerUsername}@users.tapnosh.invalid`,
          username: ownerUsername,
          password,
        },
      });
      ownerId = created.user.id;
      break;
    } catch {
      // A username or generated internal email collision gets a fresh suffix.
    }
  }
  if (ownerId === undefined) return apiError("account_create_failed", 500, en.serverError);

  const account = draft.account;
  const statements: D1PreparedStatement[] = [context.env.DB.prepare(
    "INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, handover_on, trial_enabled, cards_planned, price_per_card_snapshot, started_at, paid_until, grace_days, pack_basic, pack_premium, pack_advanced, all_features, notes, leave_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)",
  ).bind(account.id, account.businessName, account.ownerName, account.ownerPhone, account.plan, account.status, account.trialEndsAt, account.handoverOn, Number(account.trialEnabled), account.cardsPlanned, account.pricePerCardSnapshot, account.startedAt, account.paidUntil,
    account.graceDays, Number(account.packBasic), Number(account.packPremium), Number(account.packAdvanced), Number(account.allFeatures), account.notes, account.createdAt),
  context.env.DB.prepare("UPDATE user SET accountId = ?, mustChangePassword = 1 WHERE id = ?").bind(account.id, ownerId),
  context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(createUlid(now), context.get("actor").id, "account.create", account.id, JSON.stringify({ business_name: account.businessName, owner_username: ownerUsername }), now),
  ];
  for (const [index, payment] of draft.payments.entries()) {
    statements.push(context.env.DB.prepare(
      "INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, note, voided_at, void_reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)",
    ).bind(createUlid(now + index + 1), account.id, payment.kind, payment.packKey, payment.planAtPayment, payment.amountRs, payment.paidOn,
      payment.coversFrom, payment.coversTo, payment.note, now + index, now + index));
  }
  for (const [index, addon] of draft.addons.entries()) {
    statements.push(context.env.DB.prepare("INSERT INTO account_addons (account_id, feature_key, price_paid, added_at) VALUES (?, ?, ?, ?)")
      .bind(account.id, addon.featureKey, addon.pricePaid, now + index));
  }
  statements.push(...accountLedgerRecompute(context.env.DB, account.id, today));
  statements.push(context.env.DB.prepare("UPDATE accounts SET status = ?, paid_until = ? WHERE id = ?").bind(account.status, account.paidUntil, account.id));

  try {
    await context.env.DB.batch(statements);
  } catch {
    await context.env.DB.prepare("DELETE FROM user WHERE id = ?").bind(ownerId).run();
    return apiError("account_create_failed", 500, en.serverError);
  }

  return context.json({ data: { account: { ...account }, owner: { username: ownerUsername, temporary_password: password } } }, 201);
});

accountRoutes.get("/:id", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const accountPayments = await db.select().from(payments).where(eq(payments.accountId, account.id)).orderBy(desc(payments.paidOn)).all();
  const owner = await db.select({ username: user.username }).from(user).where(eq(user.accountId, account.id)).get();
  const billing = await accountBillingSnapshot(context.env.DB, account);
  return context.json({ data: { account: { ...account, status: displayBillingStatus(billing.status), paidUntil: billing.paidUntil, dueDate: billing.dueDate, daysRemaining: billing.daysRemaining }, owner: { username: owner?.username ?? null }, payments: accountPayments } });
});

accountRoutes.get("/:id/features", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const [selection, enabled, currentPricing] = await Promise.all([
    loadAccountFeatureSelection(context.env.DB, account.id),
    loadEnabledAccountFeatures(context.env.DB, account),
    loadPricingSettings(context.env.DB),
  ]);
  const packRows = await db.select({ packKey: payments.packKey }).from(payments)
    .where(and(eq(payments.accountId, account.id), eq(payments.kind, "pack"), isNull(payments.voidedAt))).all();
  const purchasedPacks = packRows.flatMap(({ packKey }) => { const parsed = PackKeySchema.safeParse(packKey); return parsed.success ? [parsed.data] : []; });
  return context.json({ data: { packs: { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced }, purchased_packs: purchasedPacks, pack_prices: currentPricing.packs, all_features: account.allFeatures, addons: selection.addons, purchased: selection.purchased, disabled: selection.disabled, enabled: [...enabled], prices: currentPricing.addons } });
});

accountRoutes.patch("/:id/packs/:key", async (context) => {
  const pack = PackKeySchema.safeParse(context.req.param("key"));
  const parsed = z.strictObject({ enabled: z.boolean(), confirmed_price_rs: z.number().int().nonnegative().optional() }).safeParse(await parseJson(context.req.raw));
  if (!pack.success || !parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const purchased = await db.select({ id: payments.id }).from(payments)
    .where(and(eq(payments.accountId, account.id), eq(payments.kind, "pack"), eq(payments.packKey, pack.data), isNull(payments.voidedAt))).get();
  const currentPricing = await loadPricingSettings(context.env.DB);
  const charge = parsed.data.enabled && purchased === undefined ? currentPricing.packs[pack.data] : 0;
  if (charge > 0 && parsed.data.confirmed_price_rs !== charge) return apiError("price_changed", 409, en.invalidRequest);
  const wasEnabled = account[pack.data === "basic" ? "packBasic" : pack.data === "premium" ? "packPremium" : "packAdvanced"];
  const now = Date.now();
  const statements: D1PreparedStatement[] = [];
  if (charge > 0) statements.push(context.env.DB.prepare(
    "INSERT INTO payments(id,account_id,kind,pack_key,plan_at_payment,amount_rs,paid_on,note,created_by,created_at,updated_at) VALUES (?,?,'pack',?,?,?,?,?,?,?,?)",
  ).bind(createUlid(now), account.id, pack.data, account.plan, charge, dayKey(new Date(now)), null, context.get("actor").id, now, now));
  statements.push(context.env.DB.prepare(
    "INSERT INTO account_pack_selection(account_id,pack_key,enabled,updated_at,updated_by) VALUES (?,?,?,?,?) ON CONFLICT(account_id,pack_key) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at,updated_by=excluded.updated_by",
  ).bind(account.id, pack.data, Number(parsed.data.enabled), now, context.get("actor").id));
  statements.push(...accountLedgerRecompute(context.env.DB, account.id, dayKey(new Date(now))));
  statements.push(context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
    .bind(createUlid(now + 1), context.get("actor").id, "account.pack.update", account.id, JSON.stringify({ pack_key: pack.data, before: wasEnabled, after: parsed.data.enabled, charge_rs: charge }), now));
  await context.env.DB.batch(statements);
  return context.json({ data: { pack_key: pack.data, enabled: parsed.data.enabled, charge_rs: charge } });
});

accountRoutes.patch("/:id/all-features", async (context) => {
  const parsed = z.strictObject({ enabled: z.boolean() }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select({ id: accounts.id, allFeatures: accounts.allFeatures }).from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE accounts SET all_features=? WHERE id=?").bind(Number(parsed.data.enabled), account.id),
    context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
      .bind(createUlid(now), context.get("actor").id, "account.all_features.update", account.id, JSON.stringify({ before: account.allFeatures, after: parsed.data.enabled }), now),
  ]);
  return context.json({ data: { enabled: parsed.data.enabled } });
});

accountRoutes.patch("/:id/addons/:key", async (context) => {
  const feature = FeatureKeySchema.safeParse(context.req.param("key"));
  const parsed = z.strictObject({ enabled: z.boolean() }).safeParse(await parseJson(context.req.raw));
  if (!feature.success || !parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const existing = await db.select().from(accountAddons).where(and(eq(accountAddons.accountId, account.id), eq(accountAddons.featureKey, feature.data))).get();
  const currentPricing = await loadPricingSettings(context.env.DB);
  const price = currentPricing.addons[feature.data];
  if (parsed.data.enabled && existing === undefined && price === null) return apiError("price_not_set", 409, en.invalidRequest);
  const now = Date.now();
  const statements: D1PreparedStatement[] = [];
  if (existing === undefined && parsed.data.enabled && price !== null) {
    statements.push(context.env.DB.prepare("INSERT INTO account_addons(account_id,feature_key,price_paid,added_at,active) VALUES (?,?,?,?,1)")
      .bind(account.id, feature.data, price, now));
  } else if (existing !== undefined) {
    statements.push(context.env.DB.prepare("UPDATE account_addons SET active=? WHERE account_id=? AND feature_key=?")
      .bind(Number(parsed.data.enabled), account.id, feature.data));
  }
  statements.push(context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
    .bind(createUlid(now + 1), context.get("actor").id, "account.addon.update", account.id, JSON.stringify({ feature_key: feature.data, before: existing?.active ?? false, after: parsed.data.enabled, charge_rs: existing === undefined && parsed.data.enabled ? price : 0 }), now));
  await context.env.DB.batch(statements);
  return context.json({ data: { feature_key: feature.data, enabled: parsed.data.enabled, charge_rs: existing === undefined && parsed.data.enabled ? price : 0 } });
});

accountRoutes.patch("/:id/features/:key", async (context) => {
  const feature = FeatureKeySchema.safeParse(context.req.param("key"));
  const parsed = z.strictObject({ enabled: z.boolean() }).safeParse(await parseJson(context.req.raw));
  if (!feature.success || !parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const selection = await loadAccountFeatureSelection(context.env.DB, account.id);
  const entitled = getEnabledFeatures({ packs: { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced }, all_features: account.allFeatures, addons: selection.addons });
  if (!entitled.has(feature.data)) return apiError("pack_required", 409, en.invalidRequest);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("INSERT INTO account_feature_overrides(account_id,feature_key,enabled,updated_at,updated_by) VALUES (?,?,?,?,?) ON CONFLICT(account_id,feature_key) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at,updated_by=excluded.updated_by")
      .bind(account.id, feature.data, Number(parsed.data.enabled), now, context.get("actor").id),
    context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
      .bind(createUlid(now + 1), context.get("actor").id, "account.feature.update", account.id, JSON.stringify({ feature_key: feature.data, before: !selection.disabled.includes(feature.data), after: parsed.data.enabled }), now),
  ]);
  return context.json({ data: { feature_key: feature.data, enabled: parsed.data.enabled } });
});

accountRoutes.patch("/:id/grace-days", async (context) => {
  const parsed = z.strictObject({ grace_days: z.number().int().min(0).max(90) }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select({ id: accounts.id, graceDays: accounts.graceDays }).from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE accounts SET grace_days = ? WHERE id = ?").bind(parsed.data.grace_days, account.id),
    ...accountLedgerRecompute(context.env.DB, account.id, dayKey(new Date(now))),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "account.grace_days.update", account.id, JSON.stringify({ old_grace_days: account.graceDays, grace_days: parsed.data.grace_days }), now),
  ]);
  return context.json({ data: { grace_days: parsed.data.grace_days } });
});

accountRoutes.post("/:id/reset-password", async (context) => {
  const parsed = z.strictObject({ new_password: z.string().min(10).max(128).optional() }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const owner = await db.select({ id: user.id, username: user.username }).from(user).where(eq(user.accountId, context.req.param("id"))).get();
  if (owner === undefined || owner.username === null) return apiError("not_found", 404, en.notFound);
  const password = parsed.data.new_password ?? generateTemporaryPassword();
  const auth = createAuth(context.env);
  const authContext = await auth.$context;
  const hashedPassword = await authContext.password.hash(password);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE account SET password = ?, updatedAt = ? WHERE userId = ? AND providerId = 'credential'").bind(hashedPassword, now, owner.id),
    context.env.DB.prepare("UPDATE user SET mustChangePassword = 1, updatedAt = ? WHERE id = ?").bind(now, owner.id),
    context.env.DB.prepare("DELETE FROM session WHERE userId = ?").bind(owner.id),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "account.password.reset", context.req.param("id"), JSON.stringify({ owner_username: owner.username }), now),
  ]);
  return context.json({ data: { username: owner.username, temporary_password: password } });
});

accountRoutes.post("/:id/payments", async (context) => {
  const parsed = MarkPaidSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  const actorId = context.get("actor").id;
  const paidAt = karachiDayStartUtcMs(parsed.data.paid_on);
  if (account.plan === "onetime") {
    if (parsed.data.amount_rs === 0) return apiError("invalid_request", 400, en.invalidRequest);
    const existing = await db.select({ id: payments.id }).from(payments).where(and(eq(payments.accountId, account.id), eq(payments.kind, "onetime"), isNull(payments.voidedAt))).get();
    if (existing !== undefined) return apiError("payment_period_overlap", 409, en.invalidRequest);
    const id = createUlid(now);
    try { await context.env.DB.batch([
      context.env.DB.prepare("INSERT INTO payments(id,account_id,kind,pack_key,plan_at_payment,amount_rs,paid_on,note,payment_method,method,paid_at,created_by,created_at,updated_at) VALUES (?,?,'onetime',NULL,'onetime',?,?,?,?,?,?,?, ?,?)")
        .bind(id, account.id, parsed.data.amount_rs, parsed.data.paid_on, parsed.data.note ?? null, parsed.data.method === "adjustment" ? null : parsed.data.method, parsed.data.method, paidAt, actorId, now, now),
      context.env.DB.prepare("UPDATE accounts SET status='active' WHERE id=?").bind(account.id),
      context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
        .bind(createUlid(now + 1), actorId, "payment.record", id, JSON.stringify({ account_id: account.id, amount_rs: parsed.data.amount_rs }), now),
    ]); } catch { return apiError("billing_unavailable", 503, en.serverError); }
    return context.json({ data: { ids: [id] } }, 201);
  }
  if (parsed.data.amount_rs === 0 && (parsed.data.method !== "adjustment" || !parsed.data.note)) return apiError("invalid_request", 400, en.invalidRequest);
  const [history, settings] = await Promise.all([loadAccountPeriods(context.env.DB, account.id), loadBillingSettings(context.env.DB)]);
  const nextDue = (await accountBillingSnapshot(context.env.DB, account)).dueDate ?? account.handoverOn ?? dayKey(account.startedAt);
  if (!advancePaymentAllowed(parsed.data.from_month, parsed.data.months, nextDue, settings.allowAdvance ?? true)) return apiError("advance_payment_disabled", 409, en.invalidRequest);
  let periods: ReturnType<typeof createBillingPeriods>;
  try {
    periods = createBillingPeriods({
      plan: account.plan, fromMonth: parsed.data.from_month, months: parsed.data.months,
      mode: account.billingMode ?? settings.mode, fixedDays: settings.fixedDays, existing: history,
      startDate: account.handoverOn ?? dayKey(account.startedAt), amountRs: parsed.data.amount_rs,
    });
  } catch {
    return apiError("payment_period_overlap", 409, en.invalidRequest);
  }
  const ids = periods.map((_, index) => createUlid(now + index));
  const state = deriveBillingState({
    plan: account.plan, handoverOn: account.handoverOn ?? dayKey(account.startedAt), trialEnabled: account.trialEnabled,
    trialEndsAt: account.trialEndsAt, manualPaused: account.manualPaused,
  }, [...history, ...periods.map((period) => ({ ...period, voidedAt: null }))], dayKey(new Date(now)), settings);
  const oldStatus = state.status === "active" ? "active" : state.status === "trial" ? "trial" : state.status === "grace" ? "unpaid" : "paused";
  const statements = periods.map((period, index) => context.env.DB.prepare(
    "INSERT INTO payments(id,account_id,kind,pack_key,plan_at_payment,amount_rs,paid_on,covers_from,covers_to,period_start,period_end,note,payment_method,method,paid_at,created_by,created_at,updated_at) VALUES (?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
  ).bind(ids[index], account.id, history.length === 0 && index === 0 ? "first" : "renewal", account.plan, period.amountRs, parsed.data.paid_on,
    period.periodStart, period.periodEnd, period.periodStart, period.periodEnd, parsed.data.note ?? null,
    parsed.data.method === "adjustment" ? null : parsed.data.method, parsed.data.method, paidAt, actorId, now + index, now + index));
  statements.push(context.env.DB.prepare("UPDATE accounts SET paid_until=?, status=? WHERE id=?").bind(state.paidUntil, oldStatus, account.id));
  statements.push(context.env.DB.prepare("INSERT INTO audit_log(id,actor_id,action,entity,details,created_at) VALUES (?,?,?,?,?,?)")
    .bind(createUlid(now + periods.length), actorId, "payment.record", account.id, JSON.stringify({ payment_ids: ids, amount_rs: parsed.data.amount_rs }), now));
  try { await context.env.DB.batch(statements); }
  catch (error) {
    if (error instanceof Error && error.message.includes("payment_period_overlap")) return apiError("payment_period_overlap", 409, en.invalidRequest);
    return apiError("billing_unavailable", 503, en.serverError);
  }
  return context.json({ data: { ids, paid_until: state.paidUntil, status: state.status } }, 201);
});

accountRoutes.post("/:id/grant-pack", async (context) => {
  const parsed = z.strictObject({ pack: z.enum(["basic", "premium", "advanced"]), amount_rs: z.number().int().nonnegative(), paid_on: z.string(), note: z.string().trim().max(500).optional() })
    .safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  let result: ReturnType<typeof recordPayment>;
  try { result = recordPayment({ plan: account.plan, status: account.status, paidUntil: account.paidUntil, packBasic: account.packBasic, packPremium: account.packPremium, packAdvanced: account.packAdvanced }, { kind: "pack", ...parsed.data }); }
  catch { return apiError("invalid_request", 400, en.invalidRequest); }
  const now = Date.now(); const id = createUlid(now);
  await context.env.DB.batch([
    context.env.DB.prepare("INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, note, voided_at, void_reason, created_at, updated_at) VALUES (?, ?, 'pack', ?, ?, ?, ?, NULL, NULL, ?, NULL, NULL, ?, ?)")
      .bind(id, account.id, result.payment.packKey, result.payment.planAtPayment, result.payment.amountRs, result.payment.paidOn, result.payment.note, now, now),
    ...accountLedgerRecompute(context.env.DB, account.id, dayKey(new Date(now))),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "pack.grant", id, JSON.stringify({ account_id: account.id, pack_key: result.payment.packKey, amount_rs: result.payment.amountRs }), now),
  ]);
  return context.json({ data: { id, ...result.payment } }, 201);
});

accountRoutes.post("/:id/revoke-pack", async (context) => {
  const parsed = z.strictObject({ payment_id: z.string().min(1), void_reason: z.string().trim().min(1).max(500) }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const payment = await db.select().from(payments).where(and(eq(payments.id, parsed.data.payment_id), eq(payments.accountId, context.req.param("id")))).get();
  if (payment === undefined || payment.accountId === null || payment.kind !== "pack" || payment.voidedAt !== null) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE payments SET voided_at = ?, void_reason = ?, updated_at = ? WHERE id = ? AND account_id = ? AND kind = 'pack' AND voided_at IS NULL")
      .bind(now, parsed.data.void_reason, now, payment.id, payment.accountId),
    ...accountLedgerRecompute(context.env.DB, payment.accountId, dayKey(new Date(now))),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "pack.revoke", payment.id, JSON.stringify({ void_reason: parsed.data.void_reason }), now),
  ]);
  return context.json({ data: { id: payment.id, voided_at: now } });
});

accountRoutes.post("/:accountId/payments/:paymentId/void", async (context) => {
  const parsed = z.strictObject({ void_reason: z.string().trim().min(1).max(500) }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const payment = await db.select().from(payments).where(and(eq(payments.id, context.req.param("paymentId")), eq(payments.accountId, context.req.param("accountId")))).get();
  if (payment === undefined || payment.accountId === null || payment.voidedAt !== null) return apiError("not_found", 404, en.notFound);
  const account = await db.select().from(accounts).where(eq(accounts.id, payment.accountId)).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  const [history, settings] = await Promise.all([loadAccountPeriods(context.env.DB, account.id), loadBillingSettings(context.env.DB)]);
  const state = deriveBillingState({
    plan: account.plan, handoverOn: account.handoverOn ?? dayKey(account.startedAt), trialEnabled: account.trialEnabled,
    trialEndsAt: account.trialEndsAt, manualPaused: account.manualPaused,
  }, history.map((period) => period.periodStart === payment.periodStart && period.periodEnd === payment.periodEnd
    ? { ...period, voidedAt: now } : period), dayKey(new Date(now)), settings,
  payment.kind === "onetime" ? false : undefined);
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE payments SET voided_at = ?, void_reason = ?, updated_at = ? WHERE id = ? AND account_id = ? AND voided_at IS NULL")
      .bind(now, parsed.data.void_reason, now, payment.id, payment.accountId),
    context.env.DB.prepare("UPDATE accounts SET paid_until=?, status=? WHERE id=?")
      .bind(state.paidUntil, state.status === "active" || state.status === "one_time" ? "active" : state.status === "trial" ? "trial" : state.status === "grace" ? "unpaid" : "paused", account.id),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "payment.void", payment.id, JSON.stringify({ void_reason: parsed.data.void_reason }), now),
  ]);
  return context.json({ data: { id: payment.id, voided_at: now, void_reason: parsed.data.void_reason } });
});

const ChangePlanSchema = z.strictObject({
  plan: z.enum(["monthly", "yearly", "onetime"]),
  payment: z.strictObject({ kind: z.enum(["first", "onetime"]), amount_rs: z.number().int().positive(), paid_on: z.string() }).optional(),
});

accountRoutes.post("/:accountId/change-plan", async (context) => {
  const parsed = ChangePlanSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  if (parsed.data.payment !== undefined && ((parsed.data.plan === "onetime") !== (parsed.data.payment.kind === "onetime"))) return apiError("plan_mismatch", 409, en.invalidRequest);
  if (parsed.data.payment !== undefined) {
    try { dayNumber(parsed.data.payment.paid_on); } catch { return apiError("invalid_request", 400, en.invalidRequest); }
  }
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("accountId"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const changedAccount = { ...account, plan: parsed.data.plan };
  const createdPayment = parsed.data.payment === undefined ? null : (() => {
    try {
      return recordPayment({ plan: changedAccount.plan, status: changedAccount.status, paidUntil: changedAccount.paidUntil,
        packBasic: changedAccount.packBasic, packPremium: changedAccount.packPremium, packAdvanced: changedAccount.packAdvanced }, {
        kind: parsed.data.payment.kind, amount_rs: parsed.data.payment.amount_rs, paid_on: parsed.data.payment.paid_on,
      }).payment;
    } catch { return null; }
  })();
  if (parsed.data.payment !== undefined && createdPayment === null) return apiError("invalid_request", 400, en.invalidRequest);
  const now = Date.now();
  const statements: D1PreparedStatement[] = [context.env.DB.prepare("UPDATE accounts SET plan = ? WHERE id = ?").bind(parsed.data.plan, account.id)];
  if (createdPayment !== null) statements.push(context.env.DB.prepare(
    "INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, note, voided_at, void_reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)",
  ).bind(createUlid(now), account.id, createdPayment.kind, createdPayment.packKey, createdPayment.planAtPayment, createdPayment.amountRs,
    createdPayment.paidOn, createdPayment.coversFrom, createdPayment.coversTo, createdPayment.note, now, now));
  statements.push(...accountLedgerRecompute(context.env.DB, account.id, dayKey(new Date(now))));
  const audit = makePlanChangeAudit({ id: createUlid(now + 1), actorId: context.get("actor").id, accountId: account.id,
    oldPlan: account.plan, newPlan: parsed.data.plan, paymentRecorded: createdPayment !== null, createdAt: now });
  statements.push(context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(audit.id, audit.actorId, audit.action, audit.entity, JSON.stringify(audit.details), audit.createdAt));
  await context.env.DB.batch(statements);
  return context.json({ data: { id: account.id, old_plan: account.plan, plan: parsed.data.plan } });
});

accountRoutes.post("/:id/cancel", async (context) => {
  const raw = await parseJson(context.req.raw);
  const parsed = z.strictObject({ leave_reason: z.string().trim().min(1).max(500) }).safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  if (account.plan === "onetime" || account.paidUntil === null) return apiError("cancellation_unavailable", 409, en.invalidRequest);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE accounts SET leave_reason = ? WHERE id = ?").bind(parsed.data.leave_reason, account.id),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now), context.get("actor").id, "account.cancel", account.id, JSON.stringify({ leave_reason: parsed.data.leave_reason }), now),
  ]);
  return context.json({ data: { id: account.id, leave_reason: parsed.data.leave_reason } });
});

accountRoutes.post("/:id/status/recompute", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  await context.env.DB.batch(accountLedgerRecompute(context.env.DB, account.id, dayKey(new Date())));
  const updated = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.id, account.id)).get();
  return context.json({ data: { id: account.id, status: updated?.status ?? account.status } });
});

function randomSuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (byte) => (byte % 10).toString()).join("");
}

function escapeLike(value: string): string { return value.replace(/[\\%_]/gu, "\\$&"); }

function displayBillingStatus(status: ReturnType<typeof deriveBillingState>["status"]): "trial" | "active" | "due" | "overdue" | "paused" {
  if (status === "one_time" || status === "active") return "active";
  if (status === "grace") return "due";
  if (status === "blocked") return "overdue";
  if (status === "paused_manual") return "paused";
  return "trial";
}

async function parseJson(request: Request): Promise<unknown | null> {
  try { return await request.clone().json(); } catch { return null; }
}

function apiError(code: string, status: number, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}
