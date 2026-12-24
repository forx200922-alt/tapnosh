import { ReactUiIcon } from "../shared/react-ui-icon";
import { createElement as h, useEffect, useState } from "react";
import { z } from "zod";
import { ADMIN_RIDDLE_PAGE_SIZE } from "../shared/constants";
import type { TranslationKey } from "../shared/i18n";

const RiddleSchema = z.strictObject({
  id: z.number().int().positive(), question_en: z.string(), question_ru: z.string(), options_en: z.array(z.string()).length(4), options_ru: z.array(z.string()).length(4),
  correct_index: z.number().int().min(0).max(3), hint_en: z.string(), hint_ru: z.string(), explanation_en: z.string(), explanation_ru: z.string(),
  category: z.string(), difficulty: z.enum(["easy", "medium", "hard"]), active: z.boolean(),
});
const RiddleContentSchema = RiddleSchema.omit({ id: true });
const ListSchema = z.strictObject({ data: z.strictObject({ items: z.array(RiddleSchema) }) });
const PreviewSchema = z.strictObject({ data: z.strictObject({ preview: z.array(RiddleContentSchema), valid_count: z.number().int(), duplicate_rows: z.array(z.number().int()), imported_count: z.number().int(), committed: z.boolean() }) });
const ImportErrorSchema = z.strictObject({ error: z.strictObject({ code: z.literal("invalid_import"), rows: z.array(z.strictObject({ row: z.number().int(), message: z.string() })) }) });
type Riddle = z.infer<typeof RiddleSchema>;
type RiddleContent = z.infer<typeof RiddleContentSchema>;
type Translator = (key: TranslationKey) => string;

const difficultyKeys: Record<RiddleContent["difficulty"], TranslationKey> = { easy: "riddlesDifficultyEasy", medium: "riddlesDifficultyMedium", hard: "riddlesDifficultyHard" };
const emptyRiddle = (): RiddleContent => ({ question_en: "", question_ru: "", options_en: ["", "", "", ""], options_ru: ["", "", "", ""], correct_index: 0, hint_en: "", hint_ru: "", explanation_en: "", explanation_ru: "", category: "general", difficulty: "medium", active: true });

