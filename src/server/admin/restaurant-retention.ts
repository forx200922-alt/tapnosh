import { RESTAURANT_RESTORE_DAYS } from "../../shared/constants";
import { createMediaStorage } from "../lib/storage";

type DeletedRestaurant = { id: string; account_id: string; deleted_at: number };

export async function purgeExpiredRestaurants(env: Pick<Env, "DB" | "MEDIA">, now = Date.now()): Promise<number> {
  const cutoff = now - RESTAURANT_RESTORE_DAYS * 24 * 60 * 60 * 1000;
  const rows = await env.DB.prepare("SELECT id, account_id, deleted_at FROM restaurants WHERE deleted_at IS NOT NULL AND deleted_at <= ? ORDER BY deleted_at ASC")
    .bind(cutoff).all<DeletedRestaurant>();
  const storage = createMediaStorage(env);
  let purged = 0;
  for (const row of rows.results ?? []) {
    let cursor: string | undefined;
    do {
      const page = await storage.list(`restaurants/${row.id}/`, cursor, 500);
      await Promise.all(page.objects.map(({ key }) => storage.delete(key)));
      cursor = page.truncated ? page.cursor ?? undefined : undefined;
    } while (cursor !== undefined);

    await env.DB.prepare("DELETE FROM restaurants WHERE id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?").bind(row.id, cutoff).run();
    const remaining = await env.DB.prepare("SELECT id FROM restaurants WHERE account_id = ? LIMIT 1").bind(row.account_id).first<{ id: string }>();
    if (remaining === null) {
      const owners = await env.DB.prepare("SELECT id FROM user WHERE accountId = ? AND role = 'owner'").bind(row.account_id).all<{ id: string }>();
      for (const owner of owners.results ?? []) {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM session WHERE userId = ?").bind(owner.id),
          env.DB.prepare("DELETE FROM user WHERE id = ?").bind(owner.id),
        ]);
      }
    }
    purged += 1;
  }
  return purged;
}
