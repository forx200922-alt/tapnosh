import { and, gte, isNull, lte, ne, sum } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { dayKey, dayNumber, lastDayOfMonth } from "../../shared/time";
import { payments } from "../lib/schema";

const DateKey = z.string().refine((value) => {
  try { dayNumber(value); return true; } catch { return false; }
});
export const EarningsQuery = z.discriminatedUnion("period", [
  z.strictObject({ period: z.literal("month") }),
  z.strictObject({ period: z.literal("year") }),
  z.strictObject({ period: z.literal("custom"), from: DateKey, to: DateKey })
    .refine(({ from, to }) => from <= to),
]);

export function earningsRange(query: z.infer<typeof EarningsQuery>, today: string): { from: string; to: string } {
  dayNumber(today);
  if (query.period === "custom") return { from: query.from, to: query.to };
  if (query.period === "year") return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  const month = today.slice(0, 7);
  return { from: `${month}-01`, to: lastDayOfMonth(month) };
}

export const earningsRoutes = new Hono<{ Bindings: Env }>();
earningsRoutes.get("/earnings", async (context) => {
  const query = EarningsQuery.safeParse(context.req.query());
  if (!query.success) return context.json({ error: "invalid_request" }, 400);
  const range = earningsRange(query.data, dayKey(new Date()));
  const db = drizzle(context.env.DB);
  const [result] = await db.select({ total: sum(payments.amountRs) }).from(payments).where(and(
    isNull(payments.voidedAt), ne(payments.kind, "complimentary"),
    gte(payments.paidOn, range.from), lte(payments.paidOn, range.to),
  ));
  return context.json({ data: { ...range, total: Number(result?.total ?? 0) } });
});
