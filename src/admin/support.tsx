import { ReactUiIcon } from "../shared/react-ui-icon";
import { createElement as h, useEffect, useState } from "react";
import { z } from "zod";
import type { TranslationKey } from "../shared/i18n";

const ListSchema = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({
  id: z.string(), name: z.string(), restaurant_name: z.string(), restaurant_id: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(),
  subject: z.string(), status: z.enum(["new", "read", "resolved"]), created_at: z.number(), has_screenshot: z.boolean(),
})), page: z.number().int(), page_size: z.number().int(), total: z.number().int() }) });
const DetailSchema = z.strictObject({ data: z.strictObject({
  id: z.string(), name: z.string(), restaurant_name: z.string(), restaurant_id: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(),
  subject: z.string(), message: z.string(), status: z.enum(["new", "read", "resolved"]), internal_note: z.string().nullable(), created_at: z.number(), screenshot_url: z.string().nullable(),
}) });
type ListItem = z.infer<typeof ListSchema>["data"]["items"][number];
type Detail = z.infer<typeof DetailSchema>["data"];
type Translator = (key: TranslationKey) => string;
type Status = "all" | "new" | "read" | "resolved";

const FILTERS: readonly { value: Status; label: TranslationKey }[] = [
  { value: "all", label: "supportAll" }, { value: "new", label: "supportNew" },
  { value: "read", label: "supportRead" }, { value: "resolved", label: "supportResolved" },
];
const STATUS_LABELS: Record<ListItem["status"], TranslationKey> = { new: "supportNew", read: "supportRead", resolved: "supportResolved" };

