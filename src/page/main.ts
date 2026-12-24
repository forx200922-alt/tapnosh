import { h, render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { z } from "zod";
import { dictionaries, type Language } from "../shared/i18n";
import type { OpeningHours, OpeningStatus } from "../shared/opening-hours";
import { deriveTheme, type RestaurantTheme } from "../shared/theme";
import { PremiumView } from "./premium-views";
import { openImageViewer } from "./image-viewer";
import { getTurnstileToken } from "./turnstile-token";
import { ensureDeviceToken } from "./device-token";
import { OfflinePreparation } from "./offline-preparation";
import { FeatureArt } from "./feature-art";
import { UiIcon } from "../shared/ui-icon";
import { useReveal } from "../shared/use-reveal";
import { resolveMenuView } from "./menu-view";
import "../shared/styles.css";
import "./page.css";
import "./restaurant-home.css";
import { ADULT_GAME_KEYS, type AdultGameKey } from "../shared/constants";
import type { GamesEntry as GamesEntryType } from "./games/entry";
import type { DailyView as DailyViewType } from "./daily-views";
import type { TriviaView as TriviaViewType } from "./trivia-view";

type PublicBlock = { key: string; enabled: boolean };
type PublicConfig = {
  status: "trial" | "active" | "unpaid";
  poweredBy?: string;
  serverFeatures: boolean;
  turnstileSiteKey: string;
  restaurant: {
    slug: string; name: string; tagline: string | null; welcomeMessage: string | null; address: string | null;
    logoUrl: string | null; coverUrl: string | null; coverUrl2x: string | null; coverPosition: { x: number; y: number }; coverZoom: number;
    theme: RestaurantTheme; defaultLanguage: "en" | "ru"; googleReviewUrl: string | null;
    social: Array<{ platform: string; url: string }>;
    contact: { phone?: string; whatsapp?: string; email?: string; map_url: string };
    hours: OpeningHours | null; openStatus: OpeningStatus | null; blocks: PublicBlock[];
    menuMode: "picture" | "digital";
    wifi: { name: string; password: string | null } | null;
    picMenu: Array<{ id: string; url480: string; url960: string; sort: number }>;
    feedback: { enabled: true } | null;
    gamesEnabled: string[]; truthDareSpicyEnabled: boolean; gamePhotos: string[]; puzzlePhoto: string | null; hasActiveDeals: boolean; tableNumber: number | null;
  };
};
type PausedConfig = { status: "paused"; reason?: "blocked" | "paused_manual" | "service_ended"; whatsappUrl?: string | null; poweredBy?: string; pausedPage?: { title_en: string; title_ru: string; message_en: string; message_ru: string }; restaurant: { name: string; logoUrl: string | null } };

const BLOCK_TITLES: Record<string, string> = {
  google_review: "blockGoogleReview", wifi: "blockWifi", pic_menu: "blockPicMenu", menu: "blockMenu", deals: "blockDeals",
  find_your_taste: "blockTaste", daily_spin: "blockSpin", daily_challenge: "blockChallenge", table_trivia: "blockTrivia",
  games: "blockGames", kids_corner: "blockKids", testimonials: "blockTestimonials", split_bill: "blockSplitBill",
  payment_details: "blockPaymentDetails", feedback: "blockFeedback",
};
const BLOCK_SUBTITLES: Record<string, string> = {
  google_review: "leaveUsReview", wifi: "freeWifi", pic_menu: "seePicMenu", feedback: "tellFeedback", menu: "seeMenu",
  deals: "offersToday", find_your_taste: "notSureWhatToEat", daily_spin: "spinToWin", daily_challenge: "todaysRiddle",
  table_trivia: "playWithTable", games: "passTime", kids_corner: "funForLittleOnes", testimonials: "whatGuestsSay",
  split_bill: "shareBill", payment_details: "payByBankOrWallet",
};
const HASH_BLOCK: Record<string, string> = {
  wifi: "wifi", pic_menu: "pic_menu", menu: "menu", deals: "deals", find_your_taste: "taste", daily_spin: "spin",
  daily_challenge: "riddle", table_trivia: "trivia", games: "games", kids_corner: "kids", testimonials: "reviews",
  split_bill: "split", payment_details: "pay",
};
const SOCIAL_ICONS: Record<string, string> = {
  instagram: "/page/icons8/color/social/instagram.png",
  facebook: "/page/icons8/color/social/facebook.png",
  tiktok: "/page/icons8/color/social/tiktok.png",
  whatsapp: "/page/icons8/color/social/whatsapp.png",
  youtube: "/page/icons8/color/social/youtube.png",
  twitter: "/page/icons8/color/social/twitter.png",
  snapchat: "/page/icons8/color/social/snapchat.png",
  linkedin: "/page/icons8/color/social/linkedin.png",
  website: "/page/icons8/color/social/website.png",
};
const root = document.getElementById("root");
if (root === null) throw new Error("Diner page root is missing");

function App() {
  const slug = location.pathname.match(/^\/r\/([^/]+)/u)?.[1] ?? "";
  const params = new URLSearchParams(location.search);
  const [config, setConfig] = useState<PublicConfig | PausedConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem("tapnosh-diner-language") === "ur" ? "ur" : "en");
  const [hash, setHash] = useState(location.hash.replace(/^#/u, ""));
  const [offline, setOffline] = useState(!navigator.onLine);
  const [showRipple, setShowRipple] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  useReveal(".diner-home .feature-row", config);
  const [GamesEntry, setGamesEntry] = useState<typeof GamesEntryType | null>(null);
  const [DailyEntry, setDailyEntry] = useState<typeof DailyViewType | null>(null);
  const [TriviaEntry, setTriviaEntry] = useState<typeof TriviaViewType | null>(null);
  const t = (key: string, replacements: Record<string, string> = {}) => {
    const dict = dictionaries[language] as Record<string, string>;
    let value = dict[key] ?? key;
    for (const [name, replacement] of Object.entries(replacements)) value = value.replaceAll(`{${name}}`, replacement);
    return value;
  };

  const load = async () => {
    setLoading(true); setError(false); setCoverFailed(false); setLogoFailed(false);
    try {
      const suffix = new URLSearchParams();
      if (params.has("t")) suffix.set("t", params.get("t") ?? "");
      if (params.has("c")) suffix.set("c", params.get("c") ?? "");
      const query = suffix.size ? `?${suffix.toString()}` : "";
      const result = await request<{ data: PublicConfig | PausedConfig }>(`/api/public/restaurants/${encodeURIComponent(slug)}${query}`);
      setConfig(result.data);
      if (result.data.status === "paused") return;
      const activeConfig = result.data;
      if (!sessionStorage.getItem("tapnosh-ripple-played")) {
        sessionStorage.setItem("tapnosh-ripple-played", "yes"); setShowRipple(true);
        setTimeout(() => setShowRipple(false), 900);
      }
      const defaultLanguage = result.data.restaurant.defaultLanguage;
      const savedLanguage = localStorage.getItem("tapnosh-diner-language");
      setLanguage(savedLanguage === "en" || savedLanguage === "ur" ? savedLanguage : defaultLanguage === "ru" ? "ur" : "en");
      // Analytics/device setup is optional for read-only browsing. Do not hold the
      // first render behind Turnstile or device bootstrap network requests.
      void (async () => {
        try {
          const token = await ensureDeviceToken();
          const cardCode = params.get("c");
          if (cardCode) await sendEvent(token, { restaurant_slug: slug, card_code: cardCode, type: "page_open" }, activeConfig.turnstileSiteKey);
        } catch {
          /* Read-only browsing and client-side games remain available if Turnstile or device bootstrap fails. */
        }
      })();
    } catch { setError(true); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [slug]);
  useEffect(() => {
    const onHash = () => setHash(location.hash.replace(/^#/u, ""));
    const onOnline = () => { setOffline(false); setCoverFailed(false); setLogoFailed(false); }; const onOffline = () => setOffline(true);
    addEventListener("hashchange", onHash); addEventListener("online", onOnline); addEventListener("offline", onOffline);
    return () => { removeEventListener("hashchange", onHash); removeEventListener("online", onOnline); removeEventListener("offline", onOffline); };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language === "ur" ? "ur" : "en";
    if (config !== null) localStorage.setItem("tapnosh-diner-language", language);
    const title = dictionaries[language].restaurantProfile;
    document.title = config !== null && config.status !== "paused"
      ? `${config.restaurant.name} | ${title} | Tapnosh`
      : `Tapnosh | ${title}`;
  }, [language, config]);
  useEffect(() => {
    if (hash !== "games" && hash !== "kids") { setGamesEntry(null); return; }
    let active = true;
    void import("./games/entry").then((module) => { if (active) setGamesEntry(() => module.GamesEntry); });
    return () => { active = false; };
  }, [hash]);
  useEffect(() => {
    if (hash !== "trivia") { setTriviaEntry(null); return; }
    let active = true;
    void import("./trivia-view").then((module) => { if (active) setTriviaEntry(() => module.TriviaView); });
    return () => { active = false; };
  }, [hash]);
  useEffect(() => {
    if (hash !== "spin" && hash !== "riddle") { setDailyEntry(null); return; }
    let active = true;
    void import("./daily-views").then((module) => { if (active) setDailyEntry(() => module.DailyView); });
    return () => { active = false; };
  }, [hash]);

  if (loading) return h("main", { class: "diner-loading", role: "status", "aria-label": t("loading") }, h("section", { class: "ripple-loader" }, h("i", null), h("i", null), h("i", null)));
  if (error || config === null) return h("main", { class: "diner-error" }, h("p", null, t("pageLoadError")), h("button", { class: "diner-button", type: "button", onClick: () => void load() }, t("retry")));
  if (config.status === "paused") return h("main", { class: "diner-shell paused-shell" }, h("section", { class: "paused-content" }, config.restaurant.logoUrl && h("img", { class: "paused-logo", src: config.restaurant.logoUrl, alt: "" }), h("h1", null, config.restaurant.name), config.reason === "blocked" && config.pausedPage && h("h2", null, language === "ur" ? config.pausedPage.title_ru : config.pausedPage.title_en), h("p", null, config.reason === "blocked" ? (config.pausedPage ? language === "ur" ? config.pausedPage.message_ru : config.pausedPage.message_en : t("subscriptionOverdue")) : config.reason === "service_ended" ? t("pageUnavailable") : t("pausedMessage")), config.reason === "blocked" && config.whatsappUrl && h("a", { class: "diner-button", href: config.whatsappUrl, target: "_blank", rel: "noopener noreferrer" }, t("whatsapp"))), footer(t, config.poweredBy));

  const page = config;
  const offlineConfigQuery = new URLSearchParams();
  if (params.has("t")) offlineConfigQuery.set("t", params.get("t") ?? "");
  if (params.has("c")) offlineConfigQuery.set("c", params.get("c") ?? "");
  const offlineConfigUrl = new URL(`/api/public/restaurants/${encodeURIComponent(slug)}${offlineConfigQuery.size ? `?${offlineConfigQuery.toString()}` : ""}`, location.origin).href;
  const theme = deriveTheme(page.restaurant.theme);
  document.documentElement.style.setProperty("--diner-bg", page.restaurant.theme.background);
  document.documentElement.style.setProperty("--diner-surface", theme.surface);
  document.documentElement.style.setProperty("--diner-text", theme.text);
  document.documentElement.style.setProperty("--diner-muted", `${theme.text}B3`);
  document.documentElement.style.setProperty("--diner-button", page.restaurant.theme.button);
  document.documentElement.style.setProperty("--diner-button-text", theme.buttonText);
  document.documentElement.style.setProperty("--diner-accent", page.restaurant.theme.accent);

  const openView = (value: string) => { location.hash = value; };
  const review = () => { if (page.restaurant.googleReviewUrl) window.open(page.restaurant.googleReviewUrl, "_blank", "noopener,noreferrer"); };
  const menuView = resolveMenuView(hash, page.restaurant.menuMode);
  const premiumView = menuView === "digital" || (["taste", "deals", "reviews", "split", "pay"] as const).includes(hash as "taste" | "deals" | "reviews" | "split" | "pay");
  const gamesView = hash === "games" || hash === "kids";
  const dailyView = hash === "spin" || hash === "riddle";
  const triviaView = hash === "trivia";
  const recordPremiumEvent = async (type: "menu_open" | "quiz_done") => {
    const cardCode = params.get("c");
    const deviceToken = localStorage.getItem("tapnosh-device-token");
    if (cardCode && deviceToken) await sendEvent(deviceToken, { restaurant_slug: slug, card_code: cardCode, type }, page.turnstileSiteKey);
  };

  return h("main", { class: "diner-shell" },
    offline && h("div", { class: "offline-banner", role: "status" }, t("offline")),
    h(OfflinePreparation, { key: offlineConfigUrl, t, configUrl: offlineConfigUrl, config: { data: page } }),
    premiumView && h(PremiumView, { view: (menuView === "digital" ? "menu" : hash) as "menu" | "taste" | "deals" | "reviews" | "split" | "pay", slug, language, t, offline, siteKey: page.turnstileSiteKey, onBack: () => history.back(), onQuizDone: () => void recordPremiumEvent("quiz_done") }),
    gamesView && (GamesEntry === null ? h("main", { class: "diner-full-view game-loading" }, t("loading")) : h(GamesEntry, {
      t, lang: language, restaurantSlug: slug, enabled: page.restaurant.gamesEnabled.filter((key): key is AdultGameKey => (ADULT_GAME_KEYS as readonly string[]).includes(key)),
      kids: hash === "kids" && page.restaurant.blocks.some((block) => block.key === "kids_corner"), theme: page.restaurant.theme.accent, photos: page.restaurant.gamePhotos, puzzlePhoto: page.restaurant.puzzlePhoto, spicyEnabled: page.restaurant.truthDareSpicyEnabled, offline,
      onHome: () => { location.hash = ""; }, onStart: (game) => { const cardCode = params.get("c"); const token = localStorage.getItem("tapnosh-device-token"); if (cardCode && token) void sendEvent(token, { restaurant_slug: slug, card_code: cardCode, type: "game_play", meta: { game } }, page.turnstileSiteKey); },
    })),
    dailyView && (DailyEntry === null ? h("main", { class: "diner-full-view game-loading" }, t("loading")) : h(DailyEntry, { view: hash as "spin" | "riddle", slug, language, t, siteKey: page.turnstileSiteKey, onBack: () => history.back() })),
    triviaView && (TriviaEntry === null ? h("main", { class: "diner-full-view game-loading" }, t("loading")) : h(TriviaEntry, { slug, table: page.restaurant.tableNumber, language, t, siteKey: page.turnstileSiteKey, onBack: () => history.back() })),
    hash === "wifi" && h(WifiView, { restaurant: page.restaurant, language, t, offline, onBack: () => history.back() }),
    menuView === "picture" && h(PicMenuView, { restaurant: page.restaurant, language, t, offline, onBack: () => history.back() }),
    hash === "feedback" && h(FeedbackView, { slug, cardCode: params.get("c"), siteKey: page.turnstileSiteKey, t, onBack: () => history.back() }),
    hash === "privacy" && h(PlaceholderView, { title: t("privacy"), body: t("privacyText"), t, onBack: () => history.back() }),
    hash === "terms" && h(FullView, { title: t("terms"), t, onBack: () => history.back() },
      h("p", { class: "placeholder-copy" }, t("termsText"), h("br", null), h("br", null), t("cartoonTerms"), " ", h("a", { href: "https://www.youtube.com/t/terms", target: "_blank", rel: "noopener noreferrer" }, t("youtubeTerms")))),
    !premiumView && !menuView && !gamesView && !dailyView && !triviaView && hash !== "wifi" && hash !== "feedback" && hash !== "privacy" && hash !== "terms" && h("div", { class: "diner-home" },
      h("section", { class: `diner-cover${page.restaurant.coverUrl && !coverFailed ? "" : " is-placeholder"}` },
        page.restaurant.coverUrl && !coverFailed && h("button", {
          class: "cover-image-button", type: "button", "aria-label": t("viewCoverPhoto"),
          onClick: () => void openImageViewer([{ src: page.restaurant.coverUrl!, alt: t("coverImage") }], 0),
        },
          h("span", { class: "cover-skeleton", "aria-hidden": "true" }),
          h("img", { src: page.restaurant.coverUrl, srcSet: page.restaurant.coverUrl2x ? `${page.restaurant.coverUrl} 960w, ${page.restaurant.coverUrl2x} 1440w` : undefined, sizes: "100vw", width: 1600, height: 600, alt: "", fetchPriority: "high", style: { objectPosition: `${page.restaurant.coverPosition.x * 100}% ${page.restaurant.coverPosition.y * 100}%`, transform: `scale(${page.restaurant.coverZoom})`, transformOrigin: `${page.restaurant.coverPosition.x * 100}% ${page.restaurant.coverPosition.y * 100}%` }, onError: () => setCoverFailed(true), onLoad: (event: Event) => (event.currentTarget as HTMLImageElement).classList.add("loaded") }),
        ),
        h("button", { class: "language-pill", type: "button", "aria-label": `${t(language === "en" ? "languageEnglish" : "languageRomanUrdu")} · ${t("language")}`, onClick: () => openView("language") }, t(language === "en" ? "languageEnglish" : "languageRomanUrdu")),
      ),
      hash === "language" && h(LanguageView, { language, t, setLanguage, onBack: () => history.back() }),
      hash !== "language" && h("div", { class: "diner-content" },
        h("header", { class: "diner-brand-row" },
          h("span", { class: `restaurant-logo-wrap ${showRipple ? "play-ripple" : ""}` }, page.restaurant.logoUrl && !logoFailed ? h("button", { class: "restaurant-image-button", type: "button", "aria-label": t("viewLogoImage"), onClick: () => void openImageViewer([{ src: page.restaurant.logoUrl!, alt: t("logoImage") }], 0) }, h("img", { class: "restaurant-logo", src: page.restaurant.logoUrl, alt: "", onError: () => setLogoFailed(true) })) : h("span", { class: "restaurant-logo logo-letter", "aria-hidden": "true" }, page.restaurant.name.slice(0, 1).toUpperCase()), showRipple && h("i", { class: "tap-ripple", "aria-hidden": "true" })),
          h("div", { class: "restaurant-heading" }, h("h1", null, page.restaurant.name), h("p", null, page.restaurant.tagline || t("restaurantProfile"))),
        ),
        h("div", { class: "diner-features-scroll", role: "region", "aria-label": t("allFeatures"), tabIndex: 0 },
        page.restaurant.openStatus && h(OpenChip, { status: page.restaurant.openStatus, t }),
        page.restaurant.welcomeMessage && h("p", { class: "welcome-message" }, page.restaurant.welcomeMessage),
        h("section", { class: "contact-card", "aria-label": t("contactSection") },
          page.restaurant.social.length > 0 && h("div", { class: "social-row" }, ...page.restaurant.social.slice(0, 6).map((item) => h("a", { class: "social-icon", href: item.url, target: "_blank", rel: "noopener noreferrer", "aria-label": item.platform, key: item.platform }, h("img", { class: "social-icon-img", src: SOCIAL_ICONS[item.platform] ?? SOCIAL_ICONS.website!, alt: "", width: 20, height: 20, loading: "lazy", decoding: "async" })))),
          h("div", { class: "contact-buttons", role: "group", "aria-label": t("contactSection") },
            page.restaurant.contact.phone && h("a", { class: "contact-button", href: `tel:${page.restaurant.contact.phone}`, "aria-label": `${t("call")} · ${page.restaurant.name}` }, h(UiIcon, { name: "phone", size: 20 }), t("call")),
            page.restaurant.contact.whatsapp && h("a", { class: "contact-button", href: `https://wa.me/${page.restaurant.contact.whatsapp.replace(/\D/gu, "")}`, "aria-label": `${t("whatsapp")} · ${page.restaurant.name}` }, h(UiIcon, { name: "message-circle", size: 20 }), t("whatsapp")),
            h("a", { class: "contact-button", href: page.restaurant.contact.map_url, "aria-label": `${t("directions")} · ${page.restaurant.name}` }, h(UiIcon, { name: "map-pin", size: 20 }), t("directions")),
          ),
        ),
        h("section", { class: "feature-section" }, h("h2", null, t("allFeatures")),
          ...page.restaurant.blocks.map((block) => h(FeatureRow, { key: block.key, block, t, offline, onClick: block.key === "google_review" ? review : () => { if (block.key === "menu") void recordPremiumEvent("menu_open"); openView(block.key === "feedback" ? "feedback" : HASH_BLOCK[block.key] ?? block.key); } })),
        ),
        footer(t, page.poweredBy),
        ),
      ),
    ),
  );
}

function OpenChip({ status, t }: { status: OpeningStatus; t: (key: string, values?: Record<string, string>) => string }) {
  if (status.open) return h("p", { class: "open-chip" }, h("span", { class: "status-dot" }), t("openNowUntil", { time: status.closesAt }));
  return h("p", { class: "closed-chip" }, t(status.opensInDays === 7 ? "closedToday" : "closedOpensAt", { time: status.opensAt }));
}

function FeatureRow({ block, t, offline, onClick }: { block: PublicBlock; t: (key: string) => string; offline: boolean; onClick: () => void }) {
  const subtitleKey = BLOCK_SUBTITLES[block.key];
  return h("button", { class: `feature-row ${block.key === "google_review" ? "review-feature" : ""}${offline ? " is-offline" : ""}`, "data-feature": block.key, onClick, type: "button" },
    h(FeatureArt, { feature: block.key }),
    h("span", { class: "feature-copy" }, h("strong", null, t(BLOCK_TITLES[block.key] ?? "blockComingSoon")), h("small", null, subtitleKey ? t(subtitleKey) : t("blockComingSoon"))),
    h("span", { class: "feature-chevron", "aria-hidden": "true" }, h(UiIcon, { name: "chevron-right", size: 18 })),
  );
}


function WifiView({ restaurant, t, offline, onBack }: { restaurant: PublicConfig["restaurant"]; language: Language; t: (key: string) => string; offline: boolean; onBack: () => void }) {
  const [copied, setCopied] = useState("");
  if (restaurant.wifi === null) return h(FullView, { title: t("blockWifi"), t, onBack }, h("p", null, t("blockComingSoon")));
  const copy = async (value: string, key: string) => { await copyText(value); setCopied(key); setTimeout(() => setCopied(""), 2000); };
  return h(FullView, { title: t("blockWifi"), t, onBack },
    h("section", { class: "wifi-details" }, row(t("wifiName"), restaurant.wifi.name, () => void copy(restaurant.wifi!.name, "name"), copied === "name", t), row(t("wifiPassword"), restaurant.wifi.password ?? "", () => void copy(restaurant.wifi!.password ?? "", "password"), copied === "password", t)),
    offline ? h("div", { class: "offline-photo-mark", "aria-hidden": "true" }, h(UiIcon, { name: "wifi", size: 32 })) : h("img", { class: "wifi-qr", src: `/api/public/restaurants/${encodeURIComponent(restaurant.slug)}/wifi.svg`, alt: t("scanWifi") }),
    !offline && h("p", { class: "muted-note" }, t("scanWifi")), h("p", { class: "muted-note" }, t("wifiSettingsHint")),
  );
}

function row(title: string, value: string, onCopy: () => void, copied: boolean, t: (key: string) => string) {
  return h("div", { class: "wifi-row" }, h("div", null, h("small", null, title), h("strong", { class: title === "Password" ? "monospace" : "" }, value || "—")), h("button", { class: "diner-button secondary", onClick: onCopy }, copied ? t("copied") : t("copy")));
}

function PicMenuView({ restaurant, t, onBack }: { restaurant: PublicConfig["restaurant"]; language: Language; t: (key: string, values?: Record<string, string>) => string; offline: boolean; onBack: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [touchX, setTouchX] = useState<number | null>(null);
  const images = restaurant.picMenu;
  if (selected !== null && images[selected]) {
    const image = images[selected]!;
    const move = (delta: number) => setSelected((current) => current === null ? current : Math.max(0, Math.min(images.length - 1, current + delta)));
    return h(FullView, { title: t("blockPicMenu"), t, onBack: () => setSelected(null) },
      h("div", { class: "pic-viewer", onTouchStart: (event: TouchEvent) => setTouchX(event.touches[0]?.clientX ?? null), onTouchEnd: (event: TouchEvent) => { const end = event.changedTouches[0]?.clientX; if (touchX !== null && end !== undefined && Math.abs(end - touchX) > 45) move(end < touchX ? 1 : -1); } },
        h("button", { class: "pic-zoom-nav left", onClick: () => move(-1), disabled: selected === 0, "aria-label": t("back") }, h(UiIcon, { name: "chevron-left", size: 24 })),
        h("img", { src: image.url960, alt: `${t("blockPicMenu")} ${selected + 1}`, draggable: false }),
        h("button", { class: "pic-zoom-nav right", onClick: () => move(1), disabled: selected === images.length - 1, "aria-label": t("close") }, h(UiIcon, { name: "chevron-right", size: 24 })),
        h("span", { class: "pic-counter" }, t("picMenuCounter", { current: String(selected + 1), total: String(images.length) })),
      ),
    );
  }
  return h(FullView, { title: t("blockPicMenu"), t, onBack }, images.length === 0 ? h("p", null, t("noPicMenu")) : h("div", { class: "pic-list" }, ...images.map((image, index) => h("button", { class: "pic-list-item", key: image.id, "aria-label": `${t("blockPicMenu")} ${index + 1}`, onClick: () => void openImageViewer(images.map((item, itemIndex) => ({ src: item.url960, alt: `${t("blockPicMenu")} ${itemIndex + 1}` })), index) }, h("img", { src: image.url480, width: 480, height: 640, loading: "lazy", decoding: "async", alt: "" })))));
}

function LanguageView({ language, setLanguage, t, onBack }: { language: Language; setLanguage: (value: Language) => void; t: (key: string) => string; onBack: () => void }) {
  return h(FullView, { title: t("language"), t, onBack }, h("div", { class: "language-options" },
    ...(["en", "ur"] as const).map((value) => h("button", { class: "language-option", "aria-pressed": language === value, onClick: () => { setLanguage(value); onBack(); } }, t(value === "en" ? "languageEnglish" : "languageRomanUrdu"))),
  ));
}

function PlaceholderView({ title, body, t, onBack }: { title: string; body: string; t: (key: string) => string; onBack: () => void }) {
  return h(FullView, { title, t, onBack }, h("p", { class: "placeholder-copy" }, body));
}

function FeedbackView({ slug, cardCode, siteKey, t, onBack }: { slug: string; cardCode: string | null; siteKey: string; t: (key: string, values?: Record<string, string>) => string; onBack: () => void }) {
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: Event) => {
    event.preventDefault();
    const token = localStorage.getItem("tapnosh-device-token");
    if (token === null) { setError(t("feedbackDeviceUnavailable")); return; }
    setBusy(true); setError("");
    try {
      const turnstile = await getTurnstileToken(siteKey);
      const response = await fetch("/api/public/feedback", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ restaurant_slug: slug, ...(cardCode === null ? {} : { card_code: cardCode }), rating, message, ...(name.trim() === "" ? {} : { name: name.trim() }), turnstile }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (response.status === 429) throw new Error("feedbackRateLimited");
      if (!response.ok) throw new Error(response.status === 403 ? "feedbackTurnstileFailed" : "feedbackSubmitError");
      const parsed = z.strictObject({ data: z.strictObject({ saved: z.literal(true) }) }).safeParse(result);
      if (!parsed.success) throw new Error("feedbackSubmitError");
      setSaved(true);
    } catch (reason) { setError(t(reason instanceof Error && ["feedbackRateLimited", "feedbackTurnstileFailed", "feedbackSubmitError"].includes(reason.message) ? reason.message : "feedbackSubmitError")); }
    finally { setBusy(false); }
  };
  return h(FullView, { title: t("feedbackTitle"), t, onBack }, saved
    ? h("div", { class: "feedback-success", role: "status" }, h("p", null, t("feedbackThanks")), h("button", { class: "diner-button", onClick: onBack }, t("back")))
    : h("form", { class: "feedback-form", onSubmit: (event: Event) => void submit(event) },
      h("fieldset", { class: "feedback-rating" }, h("legend", null, t("feedbackRating")), ...[1, 2, 3, 4, 5].map((value) => h("button", { type: "button", class: `feedback-star${rating >= value ? " is-selected" : ""}`, "aria-label": t("feedbackStarLabel", { count: String(value) }), "aria-pressed": rating === value, onClick: () => setRating(value) }, h(UiIcon, { name: "star", size: 24 })))),
      h("label", { class: "feedback-field" }, t("feedbackMessage"), h("textarea", { required: true, minLength: 3, maxLength: 1200, value: message, onInput: (event: Event) => setMessage((event.currentTarget as HTMLTextAreaElement).value) })),
      h("label", { class: "feedback-field" }, t("feedbackNameOptional"), h("input", { maxLength: 80, value: name, onInput: (event: Event) => setName((event.currentTarget as HTMLInputElement).value) })),
      error && h("p", { class: "feedback-error", role: "alert" }, error),
      h("button", { class: "diner-button", type: "submit", disabled: busy || message.trim().length < 3 }, busy ? t("feedbackSending") : t("feedbackSubmit")),
    ));
}

function FullView({ title, children, t, onBack }: { title: string; children?: preact.ComponentChildren; t: (key: string) => string; onBack: () => void }) {
  return h("section", { class: "diner-full-view" }, h("header", { class: "full-view-header" }, h("button", { class: "back-button", type: "button", onClick: onBack, "aria-label": t("back") }, h(UiIcon, { name: "chevron-left", size: 24 })), h("h1", null, title), h("span", { class: "language-pill in-header", "aria-hidden": "true" }, localStorage.getItem("tapnosh-diner-language") === "ur" ? "RU" : "EN")), h("div", { class: "full-view-content" }, children));
}

function footer(t: (key: string) => string, poweredBy?: string) {
  return h("footer", { class: "diner-footer" },
    h("span", { class: "diner-footer-brand" }, h(UiIcon, { name: "nfc", size: 14 }), " ", poweredBy ?? t("poweredBy")),
    h("nav", null,
      h("a", { href: "#privacy" }, t("privacy")),
      h("a", { href: "#terms" }, t("terms")),
      h("a", { href: "https://icons8.com", target: "_blank", rel: "noopener noreferrer" }, t("icons8Attribution"))));
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init.headers } });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error("Request failed");
  return result as T;
}

async function sendEvent(token: string, event: { restaurant_slug: string; card_code: string; type: string; meta?: { game: string } }, siteKey: string) {
  try {
    const turnstile = await getTurnstileToken(siteKey);
    await fetch("/api/public/events", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...event, turnstile }), keepalive: true });
  } catch { /* Engagement events are best-effort and never block a game. */ }
}

async function copyText(value: string) {
  try { await navigator.clipboard.writeText(value); }
  catch {
    const area = document.createElement("textarea"); area.value = value; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.appendChild(area); area.select(); document.execCommand("copy"); area.remove();
  }
}

render(h(App, null), root);
