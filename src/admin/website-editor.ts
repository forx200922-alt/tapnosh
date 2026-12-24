import { createElement as h, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { IMAGE_LIMITS } from "../shared/constants";
import { WebsiteUpdateSchema, changedWebsiteFields } from "../shared/website";
import type { FeatureBlock } from "../shared/blocks";
import { WEEKDAY_KEYS, type ParsedOpeningHours } from "../shared/opening-hours-schema";
import { deriveTheme, themeContrast, type RestaurantTheme } from "../shared/theme";
import { prepareImage, type ImageKind } from "./prepare-image";
import type { TranslationKey } from "../shared/i18n";
import { ADULT_GAME_LABELS, type AdultGameKey } from "../shared/constants";
import { ReactUiIcon } from "../shared/react-ui-icon";

type WebsiteBlock = { key: FeatureBlock; enabled: boolean };
type SocialPlatform = "instagram" | "facebook" | "tiktok" | "whatsapp" | "youtube" | "website";
type WebsiteData = {
  id: string; name: string; tagline: string | null; welcome_message: string | null; address: string | null;
  lat: number | null; lng: number | null; google_map_location: string | null; radius_m: number;
  logo_key: string | null; cover_key: string | null; cover_position: { x: number; y: number }; cover_zoom: number;
  theme: RestaurantTheme; default_language: "en" | "ru"; google_review_url: string | null;
  social: Array<{ platform: SocialPlatform; url: string }>;
  contact: { phone?: string; whatsapp?: string; email?: string; map_url?: string };
  wifi_name: string | null; wifi_password: string | null; hours: ParsedOpeningHours | null;
  feedback_channel: "whatsapp" | "instagram" | null; feedback_target: string | null;
  blocks: WebsiteBlock[]; block_available: Partial<Record<FeatureBlock, boolean>>; games_enabled: AdultGameKey[];
};

const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp", youtube: "YouTube", website: "Website",
};
const BLOCK_KEYS: Record<FeatureBlock, TranslationKey> = {
  google_review: "blockGoogleReview", wifi: "blockWifi", pic_menu: "blockPicMenu", menu: "blockMenu", deals: "blockDeals",
  find_your_taste: "blockTaste", daily_spin: "blockSpin", daily_challenge: "blockChallenge", table_trivia: "blockTrivia",
  games: "blockGames", kids_corner: "blockKids", testimonials: "blockTestimonials", split_bill: "blockSplitBill",
  payment_details: "blockPaymentDetails", feedback: "blockFeedback",
};
const DEFAULT_HOURS: ParsedOpeningHours = Object.fromEntries(WEEKDAY_KEYS.map((day) => [day, { closed: true, open: "09:00", close: "17:00" }])) as ParsedOpeningHours;

