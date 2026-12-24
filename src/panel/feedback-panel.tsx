/** @jsxImportSource react */
import { useEffect, useState } from "react";
import { ReactUiIcon } from "../shared/react-ui-icon";
import { z } from "zod";

const ResponseSchema = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({ id: z.string(), rating: z.number().int().min(1).max(5), message: z.string(), name: z.string().nullable(), tableNumber: z.number().int().nullable(), createdAt: z.number().int() })) }) });
type FeedbackItem = z.infer<typeof ResponseSchema>["data"]["items"][number];

export function FeedbackPanel({ restaurantId, t, api }: { restaurantId: string; t: (key: string, values?: Record<string, string>) => string; api: <T = unknown>(url: string, init?: RequestInit) => Promise<T> }) {
  const [rating, setRating] = useState("all");
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    void api<unknown>(`/api/panel/feedback?restaurant_id=${encodeURIComponent(restaurantId)}&rating=${rating}`)
      .then((value) => { const parsed = ResponseSchema.safeParse(value); if (!parsed.success) throw new Error("invalid_feedback_response"); if (current) setItems(parsed.data.data.items); })
      .catch(() => { if (current) { setItems([]); setFailed(true); } });
    return () => { current = false; };
  }, [restaurantId, rating]);
  return <section className="panel-feedback"><header className="panel-section-heading"><div><h1>{t("feedbackInbox")}</h1><p>{t("feedbackInboxHint")}</p></div><label className="panel-field">{t("feedbackFilter")}<select value={rating} onChange={(event) => setRating(event.target.value)}><option value="all">{t("feedbackAllRatings")}</option>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}</select></label></header>
    {failed ? <p role="alert">{t("feedbackLoadError")}</p> : items.length === 0 ? <p>{t("feedbackEmpty")}</p> : <div className="panel-feedback-list">{items.map((item) => <article className="panel-card panel-feedback-item" key={item.id}><header><strong><span className="panel-rating" aria-label={String(item.rating) + " / 5"}>{Array.from({ length: 5 }, (_, index) => <ReactUiIcon key={index} name="star" size={18} className={index < item.rating ? "is-filled" : undefined} />)}</span></strong><time dateTime={new Date(item.createdAt).toISOString()}>{new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(item.createdAt)}</time></header><p>{item.message}</p><footer><span>{item.name?.trim() || t("feedbackAnonymous")}</span>{item.tableNumber === null ? null : <span>{t("feedbackTable", { number: String(item.tableNumber) })}</span>}</footer></article>)}</div>}
  </section>;
}
