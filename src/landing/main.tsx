import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { z } from "zod";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import { DEFAULT_LANDING_CONTENT } from "../shared/landing-defaults";
import { LandingContentSchema, type LandingContent } from "../shared/schemas/landing";
import { WhatsappIcon } from "./components/Icons";
import { PostStorySections } from "./components/PostStorySections";
import { ScrollStory } from "./story/ScrollStory";
import { useReveal } from "../shared/use-reveal";
import "../shared/styles.css";
import "./landing.css";

const LandingApiResponseSchema = z.strictObject({
  data: LandingContentSchema,
});

function trackCtaTap(cta: "whatsapp" | "trial") {
  try {
    const payload = JSON.stringify({ cta });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/public/landing/cta", new Blob([payload], { type: "application/json" }));
      return;
    }
    void fetch("/api/public/landing/cta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Never block navigation if analytics fails.
  }
}

function LandingPage() {
  const [content, setContent] = useState<LandingContent>(DEFAULT_LANDING_CONTENT);
  useReveal(".lp-section .lp-step-card, .lp-section .lp-feature-card, .lp-section .lp-why-card, .lp-section-head", content);

  useEffect(() => {
    let active = true;
    void fetch("/api/public/landing")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: unknown) => {
        if (!active || json === null) return;
        const parsed = LandingApiResponseSchema.safeParse(json);
        if (parsed.success) {
          setContent(parsed.data.data);
        }
      })
      .catch(() => {
        // Keep seeded defaults on network failure.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.title = content.seo.title;
    const desc = document.querySelector('meta[name="description"]');
    desc?.setAttribute("content", content.seo.description);
  }, [content.seo.title, content.seo.description]);

  return (
    <div class="lp-shell">
      <a class="lp-skip-link" href="#main-content">
        Skip to content
      </a>

      <header class="lp-header">
        <div class="lp-container lp-header-inner">
          <a class="lp-brand" href="/" aria-label="Tapnosh home">
            <img src="/landing/brand/tapnosh-logo-reversed.svg" alt="Tapnosh" width="136" height="48" />
          </a>

          <nav class="lp-nav" aria-label="Main navigation">
            {content.howItWorks.enabled && <a href="#how-it-works">How it works</a>}
            {content.features.enabled && <a href="#features">Features</a>}
            {content.faq.enabled && <a href="#faq">FAQ</a>}
          </nav>

          <a
            class="lp-btn lp-btn-primary lp-header-cta"
            href={content.contact.trialWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackCtaTap("trial")}
          >
            {content.hero.primaryCtaLabel}
          </a>
        </div>
      </header>

      <main id="main-content">
        <ScrollStory content={content} onCtaTap={trackCtaTap} />

        <PostStorySections content={content} onCtaTap={trackCtaTap} />
      </main>

      <div class="lp-sticky-bar" role="region" aria-label="Quick contact">
        <a
          class="lp-btn lp-btn-primary lp-sticky-primary"
          href={content.contact.trialWhatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackCtaTap("trial")}
        >
          {content.contact.stickyCtaLabel}
        </a>
        <a
          class="lp-btn lp-btn-secondary lp-sticky-whatsapp"
          href={content.contact.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackCtaTap("whatsapp")}
        >
          <WhatsappIcon size={18} />
          <span>{content.contact.stickyWhatsappLabel}</span>
        </a>
      </div>

      <footer class="lp-footer">
        <div class="lp-container lp-footer-inner">
          <div class="lp-footer-left">
            <img src="/landing/brand/tapnosh-logo.svg" alt="Tapnosh" width="108" height="38" />
            <span>{content.footer.copyrightText}</span>
            <span class="lp-footer-dot" aria-hidden="true">·</span>
            <span>
              {content.footer.poweredByPrefix}{" "}
              <a
                href={content.footer.craftivanceUrl}
                target="_blank"
                rel="noopener"
                class="lp-craftivance-link"
              >
                {content.footer.craftivanceLabel}
              </a>
            </span>
          </div>
          <nav class="lp-footer-links" aria-label="Legal">
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

render(<LandingPage />, document.getElementById("root")!);
