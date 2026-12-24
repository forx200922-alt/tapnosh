import { Hono } from "hono";
import { z } from "zod";
import { createMediaStorage } from "../lib/storage";

type AdminSupportEnvironment = { Bindings: Env };
export const adminSupportRoutes = new Hono<AdminSupportEnvironment>();

const ListQuerySchema = z.strictObject({
  status: z.enum(["all", "new", "read", "resolved"]).default("all"),
  q: z.string().trim().max(120).default(""),
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().positive().max(100).default(25),
});
const ListResponseSchema = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({
  id: z.string(), name: z.string(), restaurant_name: z.string(), restaurant_id: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(),
  subject: z.string(), status: z.enum(["new", "read", "resolved"]), created_at: z.number(), has_screenshot: z.boolean(),
})), page: z.number().int().positive(), page_size: z.number().int().positive(), total: z.number().int().nonnegative() }) });
const DetailResponseSchema = z.strictObject({ data: z.strictObject({
  id: z.string(), name: z.string(), restaurant_name: z.string(), restaurant_id: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(),
  subject: z.string(), message: z.string(), status: z.enum(["new", "read", "resolved"]), internal_note: z.string().nullable(), created_at: z.number(), screenshot_url: z.string().nullable(),
}) });
const UnreadResponseSchema = z.strictObject({ data: z.strictObject({ count: z.number().int().nonnegative() }) });
const UpdateSchema = z.strictObject({ status: z.enum(["new", "read", "resolved"]).optional(), internal_note: z.string().trim().max(5000).nullable().optional() })
  .refine((body) => body.status !== undefined || body.internal_note !== undefined);

adminSupportRoutes.get("/unread-count", async (context) => {
  const row = await context.env.DB.prepare("SELECT COUNT(*) AS count FROM support_messages WHERE status = 'new'").first<{ count: number }>();
  return context.json(UnreadResponseSchema.parse({ data: { count: row?.count ?? 0 } }));
});

adminSupportRoutes.get("/", async (context) => {
  const query = ListQuerySchema.safeParse(context.req.query());
  if (!query.success) return supportError("invalid_request", 400);
  const { status, q, page, page_size: pageSize } = query.data;
  const search = `%${q.replace(/[\\%_]/gu, "\\$&")}%`;
  const where = `(? = 'all' OR status = ?) AND (? = '' OR name LIKE ? ESCAPE '\\' OR restaurant_name LIKE ? ESCAPE '\\' OR subject LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')`;
  const values = [status, status, q, search, search, search, search, search] as const;
  const [rows, total] = await Promise.all([
    context.env.DB.prepare(`SELECT id, name, restaurant_name, restaurant_id, phone, email, subject, status, created_at,
      CASE WHEN screenshot_key IS NULL THEN 0 ELSE 1 END AS has_screenshot FROM support_messages WHERE ${where}
      ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(...values, pageSize, (page - 1) * pageSize).all<SupportListRow>(),
    context.env.DB.prepare(`SELECT COUNT(*) AS count FROM support_messages WHERE ${where}`).bind(...values).first<{ count: number }>(),
  ]);
  return context.json(ListResponseSchema.parse({ data: { items: (rows.results ?? []).map((row) => ({ ...row, has_screenshot: Boolean(row.has_screenshot) })), page, page_size: pageSize, total: total?.count ?? 0 } }));
});

adminSupportRoutes.get("/:id/screenshot", async (context) => {
  const row = await context.env.DB.prepare("SELECT screenshot_key, screenshot_content_type FROM support_messages WHERE id = ?")
    .bind(context.req.param("id")).first<{ screenshot_key: string | null; screenshot_content_type: string | null }>();
  if (row?.screenshot_key === null || row?.screenshot_key === undefined || row.screenshot_content_type === null) return supportError("not_found", 404);
  const object = await createMediaStorage(context.env).get(row.screenshot_key);
  if (object === null || object.contentType !== row.screenshot_content_type) return supportError("not_found", 404);
  return new Response(object.body, { headers: {
    "Content-Type": row.screenshot_content_type,
    "Content-Length": String(object.size),
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  } });
});

adminSupportRoutes.get("/:id", async (context) => {
  await context.env.DB.prepare("UPDATE support_messages SET status = 'read' WHERE id = ? AND status = 'new'")
    .bind(context.req.param("id")).run();
  const row = await context.env.DB.prepare(`SELECT id, name, restaurant_name, restaurant_id, phone, email, subject, message, status, internal_note, created_at,
    CASE WHEN screenshot_key IS NULL THEN NULL ELSE '/api/admin/support/' || id || '/screenshot' END AS screenshot_url
    FROM support_messages WHERE id = ?`).bind(context.req.param("id")).first<SupportDetailRow>();
  if (row === null) return supportError("not_found", 404);
  return context.json(DetailResponseSchema.parse({ data: row }));
});

adminSupportRoutes.patch("/:id", async (context) => {
  let body: unknown;
  try { body = await context.req.json(); } catch { body = null; }
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) return supportError("invalid_request", 400);
  const id = context.req.param("id");
  const current = await context.env.DB.prepare("SELECT status, internal_note FROM support_messages WHERE id = ?")
    .bind(id).first<{ status: "new" | "read" | "resolved"; internal_note: string | null }>();
  if (current === null) return supportError("not_found", 404);
  const status = parsed.data.status ?? current.status;
  const internalNote = parsed.data.internal_note === undefined ? current.internal_note : parsed.data.internal_note;
  await context.env.DB.prepare("UPDATE support_messages SET status = ?, internal_note = ? WHERE id = ?").bind(status, internalNote, id).run();
  return context.json(z.object({ data: z.object({ id: z.string(), status: z.enum(["new", "read", "resolved"]) }) }).parse({ data: { id, status } }));
});

type SupportListRow = { id: string; name: string; restaurant_name: string; restaurant_id: string | null; phone: string | null; email: string | null; subject: string; status: "new" | "read" | "resolved"; created_at: number; has_screenshot: number };
type SupportDetailRow = Omit<SupportListRow, "has_screenshot"> & { message: string; internal_note: string | null; screenshot_url: string | null };

function supportError(code: string, status: number): Response {
  return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } });
}
