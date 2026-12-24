/** @jsxImportSource react */
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { prepareImage } from "../admin/prepare-image";
import { FEATURE_BLOCKS, type FeatureBlock } from "../shared/blocks";
import { ThemeInputSchema, WebsiteUpdateSchema } from "../shared/website";
import { themeContrast } from "../shared/theme";
import { RESTAURANT_RADIUS_METRES } from "../shared/constants";
import { api } from "./main";

const EditableSchema = WebsiteUpdateSchema.pick({ name: true, tagline: true, welcome_message: true, address: true, theme: true, google_map_location: true, radius_m: true, blocks: true, cover_position: true, cover_zoom: true, default_language: true, google_review_url: true, contact: true });
const PageSchema = EditableSchema.extend({ logo_key: z.string().nullable(), cover_key: z.string().nullable(), block_available: z.partialRecord(z.enum(FEATURE_BLOCKS), z.boolean()).optional() }).strip();
type Page = z.infer<typeof PageSchema>;
type Editable = z.infer<typeof EditableSchema>;
const blockLabels: Record<FeatureBlock, string> = {
  google_review: "blockGoogleReview", wifi: "blockWifi", pic_menu: "blockPicMenu", menu: "blockMenu", deals: "blockDeals", find_your_taste: "blockTaste", daily_spin: "blockSpin", daily_challenge: "blockChallenge", table_trivia: "blockTrivia", games: "blockGames", kids_corner: "blockKids", testimonials: "blockTestimonials", split_bill: "blockSplitBill", payment_details: "blockPaymentDetails", feedback: "blockFeedback",
};

