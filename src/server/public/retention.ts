import { EVENT_RETENTION_MONTHS, EXPIRED_VOUCHER_RETENTION_DAYS, PUBLIC_API_RATE_RETENTION_MS } from "../../shared/constants";

export function monthsAgoUtc(now: number, months: number): number {
  if (!Number.isInteger(months) || months < 0) throw new RangeError("months must be a non-negative integer");
  const source = new Date(now);
  const target = new Date(now);
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() - months);
  const lastTargetDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(source.getUTCDate(), lastTargetDay));
  target.setUTCHours(source.getUTCHours(), source.getUTCMinutes(), source.getUTCSeconds(), source.getUTCMilliseconds());
  return target.getTime();
}

export async function cleanupPublicRetention(database: D1Database, now: number): Promise<void> {
  const eventsCutoff = monthsAgoUtc(now, EVENT_RETENTION_MONTHS);
  const voucherCutoff = now - EXPIRED_VOUCHER_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const limiterCutoff = now - PUBLIC_API_RATE_RETENTION_MS;
  await database.batch([
    database.prepare("DELETE FROM events WHERE created_at < ?").bind(eventsCutoff),
    database.prepare("DELETE FROM vouchers WHERE expires_at < ?").bind(voucherCutoff),
    database.prepare("DELETE FROM public_rate_limits WHERE window_start < ?").bind(limiterCutoff),
  ]);
}