export function WebsiteEditor({ restaurantId, t, setMessage }: {
  restaurantId: string; t: (key: TranslationKey) => string; setMessage: (message: string) => void;
}) {
  const [data, setData] = useState<WebsiteData | null>(null);
  const saved = useRef<WebsiteData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<ImageKind | null>(null);
  const previews = useRef<Partial<Record<ImageKind, string>>>({});
  useEffect(() => () => { for (const url of Object.values(previews.current)) URL.revokeObjectURL(url); }, []);
  const contrast = useMemo(() => data === null ? null : themeContrast(data.theme), [data?.theme]);

  useEffect(() => {
    let alive = true;
    void api<{ data: WebsiteData }>(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}/page`)
      .then((result) => { if (alive) { const loaded = { ...result.data, hours: result.data.hours ?? DEFAULT_HOURS }; saved.current = loaded; setData(loaded); } })
      .catch(() => { if (alive) setError(t("websiteSaveError")); });
    return () => { alive = false; };
  }, [restaurantId]);

  if (data === null) return h("p", { className: "text-ink-muted" }, t("loading"));

  const patch = (value: Partial<WebsiteData>) => setData((current) => current === null ? current : { ...current, ...value });
  const patchTheme = (value: Partial<RestaurantTheme>) => patch({ theme: { ...data.theme, ...value } });
  const patchContactValue = (key: keyof WebsiteData["contact"], value: string) => {
    const next = { ...data.contact };
    if (value.trim() === "") delete next[key]; else next[key] = value;
    patch({ contact: next });
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const payload = {
        name: data.name, tagline: data.tagline, welcome_message: data.welcome_message, address: data.address, theme: data.theme,
        default_language: data.default_language, google_review_url: data.google_review_url, social: data.social,
        contact: data.contact, hours: data.hours ?? DEFAULT_HOURS, google_map_location: data.google_map_location,
        radius_m: data.radius_m, cover_position: data.cover_position, cover_zoom: data.cover_zoom, wifi_name: data.wifi_name, wifi_password: data.wifi_password,
        feedback_channel: data.feedback_channel, feedback_target: data.feedback_target, blocks: data.blocks,
      };
      const initial = saved.current;
      if (!initial) return;
      const baseline = Object.fromEntries(Object.keys(payload).map((key) => [key, initial[key as keyof WebsiteData]]));
      const changes = changedWebsiteFields(WebsiteUpdateSchema.parse(payload), WebsiteUpdateSchema.parse(baseline));
      await api(`/api/admin/restaurants/${encodeURIComponent(restaurantId)}/page`, { method: "PATCH", body: JSON.stringify(changes) });
      saved.current = data;
      setMessage(t("websiteSaved"));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("websiteSaveError")); }
    finally { setBusy(false); }
  };

  const upload = async (kind: ImageKind, file: File) => {
    setBusy(true); setUploading(kind); setError("");
    try {
      if (file.size > IMAGE_LIMITS.originalBytes) throw new Error("image_original_too_large");
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("image_type_invalid");
      const oldPreview = previews.current[kind];
      if (oldPreview) URL.revokeObjectURL(oldPreview);
      previews.current[kind] = URL.createObjectURL(file);
      const prepared = await prepareImage(file, kind);
      const body = new FormData(); body.set("restaurant_id", restaurantId); body.set("kind", kind);
      for (const image of prepared) body.set(kind === "logo" || kind === "cover" ? "image" : `w${image.width}`, image.file);
      const result = z.object({ data: z.object({ key: z.string() }) }).parse(await api("/api/admin/uploads", { method: "POST", body }));
      if (kind === "cover") patch({ cover_key: result.data.key });
      if (kind === "logo") patch({ logo_key: result.data.key });
      setMessage(t("websiteSaved"));
    } catch (reason) {
      const code = reason instanceof Error ? reason.message : "";
      setError(t(code === "image_original_too_large" ? "imageOriginalTooLarge" : code === "image_type_invalid" ? "imageTypeInvalid" : code === "image_prepare_failed" ? "imagePrepareFailed" : code === "image_compressed_too_large" ? "imageCompressedTooLarge" : code === "image_dimensions_too_small" ? "imageDimensionsTooSmall" : "imageUploadFailed"));
    } finally { setBusy(false); setUploading(null); }
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const destination = index + delta;
    if (destination < 0 || destination >= data.blocks.length) return;
    const blocks = [...data.blocks]; [blocks[index], blocks[destination]] = [blocks[destination]!, blocks[index]!]; patch({ blocks });
  };
  const moveCoverFocus = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.buttons === 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    patch({ cover_position: {
      x: Math.max(0, Math.min(1, data.cover_position.x - event.movementX / bounds.width)),
      y: Math.max(0, Math.min(1, data.cover_position.y - event.movementY / bounds.height)),
    } });
  };

  return h("div", { className: "website-editor" },
    h("div", { className: "website-editor-form" },
      h("form", { className: "space-y-5", onSubmit: (event: React.FormEvent) => void save(event) },
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("websiteTitle")),
          field(t("restaurantName"), data.name, (value) => patch({ name: value }), { required: true, maxLength: 60 }),
          field(t("tagline"), data.tagline ?? "", (value) => patch({ tagline: value || null }), { maxLength: 80 }),
          field(t("welcomeMessage"), data.welcome_message ?? "", (value) => patch({ welcome_message: value || null }), { maxLength: 160, multiline: true }),
          field(t("address"), data.address ?? "", (value) => patch({ address: value || null }), { maxLength: 300 }),
          field(t("googleMapLocation"), data.google_map_location ?? "", (value) => patch({ google_map_location: value || null }), { placeholder: "https://maps.google.com/..." }),
          field(t("radiusMeters"), String(data.radius_m), (value) => patch({ radius_m: Number(value) }), { type: "number", min: "30", max: "500" }),
          field(t("googleReviewUrl"), data.google_review_url ?? "", (value) => patch({ google_review_url: value || null }), { type: "url" }),
          h("label", { className: "admin-field" }, t("defaultLanguage"), h("select", { className: "admin-input", value: data.default_language, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => patch({ default_language: event.currentTarget.value as "en" | "ru" }) }, h("option", { value: "en" }, t("languageEnglish")), h("option", { value: "ru" }, t("languageRomanUrdu")))),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("themeColors")),
          colorField(t("backgroundColor"), data.theme.background, (value) => patchTheme({ background: value })),
          colorField(t("buttonColor"), data.theme.button, (value) => patchTheme({ button: value })),
          colorField(t("accentColor"), data.theme.accent, (value) => patchTheme({ accent: value })),
          contrast?.warning && h("p", { className: "text-sm", role: "status", style: { color: "var(--warning)" } }, t("contrastWarning")),
          contrast !== null && !contrast.canSave && h("p", { className: "text-sm", role: "alert", style: { color: "var(--danger)" } }, t("contrastBlocked")),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("socialLinks")),
          ...data.social.map((item, index) => h("div", { className: "admin-social-row", key: `${item.platform}-${index}` },
            h("select", { className: "admin-input", value: item.platform, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => patch({ social: data.social.map((social, current) => current === index ? { ...social, platform: event.currentTarget.value as SocialPlatform } : social) }) }, ...Object.entries(PLATFORM_NAMES).map(([key, value]) => h("option", { value: key, key }, value))),
            h("input", { className: "admin-input", type: "url", "aria-label": t("socialLinks"), value: item.url, placeholder: "https://", onInput: (event: React.FormEvent<HTMLInputElement>) => patch({ social: data.social.map((social, current) => current === index ? { ...social, url: event.currentTarget.value } : social) }) }),
            h("button", { className: "admin-secondary", type: "button", onClick: () => patch({ social: data.social.filter((_, current) => current !== index) }) }, t("remove")),
          )),
          data.social.length < 6 && h("button", { className: "admin-secondary", type: "button", onClick: () => patch({ social: [...data.social, { platform: "instagram", url: "https://" }] }) }, t("addSocialLink")),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("phone")),
          field(t("phone"), data.contact.phone ?? "", (value) => patchContactValue("phone", value), { type: "tel" }),
          field(t("whatsapp"), data.contact.whatsapp ?? "", (value) => patchContactValue("whatsapp", value), { type: "tel" }),
          field(t("email"), data.contact.email ?? "", (value) => patchContactValue("email", value), { type: "email" }),
          field(t("mapUrl"), data.contact.map_url ?? "", (value) => patchContactValue("map_url", value), { type: "url" }),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("openingHours")),
          ...WEEKDAY_KEYS.map((day) => {
            const value = data.hours?.[day] ?? DEFAULT_HOURS[day];
            return h("div", { className: "website-hours-row", key: day },
              h("strong", null, t(day as TranslationKey)),
              h("label", { className: "flex items-center gap-2" }, h("input", { type: "checkbox", checked: value.closed, onChange: (event: React.ChangeEvent<HTMLInputElement>) => patch({ hours: updateHours(data.hours ?? DEFAULT_HOURS, day, { closed: event.currentTarget.checked }) }) }), t("closed")),
              !value.closed && h("label", { className: "admin-field" }, t("openTime"), h("input", { className: "admin-input", type: "time", value: value.open, onInput: (event: React.FormEvent<HTMLInputElement>) => patch({ hours: updateHours(data.hours ?? DEFAULT_HOURS, day, { open: event.currentTarget.value }) }) })),
              !value.closed && h("label", { className: "admin-field" }, t("closeTime"), h("input", { className: "admin-input", type: "time", value: value.close, onInput: (event: React.FormEvent<HTMLInputElement>) => patch({ hours: updateHours(data.hours ?? DEFAULT_HOURS, day, { close: event.currentTarget.value }) }) })),
            );
          }),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("wifiName")),
          field(t("wifiName"), data.wifi_name ?? "", (value) => patch({ wifi_name: value || null }), { maxLength: 32 }),
          field(t("wifiPassword"), data.wifi_password ?? "", (value) => patch({ wifi_password: value || null }), { maxLength: 63 }),
          h("label", { className: "admin-field" }, t("feedbackChannel"), h("select", { className: "admin-input", value: data.feedback_channel ?? "", onChange: (event: React.ChangeEvent<HTMLSelectElement>) => patch({ feedback_channel: event.currentTarget.value === "" ? null : event.currentTarget.value as "whatsapp" | "instagram" }) }, h("option", { value: "" }, t("noFeedback")), h("option", { value: "whatsapp" }, t("whatsapp")), h("option", { value: "instagram" }, "Instagram"))),
          field(t("feedbackTarget"), data.feedback_target ?? "", (value) => patch({ feedback_target: value || null }), { maxLength: 100 }),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("blocksOrder")),
          ...data.blocks.map((block, index) => h("div", { className: "website-block-row", key: block.key },
            h("label", { className: "flex items-center gap-3 flex-1" },
              h("input", { type: "checkbox", checked: block.enabled, disabled: data.block_available[block.key] === false, onChange: (event: React.ChangeEvent<HTMLInputElement>) => patch({ blocks: data.blocks.map((item, current) => current === index ? { ...item, enabled: event.currentTarget.checked } : item) }) }),
              h("span", null, t(BLOCK_KEYS[block.key])), data.block_available[block.key] === false && h("small", { className: "text-ink-muted" }, t("lockedByPack")),
            ),
            h("button", { type: "button", className: "admin-secondary", disabled: index === 0, "aria-label": t("moveUp"), onClick: () => moveBlock(index, -1) }, h(ReactUiIcon, { name: "arrow-up", size: 16 })),
            h("button", { type: "button", className: "admin-secondary", disabled: index === data.blocks.length - 1, "aria-label": t("moveDown"), onClick: () => moveBlock(index, 1) }, h(ReactUiIcon, { name: "arrow-down", size: 16 })),
          )),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("gamesEnabledSetting")),
          data.games_enabled.length === 0 ? h("p", null, t("gameNoGames")) : h("ul", null, ...data.games_enabled.map((key) => h("li", { key }, t(ADULT_GAME_LABELS[key as AdultGameKey] ?? "gameSnake")))),
        ),
        h("section", { className: "admin-card" }, h("h3", { className: "text-lg font-bold mb-4" }, t("logoImage")), imagePicker(t("logoImage"), t("logoUploadHelp"), (file) => void upload("logo", file), busy),
          h("h3", { className: "text-lg font-bold mt-6 mb-4" }, t("coverImage")), imagePicker(t("coverImage"), t("coverUploadHelp"), (file) => void upload("cover", file), busy),
          uploading && h("p", { role: "status", "aria-live": "polite" }, t("imageUploading")),
          h("p", { className: "admin-field mt-4" }, t("coverFocus")),
          rangeField("x", data.cover_position.x, (x) => patch({ cover_position: { ...data.cover_position, x } })),
          rangeField("y", data.cover_position.y, (y) => patch({ cover_position: { ...data.cover_position, y } })),
          h("label", { className: "admin-field" }, t("coverZoom"), h("input", { type: "range", min: "1", max: "3", step: "0.05", value: data.cover_zoom, onInput: (event: React.FormEvent<HTMLInputElement>) => patch({ cover_zoom: Number(event.currentTarget.value) }) })),
          h("button", { className: "admin-secondary", type: "button", onClick: () => patch({ cover_zoom: 1, cover_position: { x: 0.5, y: 0.5 } }) }, t("coverReset")),
        ),
        error && h("p", { role: "alert", style: { color: "var(--danger)" } }, error),
        h("button", { className: "admin-primary", disabled: busy || contrast?.canSave === false }, busy ? t("loading") : t("save")),
      ),
    ),
    h("aside", { className: "website-preview-column" }, h("h3", { className: "text-lg font-bold mb-3" }, t("preview")),
      h("div", { className: "website-phone", style: { background: data.theme.background, color: deriveTheme(data.theme).text } },
        h("div", { className: "website-phone-cover", onPointerMove: moveCoverFocus, onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); }, style: { touchAction: "none", cursor: "move", background: `linear-gradient(135deg, ${data.theme.background}, ${data.theme.accent})` } },
          (previews.current.cover || data.cover_key) && h("img", { src: previews.current.cover ?? `/img/${data.cover_key}`, alt: "", draggable: false, style: { width: "100%", height: "100%", objectFit: "cover", objectPosition: `${data.cover_position.x * 100}% ${data.cover_position.y * 100}%`, transform: `scale(${data.cover_zoom})`, transformOrigin: `${data.cover_position.x * 100}% ${data.cover_position.y * 100}%` } })),
        h("div", { className: "website-phone-body" }, h("div", { className: "website-preview-heading" }, (previews.current.logo || data.logo_key) ? h("img", { className: "website-preview-logo", src: previews.current.logo ?? `/img/${data.logo_key}`, alt: "" }) : h("span", { className: "website-preview-logo" }, data.name.slice(0, 1)), h("div", null, h("strong", null, data.name || t("restaurantName")), h("small", null, data.tagline))),
          h("p", { className: "text-sm" }, data.welcome_message),
          h("div", { className: "website-preview-contact" }, ...data.social.slice(0, 6).map((social, index) => h("span", { key: `${social.platform}-${index}`, title: social.platform }, social.platform.slice(0, 1).toUpperCase())), data.contact.phone && h("span", null, t("phone")), data.contact.whatsapp && h("span", null, t("whatsapp")), data.address && h("span", null, t("mapUrl"))),
          ...data.blocks.filter((block) => block.enabled && data.block_available[block.key] !== false).map((block) => h("div", { className: "website-preview-block", key: block.key, style: block.key === "google_review" ? { background: data.theme.button, color: deriveTheme(data.theme).buttonText } : undefined }, t(BLOCK_KEYS[block.key]))),
          h("footer", { className: "website-preview-footer" }, "Powered by Tapnosh · ", t("privacy"), " · ", t("terms")),
        ),
      ),
    ),
  );
}

function field(label: string, value: string, onChange: (value: string) => void, options: { type?: string; required?: boolean; maxLength?: number; min?: string; max?: string; placeholder?: string; multiline?: boolean } = {}) {
  return h("label", { className: "admin-field" }, label, options.multiline
    ? h("textarea", { className: "admin-input", value, required: options.required, maxLength: options.maxLength, placeholder: options.placeholder, rows: 3, onInput: (event: React.FormEvent<HTMLTextAreaElement>) => onChange(event.currentTarget.value) })
    : h("input", { className: "admin-input", type: options.type ?? "text", value, required: options.required, maxLength: options.maxLength, min: options.min, max: options.max, placeholder: options.placeholder, onInput: (event: React.FormEvent<HTMLInputElement>) => onChange(event.currentTarget.value) }));
}

function colorField(label: string, value: string, onChange: (value: string) => void) {
  return h("label", { className: "admin-color-field" }, label, h("input", { type: "color", value, onInput: (event: React.FormEvent<HTMLInputElement>) => onChange(event.currentTarget.value) }), h("code", null, value.toUpperCase()));
}

function imagePicker(label: string, helperText: string, onChange: (file: File) => void, disabled: boolean) {
  return h("label", { className: "admin-field" }, label, h("input", { className: "admin-input", type: "file", disabled, accept: "image/jpeg,image/png,image/webp", onChange: (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.currentTarget.files?.[0]; if (file) onChange(file); event.currentTarget.value = ""; } }), h("small", null, helperText));
}

function rangeField(label: string, value: number, onChange: (value: number) => void) {
  return h("label", { className: "admin-field" }, label, h("input", { type: "range", min: "0", max: "1", step: "0.01", value, onInput: (event: React.FormEvent<HTMLInputElement>) => onChange(Number(event.currentTarget.value)) }));
}

function updateHours(hours: ParsedOpeningHours, day: (typeof WEEKDAY_KEYS)[number], update: Partial<ParsedOpeningHours[(typeof WEEKDAY_KEYS)[number]]>): ParsedOpeningHours {
  return { ...hours, [day]: { ...hours[day], ...update } };
}

async function api<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...init.headers } });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = payload as { error?: { message?: string } } | null;
    throw new Error(error?.error?.message ?? "Request failed");
  }
  return payload as T;
}