export function RiddlesAdmin({ t }: { t: Translator }) {
  const [items, setItems] = useState<Riddle[]>([]);
  const [draft, setDraft] = useState<RiddleContent>(emptyRiddle);
  const [editing, setEditing] = useState<number | null>(null);
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<z.infer<typeof PreviewSchema>["data"] | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [listFilter, setListFilter] = useState<"all" | "active" | "disabled">("all");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const value = await request<unknown>("/api/admin/riddles");
      const parsed = ListSchema.safeParse(value);
      if (!parsed.success) throw new Error();
      setItems(parsed.data.data.items);
      setError("");
    } catch { setError(t("riddlesLoadError")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const setField = <K extends keyof RiddleContent>(key: K, value: RiddleContent[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const resetEditor = () => { setDraft(emptyRiddle()); setEditing(null); setNotice(""); };
  const save = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      await request(editing === null ? "/api/admin/riddles" : `/api/admin/riddles/${editing}`, { method: editing === null ? "POST" : "PUT", body: JSON.stringify(draft) });
      resetEditor(); setNotice(t("riddlesSaved")); await load();
    } catch { setError(t("riddlesSaveError")); }
    finally { setBusy(false); }
  };
  const edit = (item: Riddle) => { setDraft(toContent(item)); setEditing(item.id); setNotice(""); document.getElementById("riddle-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const toggleActive = async (item: Riddle) => {
    setTogglingId(item.id); setError(""); setNotice("");
    try { await request(`/api/admin/riddles/${item.id}/active`, { method: "PATCH", body: JSON.stringify({ active: !item.active }) }); await load(); }
    catch { setError(t("riddlesSaveError")); }
    finally { setTogglingId(null); }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setFormat(file.name.toLowerCase().endsWith(".json") ? "json" : "csv");
    setFileName(file.name); setContent(await file.text()); setPreview(null); setNotice("");
  };
  const inspect = async (commit: boolean) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const value = await request<unknown>(`/api/admin/riddles/import${commit ? "" : "/preview"}`, { method: "POST", body: JSON.stringify({ format, content }) });
      const parsed = PreviewSchema.safeParse(value);
      if (!parsed.success) throw new Error();
      setPreview(parsed.data.data);
      if (commit) { setNotice(t("riddlesImportComplete")); await load(); }
    } catch (reason) {
      const failure = ImportErrorSchema.safeParse(reason instanceof RequestError ? reason.body : null);
      setError(failure.success ? `${t("riddlesInvalidRows")}: ${failure.data.error.rows.map(({ row }) => row).join(", ")}` : t("riddlesImportError"));
    } finally { setBusy(false); }
  };

  const activeCount = items.filter((item) => item.active).length;
  const filtered = items.filter((item) => {
    if (listFilter === "active" && !item.active) return false;
    if (listFilter === "disabled" && item.active) return false;
    const query = search.trim().toLocaleLowerCase("en-PK");
    return query === "" || `${item.question_en} ${item.question_ru} ${item.category}`.toLocaleLowerCase("en-PK").includes(query);
  });

  const pageCount = Math.max(1, Math.ceil(filtered.length / ADMIN_RIDDLE_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageItems = filtered.slice(currentPage * ADMIN_RIDDLE_PAGE_SIZE, (currentPage + 1) * ADMIN_RIDDLE_PAGE_SIZE);
  return h("div", { className: "riddles-admin" },
    h("header", { className: "riddles-page-heading" },
      h("div", { className: "riddles-page-title" },
        h("span", { className: "riddles-heading-icon", "aria-hidden": "true" }, h(ReactUiIcon, { name: "question", size: 25 })),
        h("div", null, h("h2", null, t("riddles")), h("p", null, t("riddlesDescription")))),
      h("div", { className: "riddles-summary" },
        h("div", { className: "riddles-summary-item" }, h("strong", null, items.length.toLocaleString("en-PK")), h("span", null, t("riddlesTotal"))),
        h("div", { className: "riddles-summary-item is-active" }, h("strong", null, activeCount.toLocaleString("en-PK")), h("span", null, t("riddlesActiveCount"))))),
    error && h("p", { role: "alert", className: "riddles-alert is-error" }, h("span", { "aria-hidden": "true" }, h(ReactUiIcon, { name: "warning", size: 14 })), error),
    notice && h("p", { role: "status", className: "riddles-alert is-success" }, h(ReactUiIcon, { name: "circle-check", size: 18 }), notice),
    h("div", { className: "riddles-jump" }, h("a", { className: "admin-secondary", href: "#riddle-bank" }, t("riddleBank"))),
    h("div", { className: "riddles-workspace", id: "riddle-editor" },
      h("section", { className: "admin-card riddles-editor" },
        h("header", { className: "riddles-section-heading" },
          h("div", null, h("span", { className: "riddles-step" }, editing === null ? "01" : t("riddlesEditing")), h("h3", null, t(editing === null ? "riddlesAdd" : "riddlesEdit")), h("p", null, t("riddlesEditorDescription"))),
          editing !== null && h("span", { className: "riddles-editing-badge" }, `${t("riddlesEditing")}: ${editing}`)),
        h("div", { className: "riddles-form-grid" },
          field(t("riddlesQuestionEnglish"), draft.question_en, (value) => setField("question_en", value), true, "text"),
          field(t("riddlesQuestionRomanUrdu"), draft.question_ru, (value) => setField("question_ru", value), true, "text"),
          field(t("riddlesOptionsEnglish"), draft.options_en.join("\n"), (value) => setField("options_en", lines(value)), true, "options"),
          field(t("riddlesOptionsRomanUrdu"), draft.options_ru.join("\n"), (value) => setField("options_ru", lines(value)), true, "options"),
          h("label", { className: "admin-field riddles-correct-field" }, h("span", null, t("riddlesCorrectAnswer")), h("select", { value: draft.correct_index, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setField("correct_index", Number(event.currentTarget.value)) }, ...[0, 1, 2, 3].map((value) => h("option", { key: value, value }, String(value + 1))))),
          h("label", { className: "admin-field riddles-category-field" }, h("span", null, t("riddlesCategory")), h("input", { value: draft.category, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setField("category", event.currentTarget.value) })),
          field(t("riddlesHintEnglish"), draft.hint_en, (value) => setField("hint_en", value), true, "text"),
          field(t("riddlesHintRomanUrdu"), draft.hint_ru, (value) => setField("hint_ru", value), true, "text"),
          field(t("riddlesExplanationEnglish"), draft.explanation_en, (value) => setField("explanation_en", value), true, "text"),
          field(t("riddlesExplanationRomanUrdu"), draft.explanation_ru, (value) => setField("explanation_ru", value), true, "text"),
          h("label", { className: "admin-field riddles-difficulty-field" }, h("span", null, t("riddlesDifficulty")), h("select", { value: draft.difficulty, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setField("difficulty", event.currentTarget.value as RiddleContent["difficulty"]) }, ...(["easy", "medium", "hard"] as const).map((value) => h("option", { key: value, value }, t(difficultyKeys[value]))))),
          h("label", { className: "riddles-active-toggle" }, h("input", { type: "checkbox", checked: draft.active, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setField("active", event.currentTarget.checked) }), h("span", null, h("strong", null, t("riddlesActive")), h("small", null, t("riddlesActiveDescription"))))),
        h("div", { className: "riddles-form-actions" }, h("button", { className: "admin-primary", disabled: busy, onClick: () => void save() }, busy ? t("loading") : t(editing === null ? "riddlesAdd" : "save")), editing !== null && h("button", { className: "admin-secondary", disabled: busy, onClick: resetEditor }, t("cancel"))),
      ),
      h("section", { className: "admin-card riddles-import" },
        h("header", { className: "riddles-section-heading" }, h("div", null, h("span", { className: "riddles-step" }, "02"), h("h3", null, t("riddlesImport")), h("p", null, t("riddlesImportDescription")))),
        h("div", { className: "riddles-import-formats" },
          h("label", { className: "admin-field" }, h("span", null, t("riddlesFormat")), h("select", { value: format, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => { setFormat(event.currentTarget.value as "csv" | "json"); setPreview(null); } }, h("option", { value: "csv" }, "CSV"), h("option", { value: "json" }, "JSON"))),
          h("label", { className: "riddles-file-picker" }, h("input", { type: "file", accept: format === "csv" ? ".csv,text/csv" : ".json,application/json", onChange: (event: React.ChangeEvent<HTMLInputElement>) => void upload(event.currentTarget.files?.[0]) }), h("span", { className: "riddles-file-icon", "aria-hidden": "true" }, h(ReactUiIcon, { name: "upload", size: 16 })), h("span", null, h("strong", null, t("riddlesChooseFile")), h("small", null, fileName || t("riddlesSupportedFormats"))))),
        h("div", { className: "riddles-template-links" }, h("a", { href: "/templates/riddles-template.csv", download: true }, t("riddlesCsvTemplate")), h("a", { href: "/templates/riddles-template.json", download: true }, t("riddlesJsonTemplate"))),
        h("label", { className: "riddles-import-content" }, h("span", null, t("riddlesImportContent")), h("textarea", { className: "riddles-import-text", value: content, rows: 8, placeholder: t("riddlesImportHint"), onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => { setContent(event.currentTarget.value); setPreview(null); setFileName(""); } })),
        h("div", { className: "riddles-import-actions" }, h("button", { className: "admin-secondary", disabled: busy || content.trim() === "", onClick: () => void inspect(false) }, t("riddlesPreview"))),
        preview && h("div", { className: "riddles-preview", role: "status" },
          h("div", { className: "riddles-preview-summary" }, h("p", null, h("strong", null, preview.valid_count.toLocaleString("en-PK")), h("span", null, t("riddlesValidCount"))), h("p", null, h("strong", null, preview.duplicate_rows.length.toLocaleString("en-PK")), h("span", null, t("riddlesDuplicateCount")))),
          preview.duplicate_rows.length > 0 && h("p", { className: "riddles-duplicate-rows" }, `${t("riddlesDuplicateRows")}: ${preview.duplicate_rows.join(", ")}`),
          preview.preview.length > 0 && h("div", { className: "riddles-preview-questions" }, ...preview.preview.slice(0, 3).map((riddle, index) => h("p", { key: `${index}-${riddle.question_en}` }, riddle.question_en))),
          preview.valid_count > 0 && h("button", { className: "admin-primary", disabled: busy, onClick: () => void inspect(true) }, t("riddlesImport"))),
      ),
    ),
    h("section", { className: "admin-card riddles-list", id: "riddle-bank" },
      h("header", { className: "riddles-list-heading" }, h("div", null, h("span", { className: "riddles-step" }, "03"), h("h3", null, t("riddlesList")), h("p", null, t("riddlesListDescription"))), h("span", { className: "riddles-list-count" }, filtered.length.toLocaleString("en-PK"))),
      h("div", { className: "riddles-list-toolbar" },
        h("label", { className: "riddles-search" }, h(ReactUiIcon, { name: "search", size: 17 }), h("input", { className: "admin-input", type: "search", value: search, placeholder: t("riddlesSearch"), "aria-label": t("riddlesSearch"), onChange: (event: React.ChangeEvent<HTMLInputElement>) => { setSearch(event.currentTarget.value); setPage(0); } })),
        h("div", { className: "riddles-filter", role: "group", "aria-label": t("riddlesFilterLabel") }, ...([ ["all", "riddlesFilterAll"], ["active", "riddlesActive"], ["disabled", "riddlesDisabled"] ] as const).map(([value, label]) => h("button", { key: value, type: "button", "aria-pressed": listFilter === value, onClick: () => { setListFilter(value); setPage(0); } }, t(label)))),
      ),
      loading
        ? h("p", { className: "riddles-list-state", role: "status" }, t("riddlesLoading"))
        : filtered.length === 0
          ? h("div", { className: "riddles-empty-state" }, h("span", { "aria-hidden": "true" }, h(ReactUiIcon, { name: "question", size: 18 })), h("strong", null, t(items.length === 0 ? "riddlesEmptyTitle" : "riddlesNoMatches")), h("p", null, t(items.length === 0 ? "riddlesEmptyDescription" : "riddlesNoMatchesDescription")))
          : h("div", { className: "riddles-list-items" }, ...pageItems.map((item) => h("article", { className: "riddle-admin-row", key: item.id },
            h("div", { className: "riddle-admin-copy" }, h("strong", null, item.question_en), h("span", { className: "riddle-admin-roman" }, item.question_ru), h("div", { className: "riddle-admin-meta" }, h("span", { className: "riddle-category" }, item.category), h("span", { className: `riddle-difficulty is-${item.difficulty}` }, t(difficultyKeys[item.difficulty])), h("span", { className: `riddle-state is-${item.active ? "active" : "disabled"}` }, t(item.active ? "riddlesActive" : "riddlesDisabled")))),
            h("div", { className: "riddles-actions" }, h("button", { className: "admin-secondary", onClick: () => edit(item) }, t("riddlesEdit")), h("button", { className: "admin-secondary", disabled: togglingId === item.id, onClick: () => void toggleActive(item) }, t(item.active ? "riddlesDisable" : "riddlesEnable"))),
          ))),
      pageCount > 1 && h("nav", { className: "riddles-pagination", "aria-label": t("riddleBank") },
        h("button", { className: "admin-secondary", disabled: currentPage === 0, onClick: () => setPage(currentPage - 1) }, t("previousPage")),
        h("span", { role: "status" }, t("pageLabel") + " " + (currentPage + 1) + " " + t("ofLabel") + " " + pageCount),
        h("button", { className: "admin-secondary", disabled: currentPage === pageCount - 1, onClick: () => setPage(currentPage + 1) }, t("nextPage"))),
    ),
  );
}

function field(label: string, value: string, onChange: (value: string) => void, multiline = false, variant = "text") {
  const control = multiline
    ? h("textarea", { value, rows: 4, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => onChange(event.currentTarget.value) })
    : h("input", { value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(event.currentTarget.value) });
  return h("label", { className: `admin-field riddles-field is-${variant}` }, h("span", null, label), control);
}
function lines(value: string): string[] { return value.split(/\r?\n/u).slice(0, 4); }
function toContent(item: Riddle): RiddleContent { return { question_en: item.question_en, question_ru: item.question_ru, options_en: item.options_en, options_ru: item.options_ru, correct_index: item.correct_index, hint_en: item.hint_en, hint_ru: item.hint_ru, explanation_en: item.explanation_en, explanation_ru: item.explanation_ru, category: item.category, difficulty: item.difficulty, active: item.active }; }
async function request<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new RequestError(value);
  return value as T;
}
class RequestError extends Error { constructor(readonly body: unknown) { super("request_failed"); } }
