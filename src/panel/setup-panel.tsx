/** @jsxImportSource react */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "./main";
import { prepareImage } from "../admin/prepare-image";
import { SpinPrizesPanel } from "./spin-prizes-panel";

type DayHours = { closed: boolean; open: string; close: string };
type PicImage = { id: string; key480: string; key960: string; sort: number };
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const DEFAULT_HOURS = Object.fromEntries(WEEKDAYS.map((day) => [day, { closed: false, open: "09:00", close: "17:00" }])) as Record<(typeof WEEKDAYS)[number], DayHours>;
const PAYMENT_FIELDS = ["bankName", "accountTitle", "accountNumber", "iban", "easypaisaNumber", "jazzcashNumber"] as const;

export function SetupPanel({ restaurantId, t, toast, advanced = false }: { restaurantId: string; t: (key: string) => string; toast: (message: string) => void; advanced?: boolean }) {
  const [section, setSection] = useState<"hours" | "pic" | "payment" | "spin">("hours");
  const [hours, setHours] = useState<Record<string, DayHours>>(DEFAULT_HOURS);
  const [wifiName, setWifiName] = useState(""); const [wifiPassword, setWifiPassword] = useState(""); const [wifiLocked, setWifiLocked] = useState(false);
  const [pictures, setPictures] = useState<PicImage[]>([]);
  const [payment, setPayment] = useState<Record<string, string>>({});
  const [qrKey, setQrKey] = useState("");
  const [lastChangedAt, setLastChangedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loadPictures = async () => {
    const result = await api<{ data: { items: PicImage[] } }>("/api/panel/restaurants/" + restaurantId + "/pic-menu");
    setPictures(result.data.items);
  };
  useEffect(() => {
    void Promise.all([
      api<{ data: { hours: Record<string, DayHours> | null; wifiName: string | null; wifiPassword: string | null; wifiLocked: boolean } }>("/api/panel/restaurants/" + restaurantId + "/essentials")
        .then(({ data }) => { setHours(data.hours ?? DEFAULT_HOURS); setWifiName(data.wifiName ?? ""); setWifiPassword(data.wifiPassword ?? ""); setWifiLocked(data.wifiLocked); }).catch(() => undefined),
      loadPictures().catch(() => setPictures([])),
      api<{ data: Record<string, unknown> }>("/api/panel/restaurants/" + restaurantId + "/payment-details")
        .then(({ data }) => { setPayment(Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value ?? "")]))); setQrKey(typeof data.qrKey === "string" ? data.qrKey : ""); setLastChangedAt(typeof data.lastChangedAt === "string" ? data.lastChangedAt : null); }).catch(() => undefined),
    ]);
  }, [restaurantId]);
  const saveEssentials = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      await api("/api/panel/restaurants/" + restaurantId + "/essentials", { method: "PUT", body: JSON.stringify({ hours, ...(wifiLocked ? {} : { wifiName, wifiPassword }) }) });
      toast(t("saved"));
    } catch { toast(wifiLocked ? t("wifiBasicRequired") : t("invalidRequest")); }
    finally { setBusy(false); }
  };
  const uploadPic = async (file: File | undefined) => {
    if (!file) return; setBusy(true);
    try {
      const variants = await prepareImage(file, "pic_menu");
      const form = new FormData(); form.set("restaurant_id", restaurantId); form.set("kind", "pic_menu");
      for (const variant of variants) form.set(variant.width === 480 ? "w480" : "w960", variant.file);
      const uploaded = await api<{ data: { keys: { w480: string; w960: string } } }>("/api/panel/uploads", { method: "POST", body: form });
      await api("/api/panel/restaurants/" + restaurantId + "/pic-menu", { method: "POST", body: JSON.stringify({ key480: uploaded.data.keys.w480, key960: uploaded.data.keys.w960 }) });
      await loadPictures(); toast(t("saved"));
    } catch { toast(t("invalidImage")); }
    finally { setBusy(false); }
  };
  const movePicture = async (index: number, direction: -1 | 1) => {
    const ids = pictures.map(({ id }) => id); const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    ids.splice(target, 0, ids.splice(index, 1)[0]!);
    try { await api("/api/panel/restaurants/" + restaurantId + "/pic-menu/reorder", { method: "POST", body: JSON.stringify({ ids }) }); await loadPictures(); }
    catch { toast(t("invalidRequest")); }
  };
  const savePayment = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await api<{ data: { lastChangedAt: string } }>("/api/panel/restaurants/" + restaurantId + "/payment-details", { method: "PUT", body: JSON.stringify({
        bankName: payment.bankName || null, accountTitle: payment.accountTitle || null, accountNumber: payment.accountNumber || null,
        iban: payment.iban || null, easypaisaNumber: payment.easypaisaNumber || null, jazzcashNumber: payment.jazzcashNumber || null, qrKey: qrKey || null,
      }) });
      setLastChangedAt(result.data.lastChangedAt);
      toast(t("saved"));
    } catch { toast(t("invalidRequest")); }
    finally { setBusy(false); }
  };
  const uploadQr = async (file: File | undefined) => {
    if (!file) return;
    try {
      const variants = await prepareImage(file, "payment_qr");
      const form = new FormData(); form.set("restaurant_id", restaurantId); form.set("kind", "payment_qr");
      for (const variant of variants) form.set(variant.width === 480 ? "w480" : "w960", variant.file);
      const uploaded = await api<{ data: { keys: { w480: string } } }>("/api/panel/uploads", { method: "POST", body: form });
      setQrKey(uploaded.data.keys.w480);
    } catch { toast(t("invalidImage")); }
  };
  return <>
    <h1>{t("setup")}</h1>
    <div className="panel-subtabs">{(["hours", "pic", "payment", ...(advanced ? ["spin" as const] : [])] as const).map((key) => <button key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{t(key === "hours" ? "hoursAndWifi" : key === "pic" ? "picMenu" : key === "payment" ? "paymentDetails" : "spinPrizes")}</button>)}</div>
    {section === "hours" && <form className="panel-card panel-form" onSubmit={(event) => void saveEssentials(event)}><h2>{t("hoursAndWifi")}</h2>
      {WEEKDAYS.map((day) => <div className="panel-hours-row" key={day}><strong>{t(day)}</strong><label><input type="checkbox" checked={hours[day]?.closed ?? false} onChange={(event) => setHours((current) => ({ ...current, [day]: { ...(current[day] ?? DEFAULT_HOURS[day]), closed: event.target.checked } }))} />{t("closed")}</label><input type="time" aria-label={t("openTime")} value={hours[day]?.open ?? "09:00"} onChange={(event) => setHours((current) => ({ ...current, [day]: { ...(current[day] ?? DEFAULT_HOURS[day]), open: event.target.value } }))} /><input type="time" aria-label={t("closeTime")} value={hours[day]?.close ?? "17:00"} onChange={(event) => setHours((current) => ({ ...current, [day]: { ...(current[day] ?? DEFAULT_HOURS[day]), close: event.target.value } }))} /></div>)}
      <h3>{t("wifiName")}</h3>{wifiLocked && <p>{t("wifiBasicRequired")}</p>}<label className="panel-field">{t("wifiName")}<input value={wifiName} disabled={wifiLocked} maxLength={32} onChange={(event) => setWifiName(event.target.value)} /></label><label className="panel-field">{t("wifiPassword")}<input value={wifiPassword} disabled={wifiLocked} maxLength={63} onChange={(event) => setWifiPassword(event.target.value)} /></label><button className="panel-primary" disabled={busy}>{t("saveChanges")}</button>
    </form>}
    {section === "pic" && <section className="panel-card"><h2>{t("picMenu")}</h2><label className="panel-primary panel-upload">{t("addPicMenu")}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || pictures.length >= 12} onChange={(event) => void uploadPic(event.currentTarget.files?.[0])} /></label><div className="panel-pic-list">{pictures.map((item, index) => <article key={item.id}><img src={imageUrl(item.key480, 480)} alt="" /><div className="panel-form-actions"><button className="panel-secondary" disabled={index === 0} onClick={() => void movePicture(index, -1)}>{t("moveUp")}</button><button className="panel-secondary" disabled={index === pictures.length - 1} onClick={() => void movePicture(index, 1)}>{t("moveDown")}</button><button className="panel-danger" onClick={() => void api("/api/panel/restaurants/" + restaurantId + "/pic-menu/" + item.id, { method: "DELETE" }).then(loadPictures)}>{t("removePicMenu")}</button></div></article>)}</div></section>}
    {section === "payment" && <form className="panel-card panel-form" onSubmit={(event) => void savePayment(event)}><h2>{t("paymentDetails")}</h2>{PAYMENT_FIELDS.map((key) => <label className="panel-field" key={key}>{t(key)}<input value={payment[key] ?? ""} onChange={(event) => setPayment((current) => ({ ...current, [key]: event.target.value }))} /></label>)}<label className="panel-field">{t("paymentQr")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadQr(event.currentTarget.files?.[0])} /></label>{lastChangedAt && <p>{t("lastChanged")}: {new Date(lastChangedAt).toLocaleString()}</p>}<button className="panel-primary" disabled={busy}>{t("saveChanges")}</button></form>}
    {section === "spin" && advanced && <SpinPrizesPanel restaurantId={restaurantId} t={t} toast={toast} api={api} />}
  </>;
}

function imageUrl(key: string, width: 480 | 960): string {
  const base = key.replace(/-\d+\.webp$/u, "");
  return "/img/" + base.split("/").map(encodeURIComponent).join("/") + "-" + width + ".webp";
}
