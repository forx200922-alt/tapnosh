import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import { and, desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { dayKey, dayNumber } from "../../../shared/time";
import { createUlid } from "../../../shared/ids";
import { en } from "../../../shared/i18n/en";
import { accounts, payments, phaseOneSchema } from "../../lib/schema";
import { user } from "../../lib/auth-schema";
import { createAuth } from "../../lib/auth";
import type { AdminActor } from "../authentication";
import { CreateAccountSchema, createAccountDraft, generateTemporaryPassword, generateUsername } from "./create";
import { EditPaymentSchema, PaymentRuleError, RecordPaymentSchema, recordPayment } from "./payments";
import { accountLedgerRecompute } from "./ledger-sql";
import { makePlanChangeAudit } from "./plan-change";
import { recomputeAccount } from "./recompute";
import type { AccountStatusInput } from "./status";
import type { LedgerPayment } from "./recompute";

type AdminAccountsEnvironment = { Bindings: Env; Variables: { actor: AdminActor } };
export const accountRoutes = new Hono<AdminAccountsEnvironment>();

const PageQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1), page_size: z.coerce.number().int().min(1).max(100).default(25), q: z.string().trim().max(100).optional() });

accountRoutes.get("/", async (context) => {
  const parsed = PageQuerySchema.safeParse(context.req.query());
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const { page, page_size, q } = parsed.data;
  const where = q === undefined ? undefined : or(like(accounts.businessName, `%${escapeLike(q)}%`), like(accounts.ownerName, `%${escapeLike(q)}%`));
  const rows = await db.select().from(accounts).where(where).orderBy(desc(accounts.createdAt))
    .limit(page_size).offset((page - 1) * page_size).all();
  return context.json({ data: { items: rows, page, page_size } });
});

accountRoutes.post("/", async (context) => {
  let raw: unknown;
  try { raw = await context.req.json(); } catch { return apiError("invalid_request", 400, en.invalidRequest); }
  const parsed = CreateAccountSchema.safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);

  const now = Date.now();
  const today = dayKey(new Date(now));
  let draft: ReturnType<typeof createAccountDraft>;
  try { draft = createAccountDraft(parsed.data, today, now); } catch { return apiError("invalid_request", 400, en.invalidRequest); }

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
    "INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, pack_basic, pack_premium, pack_advanced, notes, leave_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)",
  ).bind(account.id, account.businessName, account.ownerName, account.ownerPhone, account.plan, account.status, account.trialEndsAt, account.startedAt, account.paidUntil,
    account.graceDays, Number(account.packBasic), Number(account.packPremium), Number(account.packAdvanced), account.notes, account.createdAt),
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
  statements.push(...accountLedgerRecompute(context.env.DB, account.id, today));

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
  return context.json({ data: { account, payments: accountPayments } });
});

accountRoutes.post("/:id/payments", async (context) => {
  const raw = await parseJson(context.req.raw);
  if (raw === null) return apiError("invalid_request", 400, en.invalidRequest);
  const parsed = RecordPaymentSchema.safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);

  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, context.req.param("id"))).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  let result: ReturnType<typeof recordPayment>;
  try {
    result = recordPayment({
      plan: account.plan, status: account.status, paidUntil: account.paidUntil,
      packBasic: account.packBasic, packPremium: account.packPremium, packAdvanced: account.packAdvanced,
    }, parsed.data);
  } catch (error) {
    if (error instanceof PaymentRuleError) return apiError(error.code, 409, en.invalidRequest);
    return apiError("invalid_request", 400, en.invalidRequest);
  }
  const now = Date.now();
  const paymentId = createUlid(now);
  const history = await db.select().from(payments).where(eq(payments.accountId, account.id)).all();
  try {
    recomputeAccount(accountStatusInput(account), [...history.map(toLedgerPayment), {
      id: paymentId, kind: result.payment.kind, packKey: result.payment.packKey,
      planAtPayment: result.payment.planAtPayment, paidOn: result.payment.paidOn, coversTo: result.payment.coversTo,
      createdAt: now, voidedAt: null,
    }], dayKey(new Date(now)));
  } catch { return apiError("invalid_request", 400, en.invalidRequest); }
  const statements = [
    context.env.DB.prepare("INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, note, voided_at, void_reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)")
      .bind(paymentId, account.id, result.payment.kind, result.payment.packKey, result.payment.planAtPayment, result.payment.amountRs, result.payment.paidOn, result.payment.coversFrom, result.payment.coversTo, result.payment.note, now, now),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "payment.record", paymentId, JSON.stringify({ account_id: account.id, kind: result.payment.kind, amount_rs: result.payment.amountRs }), now),
  ];
  statements.push(...accountLedgerRecompute(context.env.DB, account.id, dayKey(new Date(now))));
  await context.env.DB.batch(statements);
  return context.json({ data: { id: paymentId, ...result.payment, account: result.account } }, 201);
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
  if (payment === undefined || payment.kind !== "pack" || payment.voidedAt !== null) return apiError("not_found", 404, en.notFound);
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

