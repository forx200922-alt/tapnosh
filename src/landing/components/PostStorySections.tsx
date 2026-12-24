import type { LandingContent, LandingSectionKey } from "../../shared/schemas/landing";
import { LandingIcon, WhatsappIcon } from "./Icons";
import { FeatureArt } from "./FeatureArt";
import restaurantTable from "../restaurant-table.jpg";

interface PostStorySectionsProps {
  content: LandingContent;
  onCtaTap: (cta: "whatsapp" | "trial") => void;
}

export function PostStorySections({ content, onCtaTap }: PostStorySectionsProps) {
  const renderSection = (key: LandingSectionKey) => {
    switch (key) {
      case "howItWorks": {
        if (!content.howItWorks.enabled) return null;
        return (
          <section key={key} class="lp-section lp-section-white" id="how-it-works">
            <div class="lp-container">
              <div class="lp-how-intro">
                <div class="lp-section-head">
                  <h2>{content.howItWorks.title}</h2>
                  <p>{content.howItWorks.subtitle}</p>
                </div>
                <img class="lp-how-photo" src={restaurantTable} alt="" width="640" height="320" loading="lazy" decoding="async" />
              </div>
              <div class="lp-steps-grid">
                {content.howItWorks.steps.map((step) => (
                  <article key={step.number} class="lp-step-card">
                    <div class="lp-step-top">
                      <span class="lp-step-num">{step.number}</span>
                      <span class="lp-icon-badge">
                        <LandingIcon kind={step.icon} size={22} />
                      </span>
                    </div>
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case "features": {
        if (!content.features.enabled) return null;
        return (
          <section key={key} class="lp-section lp-section-cream" id="features">
            <div class="lp-container">
              <div class="lp-section-head">
                <h2>{content.features.title}</h2>
                <p>{content.features.subtitle}</p>
              </div>
              <div class="lp-features-grid">
                {content.features.items.map((item) => (
                  <article key={item.id} class="lp-feature-card">
                    <FeatureArt kind={item.icon} />
                    <div class="lp-feature-copy">
                      <h3>{item.title}</h3>
                      <p>{item.benefit}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case "whyLoveIt": {
        if (!content.whyLoveIt.enabled) return null;
        return (
          <section key={key} class="lp-section lp-section-navy" id="why-restaurants-love-it">
            <div class="lp-container">
              <div class="lp-section-head lp-section-head-dark">
                <h2>{content.whyLoveIt.title}</h2>
                <p>{content.whyLoveIt.subtitle}</p>
              </div>
              <div class="lp-why-grid">
                {content.whyLoveIt.items.map((item) => (
                  <article key={item.id} class="lp-why-card">
                    <span class="lp-icon-badge lp-icon-badge-dark">
                      <LandingIcon kind={item.icon} size={22} />
                    </span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case "getStarted": {
        if (!content.getStarted.enabled) return null;
        return (
          <section key={key} class="lp-section lp-section-white" id="get-started">
            <div class="lp-container">
              <div class="lp-get-started-card">
                <div class="lp-get-started-copy">
                  <h2>{content.getStarted.title}</h2>
                  <p>{content.getStarted.subtitle}</p>
                  <p class="lp-get-started-note">{content.getStarted.note}</p>
                </div>
                <div class="lp-cta-group">
                  <a
                    class="lp-btn lp-btn-primary"
                    href={content.contact.trialWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onCtaTap("trial")}
                  >
                    {content.getStarted.primaryCtaLabel}
                  </a>
                  <a
                    class="lp-btn lp-btn-secondary"
                    href={content.contact.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onCtaTap("whatsapp")}
                  >
                    <WhatsappIcon size={18} />
                    <span>{content.getStarted.secondaryCtaLabel}</span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        );
      }

      case "faq": {
        if (!content.faq.enabled) return null;
        return (
          <section key={key} class="lp-section lp-section-cream" id="faq">
            <div class="lp-container lp-container-narrow">
              <div class="lp-section-head">
                <h2>{content.faq.title}</h2>
                <p>{content.faq.subtitle}</p>
              </div>
              <div class="lp-faq-list">
                {content.faq.items.map((item) => (
                  <details key={item.id} class="lp-faq-item">
                    <summary>{item.question}</summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case "finalCta": {
        if (!content.finalCta.enabled) return null;
        return (
          <section key={key} class="lp-section lp-section-gold" id="contact">
            <div class="lp-container lp-final-cta">
              <div>
                <h2>{content.finalCta.title}</h2>
                <p>{content.finalCta.subtitle}</p>
              </div>
              <div class="lp-cta-group">
                <a
                  class="lp-btn lp-btn-navy"
                  href={content.contact.trialWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onCtaTap("trial")}
                >
                  {content.finalCta.primaryCtaLabel}
                </a>
                <a
                  class="lp-btn lp-btn-outline-navy"
                  href={content.contact.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onCtaTap("whatsapp")}
                >
                  <WhatsappIcon size={18} />
                  <span>{content.finalCta.secondaryCtaLabel}</span>
                </a>
              </div>
            </div>
          </section>
        );
      }
    }
  };

  return <>{content.sectionOrder.map(renderSection)}</>;
}
