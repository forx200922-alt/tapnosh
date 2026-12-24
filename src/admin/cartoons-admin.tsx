/** @jsxImportSource react */
import { useEffect, useState } from "react";
import { z } from "zod";
import { CartoonSchema } from "../shared/cartoons";
import type { TranslationKey } from "../shared/i18n";

const ListSchema = z.strictObject({ data: z.strictObject({ items: z.array(CartoonSchema), active_limit: z.number().int().positive() }) });
const CheckSchema = z.strictObject({ data: z.strictObject({ temporary: z.number().int().nonnegative() }) });
const ActionSchema = z.union([
  z.strictObject({ data: CartoonSchema }),
  z.strictObject({ data: z.strictObject({ reordered: z.literal(true) }) }),
  z.strictObject({ data: z.strictObject({ deleted: z.literal(true) }) }),
  CheckSchema,
]);
const ErrorSchema = z.object({ error: z.object({ code: z.string() }) });
type Cartoon = z.infer<typeof CartoonSchema>;
type Translator = (key: TranslationKey) => string;
const errors: Record<string, TranslationKey> = {
  invalid_youtube_link: "cartoonInvalid", duplicate_video: "cartoonDuplicate", video_unavailable: "cartoonCannotEmbed",
  video_check_failed: "cartoonCheckFailed", cartoon_active_limit: "cartoonLimit",
};

export function CartoonsAdmin({ t }: { t: Translator }) {
  const [items, setItems] = useState<Cartoon[]>([]);
  const [limit, setLimit] = useState<number | null>(null);
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const load = async () => {
    const response = await fetch("/api/admin/cartoons", { credentials: "include" });
    if (!response.ok) throw new Error();
    const parsed = ListSchema.parse(await response.json());
    setItems(parsed.data.items); setLimit(parsed.data.active_limit);
  };
  useEffect(() => { void load().catch(() => { setFailed(true); setMessage(t("serverError")); }); }, []);
  const action = async (path: string, method: string, payload?: unknown, check = false) => {
    setBusy(true); setMessage(""); setFailed(false);
    try {
      const response = await fetch(`/api/admin/cartoons${path}`, { method, credentials: "include",
        ...(payload === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }) });
      const value: unknown = await response.json();
      if (!response.ok) {
        const parsed = ErrorSchema.safeParse(value);
        setFailed(true); setMessage(t(parsed.success ? errors[parsed.data.error.code] ?? "serverError" : "serverError"));
        return false;
      }
      ActionSchema.parse(value);
      if (check && CheckSchema.parse(value).data.temporary > 0) setMessage(t("cartoonCheckPartial"));
      await load();
      return true;
    } catch { setFailed(true); setMessage(t("serverError")); return false; }
    finally { setBusy(false); }
  };
  const move = async (index: number, delta: number) => {
    const ids = items.map((item) => item.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const current = ids[index]; const other = ids[target];
    if (current === undefined || other === undefined) return;
    ids[index] = other; ids[target] = current;
    await action("/reorder", "POST", { ids });
  };
  return <section className="admin-card space-y-4">
    <p className="admin-form-hint">{t("cartoonsOfficialNote")}</p>
    <form className="admin-form-grid" onSubmit={(event) => { event.preventDefault(); void action("", "POST", { url }).then((ok) => { if (ok) setUrl(""); }); }}>
      <label className="admin-field">{t("cartoonLink")}<input className="admin-input" type="text" inputMode="url" required maxLength={2048} value={url} onChange={(event) => setUrl(event.target.value)} /></label>
      <div className="admin-form-action"><button className="admin-primary" disabled={busy || limit === null || items.filter((item) => item.is_active).length >= limit}>{t("cartoonAdd")}</button></div>
    </form>
    {limit !== null && items.filter((item) => item.is_active).length >= limit && <p>{t("cartoonLimit")}</p>}
    <button className="admin-secondary" disabled={busy} onClick={() => void action("/check", "POST", undefined, true)}>{t("cartoonCheck")}</button>
    {message && <p role={failed ? "alert" : "status"}>{message}</p>}
    {items.length === 0 && limit !== null && <p>{t("cartoonEmpty")}</p>}
    <ol className="space-y-3">{items.map((item, index) => <li key={item.id} className="border border-line rounded-xl p-3 flex flex-wrap items-center gap-3">
      <img className="w-28 rounded-lg" src={`https://i.ytimg.com/vi/${item.youtube_id}/mqdefault.jpg`} alt="" loading="lazy" />
      <div className="flex-1 min-w-40">
        {editing === item.id ? <form onSubmit={(event) => { event.preventDefault(); void action(`/${item.id}`, "PATCH", { title }).then((ok) => { if (ok) setEditing(null); }); }}>
          <label className="admin-field">{t("cartoonTitle")}<input className="admin-input" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <button className="admin-primary" disabled={busy}>{t("save")}</button> <button type="button" className="admin-secondary" onClick={() => setEditing(null)}>{t("cancel")}</button>
        </form> : <button className="font-semibold text-left underline" onClick={() => { setEditing(item.id); setTitle(item.title); }}>{item.title}</button>}
        <p>{t("status")} · {t(item.status === "ok" ? "cartoonOk" : "cartoonUnavailable")}</p>
        <label className="flex items-center gap-2"><input type="checkbox" role="switch" checked={item.is_active} disabled={busy} onChange={() => void action(`/${item.id}`, "PATCH", { is_active: !item.is_active })} />{t("cartoonActive")}</label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="admin-secondary" disabled={busy || index === 0} onClick={() => void move(index, -1)}>{t("cartoonUp")}</button>
        <button className="admin-secondary" disabled={busy || index === items.length - 1} onClick={() => void move(index, 1)}>{t("cartoonDown")}</button>
        <button className="admin-danger" disabled={busy} onClick={() => setDeleting(item.id)}>{t("delete")}</button>
      </div>
      {deleting === item.id && <div className="w-full" role="alert"><p>{t("cartoonDeleteConfirm")}</p>
        <button className="admin-danger" disabled={busy} onClick={() => void action(`/${item.id}`, "DELETE").then((ok) => { if (ok) setDeleting(null); })}>{t("delete")}</button> <button className="admin-secondary" onClick={() => setDeleting(null)}>{t("cancel")}</button>
      </div>}
    </li>)}</ol>
  </section>;
}