accountRoutes.patch("/:accountId/payments/:paymentId", async (context) => {
  const parsed = EditPaymentSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const old = await db.select().from(payments).where(and(eq(payments.id, context.req.param("paymentId")), eq(payments.accountId, context.req.param("accountId")))).get();
  if (old === undefined || old.voidedAt !== null) return apiError("not_found", 404, en.notFound);
  const amountRs = parsed.data.amount_rs ?? old.amountRs;
  const note = parsed.data.note === undefined ? old.note : parsed.data.note;
  const paidOn = parsed.data.paid_on ?? old.paidOn;
  if (old.kind === "complimentary" && (amountRs !== 0 || note === null || note.length === 0)) return apiError("invalid_request", 400, en.invalidRequest);
  if (old.kind === "pack" && amountRs === 0 && (note === null || note.length === 0)) return apiError("invalid_request", 400, en.invalidRequest);
  if (old.kind !== "pack" && old.kind !== "complimentary" && amountRs <= 0) return apiError("invalid_request", 400, en.invalidRequest);
  const now = Date.now();
  const account = await db.select().from(accounts).where(eq(accounts.id, old.accountId)).get();
  if (account === undefined) return apiError("not_found", 404, en.notFound);
  const history = await db.select().from(payments).where(eq(payments.accountId, old.accountId)).all();
  try {
    recomputeAccount(accountStatusInput(account), history.map((payment) => payment.id === old.id
      ? { ...toLedgerPayment(payment), paidOn, voidedAt: null }
      : toLedgerPayment(payment)), dayKey(new Date(now)));
  } catch { return apiError("invalid_request", 400, en.invalidRequest); }
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE payments SET amount_rs = ?, paid_on = ?, note = ?, updated_at = ? WHERE id = ? AND account_id = ? AND voided_at IS NULL")
      .bind(amountRs, paidOn, note, now, old.id, old.accountId),
    ...accountLedgerRecompute(context.env.DB, old.accountId, dayKey(new Date(now))),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now + 1), context.get("actor").id, "payment.edit", old.id, JSON.stringify({ changed_fields: Object.keys(parsed.data) }), now),
  ]);
  return context.json({ data: { id: old.id, amount_rs: amountRs, paid_on: paidOn, note } });
});

accountRoutes.post("/:accountId/payments/:paymentId/void", async (context) => {
  const parsed = z.strictObject({ void_reason: z.string().trim().min(1).max(500) }).safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400, en.invalidRequest);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const payment = await db.select().from(payments).where(and(eq(payments.id, context.req.param("paymentId")), eq(payments.accountId, context.req.param("accountId")))).get();
  if (payment === undefined || payment.voidedAt !== null) return apiError("not_found", 404, en.notFound);
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE payments SET voided_at = ?, void_reason = ?, updated_at = ? WHERE id = ? AND account_id = ? AND voided_at IS NULL")
      .bind(now, parsed.data.void_reason, now, payment.id, payment.accountId),
    ...accountLedgerRecompute(context.env.DB, payment.accountId, dayKey(new Date(now))),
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

function accountStatusInput(account: typeof accounts.$inferSelect): AccountStatusInput {
  return { plan: account.plan, status: account.status, trialEndsAt: account.trialEndsAt, paidUntil: account.paidUntil,
    graceDays: account.graceDays, leaveReason: account.leaveReason };
}

function toLedgerPayment(payment: typeof payments.$inferSelect): LedgerPayment {
  return {
    id: payment.id, kind: payment.kind, packKey: payment.packKey, planAtPayment: payment.planAtPayment,
    paidOn: payment.paidOn, coversTo: payment.coversTo, createdAt: payment.createdAt.getTime(),
    voidedAt: payment.voidedAt?.getTime() ?? null,
  };
}

async function parseJson(request: Request): Promise<unknown | null> {
  try { return await request.clone().json(); } catch { return null; }
}

function apiError(code: string, status: number, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}
