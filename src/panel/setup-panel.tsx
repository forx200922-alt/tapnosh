/** @jsxImportSource react */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "./main";
import { prepareImage } from "../admin/prepare-image";
import { SpinPrizesPanel } from "./spin-prizes-panel";
import { MenuPanel } from "./menu-panel";
import { PIC_MENU_IMAGE_LIMIT } from "../shared/constants";
import { ReactUiIcon } from "../shared/react-ui-icon";

type DayHours = { closed: boolean; open: string; close: string };
type PicImage = { id: string; key480: string; key960: string; sort: number };
type MenuMode = "picture" | "digital";
type MenuModeSettings = { menuMode: MenuMode; canPictureMenu: boolean; canDigitalMenu: boolean };
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const DEFAULT_HOURS = Object.fromEntries(WEEKDAYS.map((day) => [day, { closed: false, open: "09:00", close: "17:00" }])) as Record<(typeof WEEKDAYS)[number], DayHours>;
const PAYMENT_FIELDS = ["bankName", "accountTitle", "accountNumber", "iban", "easypaisaNumber", "jazzcashNumber"] as const;

export function SetupPanel({ restaurantId, t, toast, advanced = false, menuOnly = false, menuEditingLocked = false }: { restaurantId: string; t: (key: string, values?: Record<string, string>) => string; toast: (message: string) => void; advanced?: boolean; openMenu: () => void; menuOnly?: boolean; menuEditingLocked?: boolean }) {
  const [section, setSection] = useState<"hours" | "pic" | "payment" | "spin">(menuOnly ? "pic" : "hours");
  const [hours, setHours] = useState<Record<string, DayHours>>(DEFAULT_HOURS);
  const [wifiName, setWifiName] = useState(""); const [wifiPassword, setWifiPassword] = useState(""); const [wifiLocked, setWifiLocked] = useState(false);
  const [pictures, setPictures] = useState<PicImage[]>([]);
  const [picturesLoading, setPicturesLoading] = useState(true);
  const [picturesLoadFailed, setPicturesLoadFailed] = useState(false);
  const [picturesBusy, setPicturesBusy] = useState(false);
  const [picturesError, setPicturesError] = useState("");
  const pictureRequestId = useRef(0);
  const [menuMode, setMenuMode] = useState<MenuModeSettings | null>(null);
  const [displayMode, setDisplayMode] = useState<MenuMode>("picture");
  const [menuModeFailed, setMenuModeFailed] = useState(false);
  const menuRequestId = useRef(0);
  const [editorMode, setEditorMode] = useState<MenuMode>("picture");
  const [payment, setPayment] = useState<Record<string, string>>({});
  const [qrKey, setQrKey] = useState("");
  const [lastChangedAt, setLastChangedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loadPictures = async (id = restaurantId) => {
    const requestId = ++pictureRequestId.current;
    setPicturesLoading(true);
    try {
      const result = await api<{ data: { items: PicImage[] } }>("/api/panel/restaurants/" + id + "/pic-menu");
      if (requestId === pictureRequestId.current) { setPictures(result.data.items); setPicturesError(""); setPicturesLoadFailed(false); }
    } catch (error) {
      if (requestId === pictureRequestId.current) { setPicturesError(t("picMenuLoadError")); setPicturesLoadFailed(true); }
      throw error;
    } finally {
      if (requestId === pictureRequestId.current) setPicturesLoading(false);
    }
  };
  const loadMenuMode = async () => {
    if (menuEditingLocked) return;
    const requestId = ++menuRequestId.current;
    setMenuModeFailed(false);
    try {
      const { data } = await api<{ data: MenuModeSettings }>("/api/panel/restaurants/" + restaurantId + "/menu-mode");
      if (requestId === menuRequestId.current) {
        setMenuMode(data); setDisplayMode(data.menuMode);
        setEditorMode(data.menuMode === "picture" && data.canPictureMenu ? "picture" : data.canDigitalMenu ? "digital" : "picture");
      }
    } catch { if (requestId === menuRequestId.current) { setMenuMode(null); setMenuModeFailed(true); } }
  };
  useEffect(() => {
    if (menuOnly) {
      if (!menuEditingLocked) { void loadPictures(restaurantId).catch(() => undefined); void loadMenuMode(); }
      return () => { ++pictureRequestId.current; ++menuRequestId.current; };
    }
    void Promise.all([
      api<{ data: { hours: Record<string, DayHours> | null; wifiName: string | null; wifiPassword: string | null; wifiLocked: boolean } }>("/api/panel/restaurants/" + restaurantId + "/essentials")
        .then(({ data }) => { setHours(data.hours ?? DEFAULT_HOURS); setWifiName(data.wifiName ?? ""); setWifiPassword(data.wifiPassword ?? ""); setWifiLocked(data.wifiLocked); }).catch(() => undefined),
      api<{ data: Record<string, unknown> }>("/api/panel/restaurants/" + restaurantId + "/payment-details")
        .then(({ data }) => { setPayment(Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value ?? "")]))); setQrKey(typeof data.qrKey === "string" ? data.qrKey : ""); setLastChangedAt(typeof data.lastChangedAt === "string" ? data.lastChangedAt : null); }).catch(() => undefined),
    ]);
    return undefined;
  }, [restaurantId, menuEditingLocked, menuOnly]);
  const saveEssentials = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      await api("/api/panel/restaurants/" + restaurantId + "/essentials", { method: "PUT", body: JSON.stringify({ hours, ...(wifiLocked ? {} : { wifiName, wifiPassword }) }) });
      toast(t("saved"));
    } catch { toast(wifiLocked ? t("wifiBasicRequired") : t("invalidRequest")); }
    finally { setBusy(false); }
  };
  const uploadPic = async (file: File | undefined) => {
    if (!file) return; setBusy(true); setPicturesBusy(true); setPicturesError("");
    try {
      const variants = await prepareImage(file, "pic_menu");
      const form = new FormData(); form.set("restaurant_id", restaurantId); form.set("kind", "pic_menu");
      for (const variant of variants) form.set(variant.width === 480 ? "w480" : "w960", variant.file);
      const uploaded = await api<{ data: { keys: { w480: string; w960: string } } }>("/api/panel/uploads", { method: "POST", body: form });
      await api("/api/panel/restaurants/" + restaurantId + "/pic-menu", { method: "POST", body: JSON.stringify({ key480: uploaded.data.keys.w480, key960: uploaded.data.keys.w960 }) });
      await loadPictures(); toast(t("saved"));
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setPicturesError(t(code === "image_original_too_large" ? "imageOriginalTooLarge"
        : code === "image_type_invalid" ? "imageTypeInvalid"
        : code === "image_prepare_failed" ? "imagePrepareFailed"
        : code === "image_compressed_too_large" ? "imageCompressedTooLarge" : "picMenuUploadError"));
    }
    finally { setBusy(false); setPicturesBusy(false); }
  };
  const saveMenuMode = async () => {
    if (menuMode === null) return;
    setBusy(true);
    try {
      const result = await api<{ data: { menuMode: MenuMode } }>("/api/panel/restaurants/" + restaurantId + "/menu-mode", { method: "PUT", body: JSON.stringify({ menuMode: displayMode }) });
      setMenuMode({ ...menuMode, menuMode: result.data.menuMode }); setDisplayMode(result.data.menuMode); toast(t("menuModeSaved"));
    } catch { toast(t("menuModeSaveError")); }
    finally { setBusy(false); }
  };
  const movePicture = async (index: number, direction: -1 | 1) => {
    const ids = pictures.map(({ id }) => id); const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    ids.splice(target, 0, ids.splice(index, 1)[0]!);
    setPicturesBusy(true); setPicturesError("");
    try { await api("/api/panel/restaurants/" + restaurantId + "/pic-menu/reorder", { method: "POST", body: JSON.stringify({ ids }) }); await loadPictures(); }
    catch { setPicturesError(t("picMenuActionError")); }
    finally { setPicturesBusy(false); }
  };
  const removePicture = async (item: PicImage) => {
    setPicturesBusy(true); setPicturesError("");
    try { await api("/api/panel/restaurants/" + restaurantId + "/pic-menu/" + item.id, { method: "DELETE" }); await loadPictures(); toast(t("saved")); }
    catch { setPicturesError(t("picMenuActionError")); }
    finally { setPicturesBusy(false); }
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
    } catch (error) { toast(error instanceof Error && error.message === "image_dimensions_too_small" ? t("imageDimensionsTooSmall") : t("invalidImage")); }
  };
  return <>
    <h1>{t(menuOnly ? "menu" : "setup")}</h1>
    {!menuOnly && <div className="panel-subtabs">{(["hours", "payment", ...(advanced ? ["spin" as const] : [])] as const).map((key) => <button key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{t(key === "hours" ? "hoursAndWifi" : key === "payment" ? "paymentDetails" : "spinPrizes")}</button>)}</div>}
    {section === "hours" && <form className="panel-card panel-form" onSubmit={(event) => void saveEssentials(event)}><h2>{t("hoursAndWifi")}</h2>
      {WEEKDAYS.map((day) => <div className="panel-hours-row" key={day}><strong>{t(day)}</strong><label><input type="checkbox" checked={hours[day]?.closed ?? false} onChange={(event) => setHours((current) => ({ ...current, [day]: { ...(current[day] ?? DEFAULT_HOURS[day]), closed: event.target.checked } }))} />{t("closed")}</label><input type="time" aria-label={t("openTime")} value={hours[day]?.open ?? "09:00"} onChange={(event) => setHours((current) => ({ ...current, [day]: { ...(current[day] ?? DEFAULT_HOURS[day]), open: event.target.value } }))} /><input type="time" aria-label={t("closeTime")} value={hours[day]?.close ?? "17:00"} onChange={(event) => setHours((current) => ({ ...current, [day]: { ...(current[day] ?? DEFAULT_HOURS[day]), close: event.target.value } }))} /></div>)}
      <h3>{t("wifiName")}</h3>{wifiLocked && <p>{t("wifiBasicRequired")}</p>}<label className="panel-field">{t("wifiName")}<input value={wifiName} disabled={wifiLocked} maxLength={32} onChange={(event) => setWifiName(event.target.value)} /></label><label className="panel-field">{t("wifiPassword")}<input value={wifiPassword} disabled={wifiLocked} maxLength={63} onChange={(event) => setWifiPassword(event.target.value)} /></label><button className="panel-primary" disabled={busy}>{t("saveChanges")}</button>
    </form>}
    {section === "pic" && <>
      {menuOnly && <section className="panel-card panel-form"><h2>{t("menuEditorTitle")}</h2>
        <p>{t("menuEditorHelp")}</p>
        <div className="panel-menu-choices" role="group" aria-label={t("menuEditorTitle")}>
          {(["picture", "digital"] as const).map((mode) => <button type="button" key={mode} className="panel-secondary" aria-pressed={!menuEditingLocked && menuMode !== null && editorMode === mode} disabled={menuEditingLocked || menuMode === null || !(mode === "picture" ? menuMode.canPictureMenu : menuMode.canDigitalMenu)} onClick={() => { setEditorMode(mode); setDisplayMode(mode); }}><span className="panel-choice-icon"><ReactUiIcon name={mode === "picture" ? "image" : "book-open"} size={26} /></span><span>{t(mode === "picture" ? "pictureMenuMode" : "digitalMenuMode")}</span></button>)}
        </div>
        {menuEditingLocked && <p>{t("menuOneTimeLocked")}</p>}
        {menuMode && !menuMode.canPictureMenu && !menuMode.canDigitalMenu && <p>{t("menuModeUpgradeNote")}</p>}
        {(menuEditingLocked || (menuMode !== null && !menuMode.canPictureMenu && !menuMode.canDigitalMenu)) && <>
          <div className="panel-field"><strong>{t("pictureMenuMode")}</strong><span>{t("pictureMenuHelp")}</span></div>
          <div className="panel-field"><strong>{t("digitalMenuMode")}</strong><span>{t("digitalMenuHelp")}</span></div>
          <a className="panel-secondary" href={`/help?restaurant_id=${encodeURIComponent(restaurantId)}`}>{t("helpTitle")}</a>
        </>}
      </section>}
      {menuMode && (menuMode.canPictureMenu || menuMode.canDigitalMenu) && <section className="panel-card panel-form"><h2>{t("menuMode")}</h2><p>{t("menuModeHelp")}</p>
        <p role="status">{t("menuPublishedMode", { mode: t(menuMode.menuMode === "picture" ? "pictureMenuMode" : "digitalMenuMode") })}</p>
        <div className="panel-menu-choices" role="group" aria-label={t("menuMode")}>
          {(["picture", "digital"] as const).map((mode) => <button type="button" key={mode} className="panel-secondary" aria-pressed={displayMode === mode} disabled={busy || !(mode === "picture" ? menuMode.canPictureMenu : menuMode.canDigitalMenu)} onClick={() => setDisplayMode(mode)}><span className="panel-choice-icon"><ReactUiIcon name={mode === "picture" ? "image" : "book-open"} size={26} /></span><span>{t(mode === "picture" ? "pictureMenuMode" : "digitalMenuMode")}</span></button>)}
        </div>
        {menuMode && (!menuMode.canDigitalMenu || !menuMode.canPictureMenu) && <p>{t("menuModeUpgradeNote")}</p>}
        {(menuMode.canPictureMenu || menuMode.canDigitalMenu) && <button className="panel-primary" disabled={busy || displayMode === menuMode.menuMode || (displayMode === "picture" && !menuMode.canPictureMenu) || (displayMode === "digital" && !menuMode.canDigitalMenu)} onClick={() => void saveMenuMode()}>{t("saveChanges")}</button>}
      </section>}
      {!menuEditingLocked && !menuMode && <div role={menuModeFailed ? "alert" : "status"}><p>{t(menuModeFailed ? "serverError" : "loading")}</p>{menuModeFailed && <button type="button" className="panel-secondary" onClick={() => void loadMenuMode()}>{t("retry")}</button>}</div>}
      {menuOnly && editorMode === "digital" && menuMode?.canDigitalMenu && <MenuPanel restaurantId={restaurantId} t={t} toast={toast} />}
      {(!menuOnly ? menuMode?.menuMode === "picture" : editorMode === "picture") && menuMode?.canPictureMenu && <section className="panel-card panel-pic-menu">
        <header className="panel-pic-heading">
          <div><h2>{t("picMenu")}</h2><p>{t("picMenuOrderHint")}</p></div>
          <div className="panel-pic-count" aria-label={`${pictures.length} ${t("picMenuPageCount")}`}><strong>{pictures.length}</strong><span>/ {PIC_MENU_IMAGE_LIMIT}</span></div>
        </header>
        <div className="panel-pic-upload-row">
          <label className={`panel-primary panel-upload${pictures.length >= PIC_MENU_IMAGE_LIMIT ? " is-disabled" : ""}`}>
            <ReactUiIcon name="upload" size={18} />
            <span>{picturesBusy ? t("loading") : t("addPicMenu")}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || picturesBusy || pictures.length >= PIC_MENU_IMAGE_LIMIT} onChange={(event) => { const input = event.currentTarget; void uploadPic(input.files?.[0]).finally(() => { input.value = ""; }); }} />
          </label>
          <p>{t("pictureMenuUploadHelp")}</p>
        </div>
        {pictures.length >= PIC_MENU_IMAGE_LIMIT && <p className="panel-pic-limit" role="status">{t("imageLimitReached", { count: String(PIC_MENU_IMAGE_LIMIT) })}</p>}
        {picturesError && <div className="panel-pic-error" role="alert"><span>{picturesError}</span>{picturesLoadFailed && <button className="panel-secondary" type="button" onClick={() => void loadPictures()}>{t("retry")}</button>}</div>}
        {picturesLoading
          ? <div className="panel-pic-skeletons" aria-label={t("picMenuLoading")}><span/><span/><span/></div>
          : picturesLoadFailed
            ? null
            : pictures.length === 0
              ? <div className="panel-pic-empty"><span className="panel-pic-empty-icon" aria-hidden="true"><ReactUiIcon name="image" size={24} /></span><strong>{t("picMenuEmptyTitle")}</strong><p>{t("picMenuEmptyDescription")}</p></div>
              : <div className="panel-pic-list">{pictures.map((item, index) => <article className="panel-pic-item" key={item.id}>
                <header><span>{t("picMenuPage")} {index + 1}</span><span>{index + 1} / {pictures.length}</span></header>
                <img src={imageUrl(item.key480, 480)} alt={`${t("picMenuImageAlt")} ${index + 1}`} loading="lazy" />
                <div className="panel-form-actions">
                  <button className="panel-secondary" type="button" disabled={picturesBusy || index === 0} onClick={() => void movePicture(index, -1)}>{t("moveUp")}</button>
                  <button className="panel-secondary" type="button" disabled={picturesBusy || index === pictures.length - 1} onClick={() => void movePicture(index, 1)}>{t("moveDown")}</button>
                  <button className="panel-danger" type="button" disabled={picturesBusy} onClick={() => void removePicture(item)}>{t("removePicMenu")}</button>
                </div>
              </article>)}</div>}
      </section>}
    </>}
    {section === "payment" && <form className="panel-card panel-form" onSubmit={(event) => void savePayment(event)}><h2>{t("paymentDetails")}</h2>{PAYMENT_FIELDS.map((key) => <label className="panel-field" key={key}>{t(key)}<input value={payment[key] ?? ""} onChange={(event) => setPayment((current) => ({ ...current, [key]: event.target.value }))} /></label>)}<label className="panel-field">{t("paymentQr")}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadQr(event.currentTarget.files?.[0])} /></label><p>{t("paymentQrUploadHelp")}</p>{lastChangedAt && <p>{t("lastChanged")}: {new Date(lastChangedAt).toLocaleString()}</p>}<button className="panel-primary" disabled={busy}>{t("saveChanges")}</button></form>}
    {section === "spin" && advanced && <SpinPrizesPanel restaurantId={restaurantId} t={t} toast={toast} api={api} />}
  </>;
}

function imageUrl(key: string, width: 480 | 960): string {
  const base = key.replace(/-\d+\.webp$/u, "");
  return "/img/" + base.split("/").map(encodeURIComponent).join("/") + "-" + width + ".webp";
}
