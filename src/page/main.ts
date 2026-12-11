import { h, render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { dictionaries, type Language } from "../shared/i18n";
import type { OpeningHours, OpeningStatus } from "../shared/opening-hours";
import { deriveTheme, type RestaurantTheme } from "../shared/theme";
import { PremiumView } from "./premium-views";
import { getTurnstileToken } from "./turnstile-token";
import "../shared/styles.css";
import "./page.css";
import type { GamesEntry as GamesEntryType } from "./games/entry";
import type { DailyView as DailyViewType } from "./daily-views";
import type { TriviaView as TriviaViewType } from "./trivia-view";

type PublicBlock = { key: string; enabled: boolean };
type PublicConfig = {
  status: "trial" | "active" | "unpaid";
  serverFeatures: boolean;
  turnstileSiteKey: string;
  restaurant: {
    slug: string; name: string; tagline: string | null; welcomeMessage: string | null; address: string | null;
    logoUrl: string | null; coverUrl: string | null; coverUrl2x: string | null; coverPosition: { x: number; y: number };
    theme: RestaurantTheme; defaultLanguage: "en" | "ru"; googleReviewUrl: string | null;
    social: Array<{ platform: string; url: string }>;
    contact: { phone?: string; whatsapp?: string; email?: string; map_url: string };
    hours: OpeningHours | null; openStatus: OpeningStatus | null; blocks: PublicBlock[];
    wifi: { name: string; password: string | null } | null;
    picMenu: Array<{ id: string; url480: string; url960: string; sort: number }>;
    feedback: { channel: "whatsapp" | "instagram"; target: string } | null;
    gamesEnabled: string[]; gamePhotos: string[]; puzzlePhoto: string | null; hasActiveDeals: boolean; tableNumber: number | null;
  };
};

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
const root = document.getElementById("root");
if (root === null) throw new Error("Diner page root is missing");

function App() {
  const slug = location.pathname.match(/^\/r\/([^/]+)/u)?.[1] ?? "";
  const params = new URLSearchParams(location.search);
  const [config, setConfig] = useState<PublicConfig | { status: "paused" } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem("tapnosh-diner-language") === "ur" ? "ur" : "en");
  const [hash, setHash] = useState(location.hash.replace(/^#/u, ""));
  const [offline, setOffline] = useState(!navigator.onLine);
  const [showRipple, setShowRipple] = useState(false);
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
    setLoading(true); setError(false);
    try {
      const suffix = new URLSearchParams();
      if (params.has("t")) suffix.set("t", params.get("t") ?? "");
      if (params.has("c")) suffix.set("c", params.get("c") ?? "");
      const query = suffix.size ? `?${suffix.toString()}` : "";
      const result = await request<{ data: PublicConfig | { status: "paused" } }>(`/api/public/restaurants/${encodeURIComponent(slug)}${query}`);
      setConfig(result.data);
      if (!("restaurant" in result.data)) return;
      const savedDeviceToken = await loadStoredDeviceToken();
      const turnstile = await getTurnstileToken(result.data.turnstileSiteKey);
      const device = await request<{ data: { token: string } }>("/api/public/device", { method: "POST", body: JSON.stringify({ ...(savedDeviceToken ? { token: savedDeviceToken } : {}), turnstile }) });
      await persistDeviceToken(device.data.token);
      if (!sessionStorage.getItem("tapnosh-ripple-played")) {
        sessionStorage.setItem("tapnosh-ripple-played", "yes"); setShowRipple(true);
        setTimeout(() => setShowRipple(false), 900);
      }
      const defaultLanguage = result.data.restaurant.defaultLanguage;
      const savedLanguage = localStorage.getItem("tapnosh-diner-language");
      setLanguage(savedLanguage === "en" || savedLanguage === "ur" ? savedLanguage : defaultLanguage === "ru" ? "ur" : "en");
      const cardCode = params.get("c");
      if (cardCode) await sendEvent(device.data.token, { restaurant_slug: slug, card_code: cardCode, type: "page_open" }, result.data.turnstileSiteKey);
    } catch { setError(true); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [slug]);
  useEffect(() => {
    const onHash = () => setHash(location.hash.replace(/^#/u, ""));
    const onOnline = () => setOffline(false); const onOffline = () => setOffline(true);
    addEventListener("hashchange", onHash); addEventListener("online", onOnline); addEventListener("offline", onOffline);
    return () => { removeEventListener("hashchange", onHash); removeEventListener("online", onOnline); removeEventListener("offline", onOffline); };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language === "ur" ? "ur" : "en";
    if (config !== null) localStorage.setItem("tapnosh-diner-language", language);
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
  useEffect(() => {
    if (config === null || !("restaurant" in config) || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register(`/r/${encodeURIComponent(slug)}/service-worker.js`, { scope: `/r/${encodeURIComponent(slug)}`, type: "module" }).then(async (registration) => {
      await navigator.serviceWorker.ready;
      if (registration.active !== null) await new Promise<void>((resolve) => {
        const channel = new MessageChannel(); channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
        registration.active?.postMessage({ type: "GAME_PHOTOS", urls: [...config.restaurant.gamePhotos, ...(config.restaurant.puzzlePhoto === null ? [] : [config.restaurant.puzzlePhoto])].slice(0, 12) }, [channel.port2]);
        window.setTimeout(resolve, 5000);
      });
    }).catch(() => undefined);
  }, [config, slug]);

  if (loading) return h("main", { class: "diner-loading", role: "status", "aria-label": t("loading") }, h("div", { class: "ripple-loader" }, h("i", null), h("i", null), h("i", null)));
  if (error || config === null) return h("main", { class: "diner-error" }, h("p", null, t("pageLoadError")), h("button", { class: "diner-button", type: "button", onClick: () => void load() }, t("retry")));
  if (config.status === "paused") return h("main", { class: "diner-shell paused-shell" }, offline && h("div", { class: "offline-banner", role: "status" }, t("offline")), h("section", { class: "paused-content" }, h("h1", null, t("pausedMessage"))), footer(t));

  const page = config;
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
  const feedbackUrl = () => {
    const feedback = page.restaurant.feedback;
    if (feedback === null) return "#";
    const greeting = `Hello ${page.restaurant.name}, feedback from table ${page.restaurant.tableNumber ?? ""}: `;
    if (feedback.channel === "whatsapp") return `https://wa.me/${feedback.target.replace(/\D/gu, "")}?text=${encodeURIComponent(greeting)}`;
    return `https://ig.me/m/${encodeURIComponent(feedback.target.replace(/^@/u, ""))}`;
  };
  const premiumView = (["menu", "taste", "deals", "reviews", "split", "pay"] as const).includes(hash as "menu" | "taste" | "deals" | "reviews" | "split" | "pay");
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
    premiumView && h(PremiumView, { view: hash as "menu" | "taste" | "deals" | "reviews" | "split" | "pay", slug, language, t, siteKey: page.turnstileSiteKey, onBack: () => history.back(), onQuizDone: () => void recordPremiumEvent("quiz_done") }),
    gamesView && (GamesEntry === null ? h("main", { class: "diner-full-view game-loading" }, t("loading")) : h(GamesEntry, {
      t, lang: language, enabled: page.restaurant.gamesEnabled.filter((key): key is "snake" | "sky-shooter" | "block-drop" | "truth-dare" => ["snake", "sky-shooter", "block-drop", "truth-dare"].includes(key)) as ("snake" | "sky-shooter" | "block-drop" | "truth-dare")[],
      kids: hash === "kids" && page.restaurant.blocks.some((block) => block.key === "kids_corner"), theme: page.restaurant.theme.accent, photos: page.restaurant.gamePhotos, puzzlePhoto: page.restaurant.puzzlePhoto,
      onHome: () => { location.hash = ""; }, onStart: (game) => { const cardCode = params.get("c"); const token = localStorage.getItem("tapnosh-device-token"); if (cardCode && token) void sendEvent(token, { restaurant_slug: slug, card_code: cardCode, type: "game_play", meta: { game } }, page.turnstileSiteKey); },
    })),
    dailyView && (DailyEntry === null ? h("main", { class: "diner-full-view game-loading" }, t("loading")) : h(DailyEntry, { view: hash as "spin" | "riddle", slug, language, t, siteKey: page.turnstileSiteKey, onBack: () => history.back() })),
    triviaView && (TriviaEntry === null ? h("main", { class: "diner-full-view game-loading" }, t("loading")) : h(TriviaEntry, { slug, table: page.restaurant.tableNumber, language, t, siteKey: page.turnstileSiteKey, onBack: () => history.back() })),
    hash === "wifi" && h(WifiView, { restaurant: page.restaurant, language, t, onBack: () => history.back() }),
    hash === "pic_menu" && h(PicMenuView, { restaurant: page.restaurant, language, t, onBack: () => history.back() }),
    hash === "privacy" && h(PlaceholderView, { title: t("privacy"), body: t("privacyText"), t, onBack: () => history.back() }),
    hash === "terms" && h(PlaceholderView, { title: t("terms"), body: t("termsText"), t, onBack: () => history.back() }),
    !premiumView && !gamesView && !dailyView && !triviaView && hash !== "wifi" && hash !== "pic_menu" && hash !== "privacy" && hash !== "terms" && h("div", { class: "diner-home" },
      h("section", { class: "diner-cover" },
        h("div", { class: "cover-skeleton" }),
        page.restaurant.coverUrl && h("img", { src: page.restaurant.coverUrl, srcSet: page.restaurant.coverUrl2x ? `${page.restaurant.coverUrl} 960w, ${page.restaurant.coverUrl2x} 1440w` : undefined, sizes: "100vw", alt: "", style: { objectPosition: `${page.restaurant.coverPosition.x * 100}% ${page.restaurant.coverPosition.y * 100}%` }, onLoad: (event: Event) => (event.currentTarget as HTMLImageElement).classList.add("loaded") }),
        h("button", { class: "language-pill", type: "button", "aria-label": t("language"), onClick: () => openView("language") }, language === "en" ? "EN" : "RU"),
      ),
      hash === "language" && h(LanguageView, { language, t, setLanguage, onBack: () => history.back() }),
      hash !== "language" && h("div", { class: "diner-content" },
        h("header", { class: "diner-brand-row" },
          h("span", { class: `restaurant-logo-wrap ${showRipple ? "play-ripple" : ""}` }, page.restaurant.logoUrl ? h("img", { class: "restaurant-logo", src: page.restaurant.logoUrl, alt: "" }) : h("span", { class: "restaurant-logo logo-letter", "aria-hidden": "true" }, page.restaurant.name.slice(0, 1).toUpperCase()), showRipple && h("i", { class: "tap-ripple", "aria-hidden": "true" })),
          h("div", { class: "restaurant-heading" }, h("h1", null, page.restaurant.name), page.restaurant.tagline && h("p", null, page.restaurant.tagline)),
        ),
        page.restaurant.openStatus && h(OpenChip, { status: page.restaurant.openStatus, t }),
        page.restaurant.welcomeMessage && h("p", { class: "welcome-message" }, page.restaurant.welcomeMessage),
        h("section", { class: "contact-card", "aria-label": t("contactSection") },
          page.restaurant.social.length > 0 && h("div", { class: "social-row" }, ...page.restaurant.social.slice(0, 6).map((item) => h("a", { class: "social-icon", href: item.url, target: "_blank", rel: "noopener noreferrer", "aria-label": item.platform, key: item.platform }, h(SocialMark, { platform: item.platform })))),
          h("div", { class: "contact-buttons" },
            page.restaurant.contact.phone && h("a", { class: "contact-button", href: `tel:${page.restaurant.contact.phone}` }, icon("phone"), t("call")),
            page.restaurant.contact.whatsapp && h("a", { class: "contact-button", href: `https://wa.me/${page.restaurant.contact.whatsapp.replace(/\D/gu, "")}`, target: "_blank", rel: "noopener noreferrer" }, icon("message"), t("whatsapp")),
            h("a", { class: "contact-button", href: page.restaurant.contact.map_url, target: "_blank", rel: "noopener noreferrer" }, icon("map"), t("directions")),
          ),
        ),
        h("section", { class: "feature-section" }, h("h2", null, t("allFeatures")),
          ...page.restaurant.blocks.map((block) => h(FeatureRow, { key: block.key, block, t, onClick: block.key === "google_review" ? review : block.key === "feedback" ? () => window.open(feedbackUrl(), "_blank", "noopener,noreferrer") : () => { if (block.key === "menu") void recordPremiumEvent("menu_open"); openView(HASH_BLOCK[block.key] ?? block.key); } })),
        ),
        footer(t),
      ),
    ),
  );
}

function OpenChip({ status, t }: { status: OpeningStatus; t: (key: string, values?: Record<string, string>) => string }) {
  if (status.open) return h("p", { class: "open-chip" }, h("span", { class: "status-dot" }), t("openNowUntil", { time: status.closesAt }));
  return h("p", { class: "closed-chip" }, t(status.opensInDays === 7 ? "closedToday" : "closedOpensAt", { time: status.opensAt }));
}

function FeatureRow({ block, t, onClick }: { block: PublicBlock; t: (key: string) => string; onClick: () => void }) {
  const subtitleKey = BLOCK_SUBTITLES[block.key];
  return h("button", { class: `feature-row ${block.key === "google_review" ? "review-feature" : ""}`, onClick, type: "button" },
    h("span", { class: "feature-icon", "aria-hidden": "true" }, icon(block.key)),
    h("span", { class: "feature-copy" }, h("strong", null, t(BLOCK_TITLES[block.key] ?? "blockComingSoon")), h("small", null, subtitleKey ? t(subtitleKey) : t("blockComingSoon"))),
    h("span", { class: "feature-chevron", "aria-hidden": "true" }, "›"),
  );
}

function WifiView({ restaurant, t, onBack }: { restaurant: PublicConfig["restaurant"]; language: Language; t: (key: string) => string; onBack: () => void }) {
  const [copied, setCopied] = useState("");
  if (restaurant.wifi === null) return h(FullView, { title: t("blockWifi"), t, onBack }, h("p", null, t("blockComingSoon")));
  const copy = async (value: string, key: string) => { await copyText(value); setCopied(key); setTimeout(() => setCopied(""), 2000); };
  return h(FullView, { title: t("blockWifi"), t, onBack },
    h("section", { class: "wifi-details" }, row(t("wifiName"), restaurant.wifi.name, () => void copy(restaurant.wifi!.name, "name"), copied === "name", t), row(t("wifiPassword"), restaurant.wifi.password ?? "", () => void copy(restaurant.wifi!.password ?? "", "password"), copied === "password", t)),
    h("img", { class: "wifi-qr", src: `/api/public/restaurants/${encodeURIComponent(restaurant.slug)}/wifi.svg`, alt: t("scanWifi") }),
    h("p", { class: "muted-note" }, t("scanWifi")), h("p", { class: "muted-note" }, t("wifiSettingsHint")),
  );
}

function row(title: string, value: string, onCopy: () => void, copied: boolean, t: (key: string) => string) {
  return h("div", { class: "wifi-row" }, h("div", null, h("small", null, title), h("strong", { class: title === "Password" ? "monospace" : "" }, value || "—")), h("button", { class: "diner-button secondary", onClick: onCopy }, copied ? t("copied") : t("copy")));
}

function PicMenuView({ restaurant, t, onBack }: { restaurant: PublicConfig["restaurant"]; language: Language; t: (key: string, values?: Record<string, string>) => string; onBack: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [touchX, setTouchX] = useState<number | null>(null);
  const images = restaurant.picMenu;
  if (selected !== null && images[selected]) {
    const image = images[selected]!;
    const move = (delta: number) => setSelected((current) => current === null ? current : Math.max(0, Math.min(images.length - 1, current + delta)));
    return h(FullView, { title: t("blockPicMenu"), t, onBack: () => setSelected(null) },
      h("div", { class: "pic-viewer", onTouchStart: (event: TouchEvent) => setTouchX(event.touches[0]?.clientX ?? null), onTouchEnd: (event: TouchEvent) => { const end = event.changedTouches[0]?.clientX; if (touchX !== null && end !== undefined && Math.abs(end - touchX) > 45) move(end < touchX ? 1 : -1); } },
        h("button", { class: "pic-zoom-nav left", onClick: () => move(-1), disabled: selected === 0, "aria-label": t("back") }, "‹"),
        h("img", { src: image.url960, alt: `${t("blockPicMenu")} ${selected + 1}`, draggable: false }),
        h("button", { class: "pic-zoom-nav right", onClick: () => move(1), disabled: selected === images.length - 1, "aria-label": t("close") }, "›"),
        h("span", { class: "pic-counter" }, t("picMenuCounter", { current: String(selected + 1), total: String(images.length) })),
      ),
    );
  }
  return h(FullView, { title: t("blockPicMenu"), t, onBack }, images.length === 0 ? h("p", null, t("noPicMenu")) : h("div", { class: "pic-list" }, ...images.map((image, index) => h("button", { class: "pic-list-item", key: image.id, onClick: () => setSelected(index) }, h("img", { src: image.url480, loading: "lazy", alt: `${t("blockPicMenu")} ${index + 1}` })))));
}

function LanguageView({ language, setLanguage, t, onBack }: { language: Language; setLanguage: (value: Language) => void; t: (key: string) => string; onBack: () => void }) {
  return h(FullView, { title: t("language"), t, onBack }, h("div", { class: "language-options" },
    ...(["en", "ur"] as const).map((value) => h("button", { class: "language-option", "aria-pressed": language === value, onClick: () => { setLanguage(value); onBack(); } }, t(value === "en" ? "languageEnglish" : "languageRomanUrdu"))),
  ));
}

function PlaceholderView({ title, body, t, onBack }: { title: string; body: string; t: (key: string) => string; onBack: () => void }) {
  return h(FullView, { title, t, onBack }, h("p", { class: "placeholder-copy" }, body));
}

function FullView({ title, children, t, onBack }: { title: string; children?: preact.ComponentChildren; t: (key: string) => string; onBack: () => void }) {
  return h("section", { class: "diner-full-view" }, h("header", { class: "full-view-header" }, h("button", { class: "back-button", type: "button", onClick: onBack, "aria-label": t("back") }, "‹"), h("h1", null, title), h("span", { class: "language-pill in-header", "aria-hidden": "true" }, localStorage.getItem("tapnosh-diner-language") === "ur" ? "RU" : "EN")), h("div", { class: "full-view-content" }, children));
}

function footer(t: (key: string) => string) {
  return h("footer", { class: "diner-footer" }, h("span", null, "◉ ", t("poweredBy")), h("nav", null, h("a", { href: "#privacy" }, t("privacy")), h("a", { href: "#terms" }, t("terms"))));
}

function icon(name: string) {
  const path: Record<string, string> = {
    google_review: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z",
    wifi: "M5 12.5a10 10 0 0 1 14 0M8 15.5a5.7 5.7 0 0 1 8 0M11 18.5a1.4 1.4 0 0 1 2 0M12 21h.01",
    pic_menu: "M4 5h16v14H4zM4 15l4-4 3 3 3-5 6 7",
    phone: "M5 4h4l2 5-3 2a15 15 0 0 0 5 5l2-3 5 2v4c0 1-1 2-2 2A16 16 0 0 1 3 6c0-1 1-2 2-2z",
    message: "M21 11.5a8.5 8.5 0 0 1-9 8.5 9 9 0 0 1-4-.9L3 21l1.9-4.2A8.5 8.5 0 1 1 21 11.5z",
    map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
    menu: "M4 7h16M4 12h16M4 17h16",
    deals: "M20 12l-8 8-9-9V3h8zM7 7h.01",
    find_your_taste: "M12 3a9 9 0 1 0 9 9M12 3v9l6 6M17 3h4v4",
    daily_spin: "M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4",
    daily_challenge: "M9 18h6M10 22h4M8 14a6 6 0 1 1 8 0c-1 1-2 2-2 4h-4c0-2-1-3-2-4z",
    table_trivia: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
    games: "M6 12h4m-2-2v4m7-2h.01M18 10h.01M5 7h14a3 3 0 0 1 3 3v7a2 2 0 0 1-3.5 1.3L16 15H8l-2.5 3.3A2 2 0 0 1 2 17v-7a3 3 0 0 1 3-3z",
    kids_corner: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0",
    testimonials: "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z",
    split_bill: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6",
    payment_details: "M3 6h18v12H3zM3 10h18M7 15h4",
    feedback: "M21 15a4 4 0 0 1-4 4H7l-4 2V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4zM8 9h8M8 13h6",
  };
  const definition = path[name] ?? path["google_review"]!;
  return h("svg", { viewBox: "0 0 24 24", width: 24, height: 24, fill: "none", stroke: "currentColor", "stroke-width": 1.75, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, h("path", { d: definition }));
}

function SocialMark({ platform }: { platform: string }) {
  const marks: Record<string, preact.ComponentChildren> = {
    instagram: [h("rect", { x: 4, y: 4, width: 16, height: 16, rx: 5 }), h("circle", { cx: 12, cy: 12, r: 4 }), h("circle", { cx: 17.5, cy: 6.7, r: 0.8, fill: "currentColor", stroke: "none" })],
    facebook: h("path", { d: "M14 21v-8h3l.5-3H14V8.5c0-1 .4-1.5 1.6-1.5H18V4.2c-.7-.1-1.6-.2-2.7-.2C12.5 4 11 5.6 11 8.4V10H8v3h3v8z" }),
    tiktok: h("path", { d: "M14 4v10.5a3.5 3.5 0 1 1-3-3.46M14 4c.8 2.4 2.3 3.8 5 4v3c-2-.1-3.7-.8-5-2" }),
    whatsapp: h("path", { d: "M20 11.7a8 8 0 0 1-11.7 7L4 20l1.3-4.1A8 8 0 1 1 20 11.7zM9 8.5c.3 2.2 2.7 4.8 5.1 5.4l1.2-1.1 1.9.9c.2.1.3.3.2.5-.4 1.2-1.4 1.8-2.6 1.7-3.4-.4-6.8-3.8-7.1-7.1-.1-1.1.6-2.2 1.7-2.5.2-.1.4 0 .5.2l.9 1.9z" }),
    youtube: [h("rect", { x: 3, y: 5, width: 18, height: 14, rx: 4 }), h("path", { d: "m10 9 5 3-5 3z", fill: "currentColor", stroke: "none" })],
    website: [h("circle", { cx: 12, cy: 12, r: 9 }), h("path", { d: "M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" })],
  };
  return h("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 1.7, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, marks[platform] ?? marks.website);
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

async function persistDeviceToken(token: string) {
  localStorage.setItem("tapnosh-device-token", token);
  await new Promise<void>((resolve) => {
    const databaseRequest = indexedDB.open("tapnosh-device", 1);
    databaseRequest.onupgradeneeded = () => databaseRequest.result.createObjectStore("tokens");
    databaseRequest.onsuccess = () => {
      const transaction = databaseRequest.result.transaction("tokens", "readwrite");
      transaction.objectStore("tokens").put(token, "device");
      transaction.oncomplete = () => { databaseRequest.result.close(); resolve(); };
      transaction.onerror = () => { databaseRequest.result.close(); resolve(); };
    };
    databaseRequest.onerror = () => resolve();
  });
}

async function loadStoredDeviceToken(): Promise<string | null> {
  const local = localStorage.getItem("tapnosh-device-token");
  if (local !== null) return local;
  return new Promise((resolve) => {
    const databaseRequest = indexedDB.open("tapnosh-device", 1);
    databaseRequest.onupgradeneeded = () => databaseRequest.result.createObjectStore("tokens");
    databaseRequest.onsuccess = () => {
      const database = databaseRequest.result;
      if (!database.objectStoreNames.contains("tokens")) { database.close(); resolve(null); return; }
      const transaction = database.transaction("tokens", "readonly");
      const tokenRequest = transaction.objectStore("tokens").get("device");
      tokenRequest.onsuccess = () => {
        const token = typeof tokenRequest.result === "string" ? tokenRequest.result : null;
        if (token !== null) localStorage.setItem("tapnosh-device-token", token);
        database.close(); resolve(token);
      };
      tokenRequest.onerror = () => { database.close(); resolve(null); };
    };
    databaseRequest.onerror = () => resolve(null);
  });
}

async function copyText(value: string) {
  try { await navigator.clipboard.writeText(value); }
  catch {
    const area = document.createElement("textarea"); area.value = value; area.style.position = "fixed"; area.style.opacity = "0";
    document.body.appendChild(area); area.select(); document.execCommand("copy"); area.remove();
  }
}

render(h(App, null), root);
