import { Hono } from "hono";
import { z } from "zod";
import { createUlid } from "../../../shared/ids";
import { nowTimestamp } from "../../../shared/time";
import { en } from "../../../shared/i18n/en";
import { createMediaStorage } from "../../lib/storage";
import type { AdminActor } from "../authentication";

type AccountDeleteEnvironment = { Bindings: Env; Variables: { actor: AdminActor } };
export const accountDeleteRoutes = new Hono<AccountDeleteEnvironment>();

const DeleteAccountSchema = z.strictObject({ confirm_business_name: z.string().trim().min(1).max(120) });

accountDeleteRoutes.delete("/:id", async (context) => {
  let body: unknown;
  try { body = await context.req.json(); } catch { body = null; }
  const parsed = DeleteAccountSchema.safeParse(body);
  if (!parsed.success) return apiError("invalid_request", 400);

  const accountId = context.req.param("id");
  const account = await context.env.DB.prepare("SELECT business_name FROM accounts WHERE id = ?")
    .bind(accountId).first<{ business_name: string }>();
  if (account === null) return apiError("not_found", 404);
  if (parsed.data.confirm_business_name !== account.business_name) return apiError("confirmation_mismatch", 409);

  const restaurants = await context.env.DB.prepare("SELECT id FROM restaurants WHERE account_id = ?")
    .bind(accountId).all<{ id: string }>();
  const storage = createMediaStorage(context.env);
  try {
    for (const restaurant of restaurants.results ?? []) {
      const prefix = `restaurants/${restaurant.id}/`;
      let cursor: string | undefined;
      do {
        const page = await storage.list(prefix, cursor, 500);
        await Promise.all(page.objects.map(({ key }) => storage.delete(key)));
        cursor = page.truncated ? page.cursor ?? undefined : undefined;
      } while (cursor !== undefined);
      await context.env.DB.prepare("DELETE FROM media_objects WHERE key LIKE ?").bind(`${prefix}%`).run();
    }
  } catch {
    console.error("tapnosh_account_media_delete_failed", { requestId: context.req.header("cf-ray") ?? "unavailable" });
    return apiError("server_error", 500);
  }

  const now = nowTimestamp();
  try {
    await context.env.DB.batch([
      context.env.DB.prepare(`UPDATE cards SET status = 'retired', restaurant_id = NULL
        WHERE restaurant_id IN (SELECT id FROM restaurants WHERE account_id = ?)`)
        .bind(accountId),
      context.env.DB.prepare(`UPDATE payments SET business_name_snapshot = COALESCE(business_name_snapshot, ?), account_id = NULL
        WHERE account_id = ?`).bind(account.business_name, accountId),
      context.env.DB.prepare("DELETE FROM login_attempts WHERE username IN (SELECT username FROM user WHERE accountId = ?)").bind(accountId),
      context.env.DB.prepare("DELETE FROM user WHERE accountId = ?").bind(accountId),
      context.env.DB.prepare("DELETE FROM accounts WHERE id = ?").bind(accountId),
      context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, 'account.delete', ?, ?, ?)")
        .bind(createUlid(now), context.get("actor").id, accountId, JSON.stringify({ restaurant_count: restaurants.results?.length ?? 0 }), now),
    ]);
  } catch (error) {
    console.error("tapnosh_account_delete_failed", { requestId: context.req.header("cf-ray") ?? "unavailable", error: error instanceof Error ? error.message : "unknown" });
    return apiError("server_error", 500);
  }
  return context.json({ data: { id: accountId } });
});

function apiError(code: string, status: number): Response {
  const message = code === "not_found" ? en.notFound : code === "confirmation_mismatch" ? en.confirmNameMismatch : status >= 500 ? en.serverError : en.invalidRequest;
  return Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
}