export function SupportInbox({ t, onUnreadChange }: { t: Translator; onUnreadChange: () => void }) {
  const [items, setItems] = useState<ListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [status, setStatus] = useState<Status>("all");
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const loadList = async () => {
    setLoading(true); setError("");
    try {
      const query = new URLSearchParams({ status, q: search, page: "1", page_size: "100" });
      const response = await fetch(`/api/admin/support?${query.toString()}`, { credentials: "same-origin" });
      const parsed = ListSchema.safeParse(await response.json());
      if (!response.ok || !parsed.success) throw new Error("load");
      setItems(parsed.data.data.items);
      setTotal(parsed.data.data.total);
    } catch { setError(t("supportLoadError")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void loadList(); }, [status, search]);

  const openMessage = async (id: string) => {
    setOpeningId(id); setError(""); setSaved(false);
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(id)}`, { credentials: "same-origin" });
      const parsed = DetailSchema.safeParse(await response.json());
      if (!response.ok || !parsed.success) throw new Error("load");
      setSelected(parsed.data.data); setNote(parsed.data.data.internal_note ?? "");
      setItems((current) => current.map((item) => item.id === id ? { ...item, status: parsed.data.data.status } : item));
      onUnreadChange(); void loadList();
    } catch { setError(t("supportLoadError")); }
    finally { setOpeningId(null); }
  };
  const save = async () => {
    if (selected === null) return;
    setSaving(true); setError(""); setSaved(false);
    try {
      const response = await fetch(`/api/admin/support/${encodeURIComponent(selected.id)}`, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: selected.status, internal_note: note }) });
      if (!response.ok) throw new Error("save");
      await loadList(); onUnreadChange(); setSaved(true);
    } catch { setError(t("supportLoadError")); }
    finally { setSaving(false); }
  };

  return h("section", { className: "support-inbox" },
    h("header", { className: "support-page-heading" },
      h("div", { className: "support-page-title" },
        h("span", { className: "support-heading-icon", "aria-hidden": "true" }, h(ReactUiIcon, { name: "message-square", size: 25 })),
        h("div", null, h("h2", null, t("supportInbox")), h("p", null, t("supportPageDescription")))),
      h("div", { className: "support-total-card" }, h("strong", null, total.toLocaleString("en-PK")), h("span", null, t("supportRequests")))),
    h("div", { className: "support-toolbar" },
      h("label", { className: "support-search" },
        h(ReactUiIcon, { name: "search", size: 18 }),
        h("input", { className: "admin-input", type: "search", value: search, placeholder: t("supportSearchHint"), "aria-label": t("supportSearch"), onChange: (event: React.ChangeEvent<HTMLInputElement>) => setSearch(event.target.value) })),
      h("button", { className: "admin-secondary support-refresh", type: "button", disabled: loading, onClick: () => void loadList(), "aria-label": t("supportRefresh") },
        h(ReactUiIcon, { name: "refresh-cw", size: 17 }),
        h("span", null, t("supportRefresh")))),
    h("div", { className: "support-filter-row" },
      h("div", { className: "support-filters", role: "group", "aria-label": t("supportStatus") }, ...FILTERS.map((filter) => h("button", {
        key: filter.value, type: "button", className: "support-filter", "aria-pressed": status === filter.value,
        onClick: () => setStatus(filter.value),
      }, t(filter.label)))),
      h("p", { className: "support-results" }, `${t("supportShowing")} ${items.length.toLocaleString("en-PK")} ${t("supportOf")} ${total.toLocaleString("en-PK")}`)),
    error && h("p", { role: "alert", className: "support-error" }, error),
    saved && h("p", { role: "status", className: "support-saved" }, h(ReactUiIcon, { name: "circle-check", size: 18 }), t("supportSaved")),
    h("div", { className: "support-layout" },
      h("section", { className: "support-list-panel", "aria-label": t("supportInbox"), "aria-busy": loading },
        h("div", { className: "support-list-header" }, h("h3", null, t("supportMessages")), h("span", null, total.toLocaleString("en-PK"))),
        loading
          ? h("div", { className: "support-skeleton-list", "aria-hidden": "true" }, ...Array.from({ length: 5 }, (_, index) => h("div", { key: index, className: "support-skeleton-item" }, h("span"), h("span"), h("span"))))
          : items.length === 0
            ? h("div", { className: "support-empty-list" }, h("span", { className: "support-empty-icon", "aria-hidden": "true" }, h(ReactUiIcon, { name: "message-square", size: 24 })), h("strong", null, t("supportEmptyTitle")), h("p", null, t("supportEmptyDescription")))
            : h("div", { className: "support-list" }, ...items.map((item) => h("button", {
              key: item.id, type: "button", className: `support-list-item${selected?.id === item.id ? " is-selected" : ""}`,
              onClick: () => void openMessage(item.id), disabled: openingId === item.id,
              "aria-current": selected?.id === item.id ? "true" : undefined,
            },
              h("span", { className: "support-item-topline" },
                h("strong", { className: "support-item-subject" }, item.subject),
                h("span", { className: `support-status-badge is-${item.status}` }, h("span", { "aria-hidden": "true" }), t(STATUS_LABELS[item.status]))),
              h("span", { className: "support-item-restaurant" }, item.restaurant_name),
              h("span", { className: "support-item-footer" }, h("span", null, item.name), h("time", { dateTime: new Date(item.created_at).toISOString() }, formatDate(item.created_at))),
              item.has_screenshot && h("span", { className: "support-attachment-hint" }, t("supportHasScreenshot")))))),
      h("article", { className: "support-detail admin-card", "aria-label": t("supportMessage") },
        selected === null
          ? openingId !== null
            ? h("div", { className: "support-detail-empty is-loading", role: "status" }, h("span", { className: "support-detail-empty-icon", "aria-hidden": "true" }), h("p", null, t("supportLoading")))
            : h("div", { className: "support-detail-empty" },
              h("span", { className: "support-detail-empty-icon", "aria-hidden": "true" }, h(ReactUiIcon, { name: "message-square", size: 28 })),
              h("h3", null, t(!loading && total === 0 ? "supportEmptyTitle" : "supportSelectTitle")), h("p", null, t(!loading && total === 0 ? "supportEmptyDescription" : "supportSelectMessage")))
          : h("div", { className: "support-detail-content" },
            h("div", { className: "support-detail-heading" },
              h("div", null, h("span", { className: "support-detail-eyebrow" }, t("supportRequestLabel")), h("h2", null, selected.subject)),
              h("label", { className: "support-status-field" }, h("span", null, t("supportStatus")),
                h("select", { className: "admin-input", value: selected.status, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setSelected({ ...selected, status: event.target.value as Detail["status"] }) },
                  h("option", { value: "new" }, t("supportNew")), h("option", { value: "read" }, t("supportRead")), h("option", { value: "resolved" }, t("supportResolved"))))),
            h("div", { className: "support-contact-card" },
              h("span", { className: "support-contact-avatar", "aria-hidden": "true" }, initials(selected.name)),
              h("div", { className: "support-contact-main" }, h("strong", null, selected.name), h("span", null, `${t("supportRestaurant")}: ${selected.restaurant_name}`)),
              h("time", { dateTime: new Date(selected.created_at).toISOString() }, formatDate(selected.created_at))),
            h("div", { className: "support-contact-links" },
              selected.email && h("a", { href: `mailto:${selected.email}` }, selected.email),
              selected.phone && h("a", { href: `tel:${selected.phone}` }, selected.phone),
              selected.email === null && selected.phone === null && h("span", null, t("supportNoContact"))),
            h("section", { className: "support-message-card" }, h("h3", null, t("supportMessage")), h("p", { className: "support-message" }, selected.message)),
            selected.screenshot_url && h("a", { className: "support-attachment", href: selected.screenshot_url, target: "_blank", rel: "noopener noreferrer" },
              h(ReactUiIcon, { name: "image", size: 18 }), h("span", null, t("supportScreenshot")), h(ReactUiIcon, { name: "arrow-right", size: 16 })),
            h("label", { className: "support-note-label" }, h("span", null, t("supportInternalNote")), h("textarea", { className: "admin-input", rows: 5, value: note, maxLength: 5000, placeholder: t("supportNoteHint"), onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => { setNote(event.target.value); setSaved(false); } })),
            h("div", { className: "support-detail-actions" }, h("span", null, t("supportNotePrivate")), h("button", { className: "admin-primary", disabled: saving, onClick: () => void save() }, saving ? t("loading") : t("supportSave"))))),
    ),
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/u).slice(0, 2).map((part) => part.charAt(0).toLocaleUpperCase("en-PK")).join("");
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
}

