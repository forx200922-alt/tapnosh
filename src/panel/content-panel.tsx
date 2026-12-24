/** @jsxImportSource react */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "./main";
import { prepareImage } from "../admin/prepare-image";

type Deal = { id: string; title: string; text: string; photoKey: string | null; startsOn: string; endsOn: string; active: boolean };
type Testimonial = { id: string; authorName: string; text: string; rating: number | null; visible: boolean };

export function ContentPanel({ restaurantId, t, toast }: { restaurantId: string; t: (key: string) => string; toast: (message: string) => void }) {
  const [tab, setTab] = useState<"deals" | "testimonials">("deals");
  const [deals, setDeals] = useState<Deal[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [dealId, setDealId] = useState("");
  const [testimonialId, setTestimonialId] = useState("");
  const [serverToday, setServerToday] = useState("");
  const [title, setTitle] = useState(""); const [detail, setDetail] = useState(""); const [photo, setPhoto] = useState<File | null>(null);
  const [startsOn, setStartsOn] = useState(""); const [endsOn, setEndsOn] = useState("");
  const [author, setAuthor] = useState(""); const [rating, setRating] = useState("");
  const reload = async () => {
    const results = await Promise.all([
      api<{ data: { today: string; items: Deal[] } }>("/api/panel/restaurants/" + restaurantId + "/deals"),
      api<{ data: { items: Testimonial[] } }>("/api/panel/restaurants/" + restaurantId + "/testimonials"),
    ]);
    setDeals(results[0].data.items); setTestimonials(results[1].data.items); setServerToday(results[0].data.today);
    setStartsOn((current) => current || results[0].data.today); setEndsOn((current) => current || results[0].data.today);
  };
  useEffect(() => { void reload().catch(() => undefined); }, [restaurantId]);
  const clearDeal = () => { setDealId(""); setTitle(""); setDetail(""); setPhoto(null); setStartsOn(serverToday); setEndsOn(serverToday); };
  const editDeal = (item: Deal) => { setDealId(item.id); setTitle(item.title); setDetail(item.text); setStartsOn(item.startsOn); setEndsOn(item.endsOn); };
  const submitDeal = async (event: FormEvent) => {
    event.preventDefault();
    try {
      let photoKey: string | null = dealId ? deals.find((item) => item.id === dealId)?.photoKey ?? null : null;
      if (photo) {
        const variants = await prepareImage(photo, "deal");
        const form = new FormData(); form.set("restaurant_id", restaurantId); form.set("kind", "deal");
        for (const image of variants) form.set(image.width === 480 ? "w480" : "w960", image.file);
        const uploaded = await api<{ data: { baseKey: string } }>("/api/panel/uploads", { method: "POST", body: form });
        photoKey = uploaded.data.baseKey;
      }
      const payload = { title, text: detail, photoKey, startsOn, endsOn, active: dealId ? deals.find((item) => item.id === dealId)?.active ?? true : true };
      await api(dealId ? "/api/panel/restaurants/" + restaurantId + "/deals/" + dealId : "/api/panel/restaurants/" + restaurantId + "/deals", { method: dealId ? "PUT" : "POST", body: JSON.stringify(payload) });
      clearDeal(); await reload(); toast(t("saved"));
    } catch { toast(t("invalidRequest")); }
  };
  const submitTestimonial = async (event: FormEvent) => {
    event.preventDefault();
    const existing = testimonials.find((item) => item.id === testimonialId);
    const payload = { authorName: author, text: detail, rating: rating ? Number(rating) : null, visible: existing?.visible ?? true };
    try {
      await api(testimonialId ? "/api/panel/restaurants/" + restaurantId + "/testimonials/" + testimonialId : "/api/panel/restaurants/" + restaurantId + "/testimonials", { method: testimonialId ? "PUT" : "POST", body: JSON.stringify(payload) });
      setTestimonialId(""); setAuthor(""); setDetail(""); setRating(""); await reload(); toast(t("saved"));
    } catch { toast(t("invalidRequest")); }
  };
  const editTestimonial = (item: Testimonial) => { setTestimonialId(item.id); setAuthor(item.authorName); setDetail(item.text); setRating(item.rating ? String(item.rating) : ""); };
  const toggleTestimonial = async (item: Testimonial, visible: boolean) => {
    try { await api("/api/panel/restaurants/" + restaurantId + "/testimonials/" + item.id, { method: "PUT", body: JSON.stringify({ authorName: item.authorName, text: item.text, rating: item.rating, visible }) }); await reload(); }
    catch { toast(t("invalidRequest")); }
  };
  return <>
    <h1>{t("deals")}</h1>
    <div className="panel-subtabs"><button aria-pressed={tab === "deals"} onClick={() => setTab("deals")}>{t("deals")}</button><button aria-pressed={tab === "testimonials"} onClick={() => setTab("testimonials")}>{t("testimonials")}</button></div>
    {tab === "deals" && <>
      <form className="panel-card panel-form" onSubmit={(event) => void submitDeal(event)}><div className="panel-heading-row"><h2>{t(dealId ? "editDeal" : "addDeal")}</h2>{dealId && <button type="button" className="panel-secondary" onClick={clearDeal}>{t("cancel")}</button>}</div>
        <label className="panel-field">{t("dealTitle")}<input value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} required /></label>
        <label className="panel-field">{t("dealText")}<textarea value={detail} maxLength={280} onChange={(event) => setDetail(event.target.value)} required /></label>
        <label className="panel-field">{t("uploadDealPhoto")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.currentTarget.files?.[0] ?? null)} /></label><p>{t("dealPhotoUploadHelp")}</p>
        <div className="panel-form-grid"><label className="panel-field">{t("startsOn")}<input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label><label className="panel-field">{t("endsOn")}<input type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required /></label></div>
        <button className="panel-primary">{t(dealId ? "saveChanges" : "addDeal")}</button>
      </form>
      {deals.map((item) => <article className="panel-card panel-list-row" key={item.id}><button className="panel-list-main" onClick={() => editDeal(item)}><strong>{item.title}</strong><small>{item.startsOn} – {item.endsOn}</small></button><label className="panel-switch"><input type="checkbox" checked={item.active} onChange={(event) => void api("/api/panel/restaurants/" + restaurantId + "/deals/" + item.id + "/active", { method: "PATCH", body: JSON.stringify({ active: event.target.checked }) }).then(reload).catch(() => toast(t("dealLimitReached")))} /><span /></label><button className="panel-danger" onClick={() => window.confirm(t("confirmDelete")) && void api("/api/panel/restaurants/" + restaurantId + "/deals/" + item.id, { method: "DELETE" }).then(reload)}>{t("delete")}</button></article>)}
    </>}
    {tab === "testimonials" && <>
      <form className="panel-card panel-form" onSubmit={(event) => void submitTestimonial(event)}><div className="panel-heading-row"><h2>{t(testimonialId ? "editTestimonial" : "addTestimonial")}</h2>{testimonialId && <button type="button" className="panel-secondary" onClick={() => { setTestimonialId(""); setAuthor(""); setDetail(""); setRating(""); }}>{t("cancel")}</button>}</div>
        <label className="panel-field">{t("authorName")}<input value={author} maxLength={80} onChange={(event) => setAuthor(event.target.value)} required /></label><label className="panel-field">{t("testimonialText")}<textarea value={detail} maxLength={280} onChange={(event) => setDetail(event.target.value)} required /></label>
        <label className="panel-field">{t("rating")}<select value={rating} onChange={(event) => setRating(event.target.value)}><option value="">—</option>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label><button className="panel-primary">{t(testimonialId ? "saveChanges" : "addTestimonial")}</button>
      </form>
      {testimonials.map((item) => <article className="panel-card panel-list-row" key={item.id}><button className="panel-list-main" onClick={() => editTestimonial(item)}><strong>{item.authorName}</strong><small>{item.text}</small></button><label className="panel-switch"><input type="checkbox" checked={item.visible} onChange={(event) => void toggleTestimonial(item, event.target.checked)} /><span /></label><button className="panel-danger" onClick={() => window.confirm(t("confirmDelete")) && void api("/api/panel/restaurants/" + restaurantId + "/testimonials/" + item.id, { method: "DELETE" }).then(reload)}>{t("delete")}</button></article>)}
    </>}
  </>;
}
