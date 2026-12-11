import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { dictionaries, type Language, type TranslationKey } from "../shared/i18n";
import "../shared/styles.css";
import "./landing.css";

function LandingPage() {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      return localStorage.getItem("tapnosh-language") === "ur" ? "ur" : "en";
    } catch {
      return "en";
    }
  });
  const t = (key: TranslationKey) => dictionaries[language][key];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t("landingDocumentTitle");
    const description = document.querySelector('meta[name="description"]');
    description?.setAttribute("content", t("landingDocumentDescription"));
    try {
      localStorage.setItem("tapnosh-language", language);
    } catch {
      // The page works without saved preferences.
    }
  }, [language]);

  return (
    <div class="landing-shell">
      <header class="landing-header">
        <a class="landing-brand" href="/" aria-label={t("landingBrandHome")}>
          <img src="/landing/brand/tapnosh-logo.svg" alt="Tapnosh" />
        </a>
        <nav class="landing-nav" aria-label={t("landingNavigation")}>
          <a href="#how-it-works">{t("landingHowItWorks")}</a>
          <a href="#features">{t("landingFeatures")}</a>
          <a href="#packs">{t("landingPacks")}</a>
        </nav>
        <div class="landing-header-actions">
          <button class="landing-language" type="button" onClick={() => setLanguage(language === "en" ? "ur" : "en")} aria-label={t("language")}>
            {language === "en" ? "RU" : "EN"}
          </button>
          <a class="landing-login" href="/panel">{t("landingPanelSignIn")}</a>
        </div>
      </header>

      <main>
        <section class="landing-hero">
          <div class="landing-hero-copy">
            <p class="landing-kicker">{t("landingKicker")}</p>
            <h1>{t("landingHeadline")}</h1>
            <p class="landing-lede">{t("landingIntro")}</p>
            <div class="landing-hero-actions">
              <a class="landing-button landing-button-primary" href="/panel">{t("landingPanelSignIn")}</a>
              <a class="landing-text-link" href="#how-it-works">{t("landingSeeHow")}</a>
            </div>
            <p class="landing-hero-note">{t("landingNfcQrNote")}</p>
          </div>
          <div class="landing-scene" role="img" aria-label={t("landingPreviewAlt")}>
            <div class="landing-table-card">
              <img src="/landing/brand/tapnosh-icon.svg" alt="" />
              <span>{t("landingTapCard")}</span>
              <strong>Tapnosh</strong>
            </div>
            <div class="landing-phone" aria-hidden="true">
              <div class="landing-phone-camera"></div>
              <div class="landing-phone-screen">
                <div class="landing-preview-cover"><span class="landing-preview-mark">T</span></div>
                <div class="landing-preview-content">
                  <p class="landing-preview-name">{t("landingYourRestaurant")}</p>
                  <p class="landing-preview-subtitle">{t("landingRestaurantPage")}</p>
                  <div class="landing-preview-block landing-preview-menu"><span class="landing-preview-icon"><LandingIcon kind="menu" /></span><span>{t("landingMenu")}</span><b aria-hidden="true">›</b></div>
                  <div class="landing-preview-block"><span class="landing-preview-icon"><LandingIcon kind="wifi" /></span><span>{t("landingWifi")}</span><b aria-hidden="true">›</b></div>
                  <div class="landing-preview-block"><span class="landing-preview-icon"><LandingIcon kind="games" /></span><span>{t("landingGames")}</span><b aria-hidden="true">›</b></div>
                  <p class="landing-preview-footer">{t("landingPoweredBy")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="landing-how" id="how-it-works">
          <div class="landing-section-intro">
            <h2>{t("landingHowTitle")}</h2>
            <p>{t("landingHowIntro")}</p>
          </div>
          <div class="landing-steps">
            <article class="landing-step">
              <span class="landing-step-mark" aria-hidden="true">01</span>
              <h3>{t("landingStepOneTitle")}</h3>
              <p>{t("landingStepOneBody")}</p>
            </article>
            <article class="landing-step">
              <span class="landing-step-mark" aria-hidden="true">02</span>
              <h3>{t("landingStepTwoTitle")}</h3>
              <p>{t("landingStepTwoBody")}</p>
            </article>
            <article class="landing-step">
              <span class="landing-step-mark" aria-hidden="true">03</span>
              <h3>{t("landingStepThreeTitle")}</h3>
              <p>{t("landingStepThreeBody")}</p>
            </article>
          </div>
        </section>

        <section class="landing-features" id="features">
          <div class="landing-section-intro">
            <h2>{t("landingFeaturesTitle")}</h2>
            <p>{t("landingFeaturesIntro")}</p>
          </div>
          <div class="landing-feature-list">
            <article class="landing-feature-row">
              <span class="landing-feature-glyph"><LandingIcon kind="menu" /></span>
              <div><h3>{t("landingFeatureMenuTitle")}</h3><p>{t("landingFeatureMenuBody")}</p></div>
            </article>
            <article class="landing-feature-row">
              <span class="landing-feature-glyph"><LandingIcon kind="details" /></span>
              <div><h3>{t("landingFeatureDetailsTitle")}</h3><p>{t("landingFeatureDetailsBody")}</p></div>
            </article>
            <article class="landing-feature-row">
              <span class="landing-feature-glyph"><LandingIcon kind="games" /></span>
              <div><h3>{t("landingFeatureExtrasTitle")}</h3><p>{t("landingFeatureExtrasBody")}</p></div>
            </article>
          </div>
        </section>

        <section class="landing-packs" id="packs">
          <div class="landing-section-intro">
            <h2>{t("landingPacksTitle")}</h2>
            <p>{t("landingPacksIntro")}</p>
          </div>
          <div class="landing-pack-grid">
            <article class="landing-pack">
              <h3>{t("basicPack")}</h3>
              <p>{t("landingBasicPackBody")}</p>
            </article>
            <article class="landing-pack landing-pack-featured">
              <h3>{t("premiumPack")}</h3>
              <p>{t("landingPremiumPackBody")}</p>
            </article>
            <article class="landing-pack">
              <h3>{t("advancedPack")}</h3>
              <p>{t("landingAdvancedPackBody")}</p>
            </article>
          </div>
        </section>

        <section class="landing-close">
          <div>
            <h2>{t("landingCloseTitle")}</h2>
            <p>{t("landingCloseBody")}</p>
          </div>
          <a class="landing-button landing-button-primary" href="/panel">{t("landingPanelSignIn")}</a>
        </section>
      </main>

      <footer class="landing-footer">
        <span>{t("landingCopyright")}</span>
        <nav aria-label={t("landingFooterNavigation")}>
          <a href="/privacy">{t("privacy")}</a>
          <a href="/terms">{t("terms")}</a>
        </nav>
      </footer>
    </div>
  );
}

function LandingIcon({ kind }: { kind: "menu" | "wifi" | "games" | "details" }) {
  const shared = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.75, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": true } as const;
  if (kind === "menu") return <svg {...shared}><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
  if (kind === "wifi") return <svg {...shared}><path d="M5 9a11 11 0 0 1 14 0M8 12a6.5 6.5 0 0 1 8 0M11 15a2 2 0 0 1 2 0" /><circle cx="12" cy="18" r=".7" fill="currentColor" /></svg>;
  if (kind === "games") return <svg {...shared}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M8 10v4M6 12h4M16.5 11h.01M18.5 13h.01" /></svg>;
  return <svg {...shared}><path d="M4 20V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v15M4 20h16M8 7h2M14 7h2M8 11h2M14 11h2M10 20v-4h4v4" /></svg>;
}

render(<LandingPage />, document.getElementById("root")!);
