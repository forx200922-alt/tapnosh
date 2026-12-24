import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import type { AdminActor } from "./authentication";

type Environment = { Bindings: Env; Variables: { actor: AdminActor } };
export const adminRiddleRoutes = new Hono<Environment>();

const RiddleContentSchema = z.strictObject({
  question_en: z.string().trim().min(1).max(500), question_ru: z.string().trim().min(1).max(700),
  options_en: z.array(z.string().trim().min(1).max(150)).length(4), options_ru: z.array(z.string().trim().min(1).max(200)).length(4),
  correct_index: z.number().int().min(0).max(3), hint_en: z.string().trim().min(1).max(300), hint_ru: z.string().trim().min(1).max(400),
  explanation_en: z.string().trim().min(1).max(500), explanation_ru: z.string().trim().min(1).max(700),
  category: z.string().trim().min(1).max(50).default("general"), difficulty: z.enum(["easy", "medium", "hard"]).default("medium"), active: z.boolean().default(true),
});
const ImportSchema = z.strictObject({ format: z.enum(["json", "csv"]), content: z.string().min(1).max(1_000_000) });
const RiddleRowSchema = RiddleContentSchema.extend({ id: z.number().int().positive() });
const RiddleImportRowSchema = RiddleContentSchema.extend({ id: z.number().int().positive().optional() });
const ListResponseSchema = z.strictObject({ data: z.strictObject({ items: z.array(RiddleRowSchema) }) });

adminRiddleRoutes.get("/riddles", async (context) => {
  const query = z.strictObject({ active: z.enum(["all", "true", "false"]).default("all") }).safeParse(context.req.query());
  if (!query.success) return error("invalid_request", 400);
  const where = query.data.active === "all" ? "" : " WHERE active = ?";
  const statement = context.env.DB.prepare(`SELECT id, question_en, question_ru, options_en, options_ru, correct_index, hint_en, hint_ru, explanation_en, explanation_ru, category, difficulty, active FROM riddles${where} ORDER BY id DESC`);
  const result = query.data.active === "all" ? await statement.all<RiddleDbRow>() : await statement.bind(Number(query.data.active === "true")).all<RiddleDbRow>();
  return context.json(ListResponseSchema.parse({ data: { items: (result.results ?? []).map(parseRiddleRow) } }));
});

adminRiddleRoutes.post("/riddles", async (context) => {
  const body = RiddleContentSchema.safeParse(await json(context.req.raw));
  if (!body.success) return error("invalid_request", 400);
  if (await duplicateQuestion(context.env.DB, body.data.question_en)) return error("duplicate_riddle", 409);
  const result = await context.env.DB.prepare(`INSERT INTO riddles (question_en, question_ru, options_en, options_ru, correct_index, hint_en, hint_ru, explanation_en, explanation_ru, category, difficulty, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values(body.data)).run();
  const id = Number(result.meta.last_row_id);
  const row = await context.env.DB.prepare("SELECT id, question_en, question_ru, options_en, options_ru, correct_index, hint_en, hint_ru, explanation_en, explanation_ru, category, difficulty, active FROM riddles WHERE id = ?").bind(id).first<RiddleDbRow>();
  if (row === null) return error("server_error", 500);
  return context.json({ data: { item: RiddleRowSchema.parse(parseRiddleRow(row)) } }, 201);
});

adminRiddleRoutes.put("/riddles/:id", async (context) => {
  const params = z.strictObject({ id: z.coerce.number().int().positive() }).safeParse(context.req.param());
  const body = RiddleContentSchema.safeParse(await json(context.req.raw));
  if (!params.success || !body.success) return error("invalid_request", 400);
  if (await duplicateQuestion(context.env.DB, body.data.question_en, params.data.id)) return error("duplicate_riddle", 409);
  const result = await context.env.DB.prepare(`UPDATE riddles SET question_en = ?, question_ru = ?, options_en = ?, options_ru = ?, correct_index = ?, hint_en = ?, hint_ru = ?, explanation_en = ?, explanation_ru = ?, category = ?, difficulty = ?, active = ? WHERE id = ?`)
    .bind(...values(body.data), params.data.id).run();
  if (result.meta.changes !== 1) return error("not_found", 404);
  return context.json({ data: { item: { id: params.data.id, ...body.data } } });
});

adminRiddleRoutes.patch("/riddles/:id/active", async (context) => {
  const params = z.strictObject({ id: z.coerce.number().int().positive() }).safeParse(context.req.param());
  const body = z.strictObject({ active: z.boolean() }).safeParse(await json(context.req.raw));
  if (!params.success || !body.success) return error("invalid_request", 400);
  const result = await context.env.DB.prepare("UPDATE riddles SET active = ? WHERE id = ?").bind(Number(body.data.active), params.data.id).run();
  return result.meta.changes === 1 ? context.json({ data: { id: params.data.id, active: body.data.active } }) : error("not_found", 404);
});

adminRiddleRoutes.post("/riddles/import/preview", async (context) => importRiddles(context, false));
adminRiddleRoutes.post("/riddles/import", async (context) => importRiddles(context, true));

async function importRiddles(context: Context<Environment>, commit: boolean): Promise<Response> {
  const request = ImportSchema.safeParse(await json(context.req.raw));
  if (!request.success) return error("invalid_request", 400);
  const parsed = parseImport(request.data.format, request.data.content);
  if (!parsed.success) return context.json({ error: { code: "invalid_import", rows: parsed.errors } }, 400);
  const existing = await context.env.DB.prepare("SELECT question_en FROM riddles").all<{ question_en: string }>();
  const seen = new Set((existing.results ?? []).map(({ question_en }) => normalize(question_en)));
  const duplicates: number[] = []; const unique: z.infer<typeof RiddleContentSchema>[] = [];
  parsed.rows.forEach((row, index) => { const key = normalize(row.question_en); if (seen.has(key)) duplicates.push(index + 1); else { seen.add(key); unique.push(row); } });
  let imported = 0;
  if (commit) {
    for (const row of unique) {
      await context.env.DB.prepare(`INSERT INTO riddles (question_en, question_ru, options_en, options_ru, correct_index, hint_en, hint_ru, explanation_en, explanation_ru, category, difficulty, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values(row)).run();
      imported += 1;
    }
  }
  return context.json(z.strictObject({ data: z.strictObject({ preview: z.array(RiddleContentSchema), valid_count: z.number().int(), duplicate_rows: z.array(z.number().int()), imported_count: z.number().int(), committed: z.boolean() }) })
    .parse({ data: { preview: unique, valid_count: unique.length, duplicate_rows: duplicates, imported_count: imported, committed: commit } }));
}