export function WebsitePanel({ restaurantId, t, toast }: { restaurantId: string; t: (key: string) => string; toast: (message: string) => void }) {
  const [page, setPage] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setPage(null); setError(false);
    void api<{ data: unknown }>(`/api/panel/restaurants/${encodeURIComponent(restaurantId)}/page`)
      .then(({ data }) => { if (active) setPage(PageSchema.parse(data)); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [restaurantId]);
  if (!page) return <p role="status">{t(error ? "websiteSaveError" : "loading")}</p>;
  const patch = (value: Partial<Page>) => setPage((current) => current === null ? null : { ...current, ...value });
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = EditableSchema.safeParse(pageWithoutImages(page));
    if (!parsed.success) { toast(t("invalidRequest")); return; }
    setBusy(true);
    try {
      await api(`/api/panel/restaurants/${encodeURIComponent(restaurantId)}/page`, { method: "PATCH", body: JSON.stringify(parsed.data) });
      toast(t("websiteSaved"));
    } catch { toast(t("websiteSaveError")); }
    finally { setBusy(false); }
  };
  const upload = async (kind: "logo" | "cover", file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const images = await prepareImage(file, kind);
      const image = images[0];
      if (!image) throw new Error("image_prepare_failed");
      const body = new FormData(); body.set("restaurant_id", restaurantId); body.set("kind", kind); body.set("image", image.file);
      const result = z.object({ data: z.object({ key: z.string() }) }).parse(await api("/api/panel/uploads", { method: "POST", body }));
      patch(kind === "logo" ? { logo_key: result.data.key } : { cover_key: result.data.key });
      toast(t("websiteSaved"));
    } catch { toast(t("imageUploadFailed")); }
    finally { setBusy(false); }
  };
  const saveBlocks = async () => {
    setBusy(true);
    try {
      await api(`/api/panel/restaurants/${encodeURIComponent(restaurantId)}/page`, { method: "PATCH", body: JSON.stringify({ blocks: page.blocks }) });
      toast(t("websiteSaved"));
    } catch { toast(t("websiteSaveError")); }
    finally { setBusy(false); }
  };
  const move = (index: number, delta: -1 | 1) => {
    const blocks = [...page.blocks]; const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const current = blocks[index]; const other = blocks[target];
    if (!current || !other) return;
    blocks[index] = other; blocks[target] = current; patch({ blocks });
  };
  const contrast = themeContrast(page.theme);
  return <><h1>{t("websiteTitle")}</h1><form className="panel-form" onSubmit={(event) => void save(event)}>
    <section className="panel-card panel-form"><h2>{t("websiteTitle")}</h2>
      <label className="panel-field">{t("restaurantName")}<input required maxLength={60} value={page.name} onChange={(e) => patch({ name: e.target.value })} /></label>
      <label className="panel-field">{t("tagline")}<input maxLength={80} value={page.tagline ?? ""} onChange={(e) => patch({ tagline: e.target.value || null })} /></label>
      <label className="panel-field">{t("welcomeMessage")}<textarea maxLength={160} value={page.welcome_message ?? ""} onChange={(e) => patch({ welcome_message: e.target.value || null })} /></label>
      <label className="panel-field">{t("address")}<input maxLength={300} value={page.address ?? ""} onChange={(e) => patch({ address: e.target.value || null })} /></label>
      <label className="panel-field">{t("googleMapLocation")}<input maxLength={2048} value={page.google_map_location ?? ""} onChange={(e) => patch({ google_map_location: e.target.value || null })} /></label>
      <label className="panel-field">{t("radiusMeters")}<input type="number" min={RESTAURANT_RADIUS_METRES.min} max={RESTAURANT_RADIUS_METRES.max} value={page.radius_m} onChange={(e) => patch({ radius_m: Number(e.target.value) })} /></label>
      <label className="panel-field">{t("googleReviewUrl")}<input type="url" value={page.google_review_url ?? ""} onChange={(e) => patch({ google_review_url: e.target.value || null })} /></label>
      {(["phone", "whatsapp", "email", "map_url"] as const).map((key) => <label className="panel-field" key={key}>{t(key === "map_url" ? "mapUrl" : key)}<input type={key === "email" ? "email" : key === "map_url" ? "url" : "tel"} value={page.contact[key] ?? ""} onChange={(e) => { const contact = { ...page.contact }; if (e.target.value) contact[key] = e.target.value; else delete contact[key]; patch({ contact }); }} /></label>)}
      <label className="panel-field">{t("defaultLanguage")}<select value={page.default_language} onChange={(e) => patch({ default_language: e.target.value === "ru" ? "ru" : "en" })}><option value="en">{t("languageEnglish")}</option><option value="ru">{t("languageRomanUrdu")}</option></select></label>
      {(["logo", "cover"] as const).map((kind) => <label className="panel-field" key={kind}>{t(kind === "logo" ? "logoImage" : "coverImage")}{(kind === "logo" ? page.logo_key : page.cover_key) && <img className={`panel-brand-preview ${kind === "logo" ? "is-logo" : ""}`} src={"/img/" + (kind === "logo" ? page.logo_key : page.cover_key)!.split("/").map(encodeURIComponent).join("/")} alt="" />}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { const input = e.currentTarget; void upload(kind, input.files?.[0]).finally(() => { input.value = ""; }); }} /></label>)}
    </section>
    <section className="panel-card panel-form"><h2>{t("themeColors")}</h2>
      {(["background", "button", "accent"] as const).map((key) => <label className="panel-color-field" key={key}>{t(key === "background" ? "backgroundColor" : key === "button" ? "buttonColor" : "accentColor")}<input type="color" value={page.theme[key]} onChange={(e) => { const theme = ThemeInputSchema.parse({ ...page.theme, [key]: e.target.value }); patch({ theme }); }} /><span>{page.theme[key]}</span></label>)}
      {contrast.warning && <p role="status">{t("contrastWarning")}</p>}{!contrast.canSave && <p role="alert">{t("contrastBlocked")}</p>}
    </section>
    <section className="panel-card panel-form"><h2>{t("blocksOrder")}</h2>{page.blocks.map((block, index) => <div className="panel-block-row" key={block.key}>
      <label className="panel-check"><input type="checkbox" checked={block.enabled} disabled={page.block_available?.[block.key] === false} onChange={(e) => patch({ blocks: page.blocks.map((item) => item.key === block.key ? { ...item, enabled: e.target.checked } : item) })} />{t(blockLabels[block.key])}</label>
      <button type="button" className="panel-secondary" disabled={index === 0} onClick={() => move(index, -1)}>{t("moveUp")}</button><button type="button" className="panel-secondary" disabled={index === page.blocks.length - 1} onClick={() => move(index, 1)}>{t("moveDown")}</button>
    </div>)}<button type="button" className="panel-secondary" disabled={busy} onClick={() => void saveBlocks()}>{t("saveChanges")}</button></section>
    <button className="panel-primary" disabled={busy || !contrast.canSave}>{t("saveChanges")}</button>
  </form></>;
}

function pageWithoutImages(page: Page): Editable {
  return { name: page.name, tagline: page.tagline, welcome_message: page.welcome_message, address: page.address, theme: page.theme, google_map_location: page.google_map_location, radius_m: page.radius_m, blocks: page.blocks, cover_position: page.cover_position, cover_zoom: page.cover_zoom, default_language: page.default_language, google_review_url: page.google_review_url, contact: page.contact };
}