function parseImport(format: "json" | "csv", content: string): { success: true; rows: z.infer<typeof RiddleContentSchema>[] } | { success: false; errors: Array<{ row: number; message: string }> } {
  let raw: unknown;
  try { raw = format === "json" ? JSON.parse(content) as unknown : csvObjects(content); } catch { return { success: false, errors: [{ row: 0, message: "invalid_file" }] }; }
  const array = z.array(z.unknown()).safeParse(raw);
  if (!array.success) return { success: false, errors: [{ row: 0, message: "expected_array" }] };
  const rows: z.infer<typeof RiddleContentSchema>[] = []; const errors: Array<{ row: number; message: string }> = [];
  array.data.forEach((item, index) => { const parsed = RiddleImportRowSchema.safeParse(item); if (parsed.success) rows.push(parsed.data); else errors.push({ row: index + 1, message: "invalid_row" }); });
  return errors.length > 0 ? { success: false, errors } : { success: true, rows };
}

function csvObjects(content: string): unknown[] {
  const rows = parseCsv(content); if (rows.length < 2) return [];
  const headers = rows[0]!.map((value) => value.trim());
  return rows.slice(1).filter((row) => row.some((value) => value.trim() !== "")).map((row) => {
    const record: Record<string, unknown> = Object.fromEntries(headers.map((key, index) => [key, row[index] ?? ""]));
    for (const key of ["options_en", "options_ru"]) record[key] = JSON.parse(String(record[key]));
    record.correct_index = Number(record.correct_index);
    if (record.id === "") delete record.id;
    record.active = record.active === "" ? true : record.active === "true" || record.active === "1";
    return record;
  });
}

function parseCsv(content: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let index = 0; index < content.length; index += 1) {
    const character = content[index]!;
    if (quoted && character === '"' && content[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (!quoted && character === ",") { row.push(cell); cell = ""; }
    else if (!quoted && (character === "\n" || character === "\r")) { if (character === "\r" && content[index + 1] === "\n") index += 1; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += character;
  }
  if (quoted) throw new Error("unclosed_csv_quote");
  if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

function parseRiddleRow(row: RiddleDbRow): unknown {
  return { ...row, options_en: parseArray(row.options_en), options_ru: parseArray(row.options_ru), active: Boolean(row.active) };
}
function parseArray(value: string): unknown { try { return JSON.parse(value) as unknown; } catch { return null; } }
function values(row: z.infer<typeof RiddleContentSchema>): (string | number)[] { return [row.question_en, row.question_ru, JSON.stringify(row.options_en), JSON.stringify(row.options_ru), row.correct_index, row.hint_en, row.hint_ru, row.explanation_en, row.explanation_ru, row.category, row.difficulty, Number(row.active)]; }
async function duplicateQuestion(database: D1Database, value: string, excludeId?: number): Promise<boolean> {
  const rows = excludeId === undefined
    ? await database.prepare("SELECT question_en FROM riddles").all<{ question_en: string }>()
    : await database.prepare("SELECT question_en FROM riddles WHERE id != ?").bind(excludeId).all<{ question_en: string }>();
  const normalized = normalize(value);
  return (rows.results ?? []).some(({ question_en }) => normalize(question_en) === normalized);
}
function normalize(value: string): string { return value.trim().replace(/\s+/gu, " ").toLocaleLowerCase(); }
async function json(request: Request): Promise<unknown> { try { return await request.json(); } catch { return null; } }
function error(code: string, status: number): Response { return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } }); }
type RiddleDbRow = { id: number; question_en: string; question_ru: string; options_en: string; options_ru: string; correct_index: number; hint_en: string; hint_ru: string; explanation_en: string; explanation_ru: string; category: string; difficulty: "easy" | "medium" | "hard"; active: number };
