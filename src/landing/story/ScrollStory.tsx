import { useEffect, useRef, useState } from "preact/hooks";
import type { LandingContent } from "../../shared/schemas/landing";
import { DemoPhone } from "../components/DemoPhone";
import { WhatsappIcon } from "../components/Icons";
import { TableProp } from "../components/TableProp";
import { TapnoshCard } from "../components/TapnoshCard";

interface ScrollStoryProps {
  content: LandingContent;
  onCtaTap: (cta: "whatsapp" | "trial") => void;
}

export function ScrollStory({ content, onCtaTap }: ScrollStoryProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);

    // Detect low-end devices to disable expensive blur/shadow layers.
    const lowCores = typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 4;
    const saveData = Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
    if (lowCores || saveData) {
      document.documentElement.classList.add("lp-low-end");
    }

    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([gsapMod, stMod]) => {
      if (cancelled || !rootRef.current) return;
      const gsap = gsapMod.gsap;
      const ScrollTrigger = stMod.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);

      const ctx = gsap.context(() => {
        const stage = rootRef.current!;
        const heroCopy = stage.querySelector("[data-story-hero-copy]");
        const cardWrap = stage.querySelector("[data-story-card-wrap]");
        const card3d = stage.querySelector("[data-story-card]");
        const table = stage.querySelector("[data-story-table]");
        const phone = stage.querySelector("[data-story-phone]");
        const ripples = stage.querySelectorAll(".nfc-tap-ripple");
        const demoBtns = stage.querySelectorAll("[data-demo-btn]");
        const caption = stage.querySelector("[data-story-caption]");
        const bg = stage.querySelector("[data-story-bg]");

        gsap.set(table, { opacity: 0, y: 80, scale: 0.92 });
        gsap.set(phone, { opacity: 0, x: 140, y: 20, scale: 0.9 });
        gsap.set(demoBtns, { opacity: 0, y: 12 });
        gsap.set(caption, { opacity: 0, y: 12 });

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: stage,
            start: "top top",
            end: "+=3200",
            scrub: 0.8,
            pin: true,
            anticipatePin: 1,
          },
        });

        // Keep the branded card visible at rest and rotate it during the story.
        tl.to(heroCopy, { opacity: 0, y: -32, duration: 0.6 }, 0)
          .to(cardWrap, { xPercent: 0, y: -12, scale: 1.06, duration: 0.9 }, 0.1)
          .to(card3d, { rotateY: 540, duration: 1.1, ease: "power2.inOut" }, 0.1)
          .to(caption, { opacity: 1, y: 0, duration: 0.5 }, 0.5);

        // Scene 3: Warm restaurant ambience + table appears + card drops onto table
        tl.to(bg, { backgroundColor: "#231b15", duration: 0.9 }, 1.2)
          .to(table, { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: "power2.out" }, 1.2)
          .to(
            cardWrap,
            { rotateX: 44, rotateZ: -6, y: 42, scale: 0.86, duration: 0.9, ease: "bounce.out" },
            1.4,
          );

        // Scene 4: Phone slides in, hovers and taps card -> ripples emanate
        tl.to(phone, { opacity: 1, x: 0, y: -16, scale: 0.96, duration: 0.9, ease: "power2.out" }, 2.3)
          .to(phone, { y: 4, scale: 0.94, duration: 0.35, ease: "power1.inOut" }, 3.1)
          .fromTo(
            ripples,
            { scale: 0.6, opacity: 0.95 },
            { scale: 2.6, opacity: 0, stagger: 0.14, duration: 0.8, ease: "power2.out" },
            3.25,
          );

        // Scene 5: Phone centres and feature buttons animate in one by one
        tl.to(phone, { x: 0, y: 0, scale: 1, duration: 0.7, ease: "power2.out" }, 3.7)
          .to(cardWrap, { opacity: 0.35, duration: 0.5 }, 3.7)
          .to(demoBtns, { opacity: 1, y: 0, stagger: 0.16, duration: 0.45, ease: "power2.out" }, 4.0);
      }, rootRef);

      cleanup = () => ctx.revert();
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [reducedMotion]);

  const handleCardPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || reducedMotion) return;
    const el = event.currentTarget as HTMLElement;
    const bounds = el.getBoundingClientRect();
    const tiltX = ((event.clientY - bounds.top) / bounds.height - 0.5) * -10;
    const tiltY = ((event.clientX - bounds.left) / bounds.width - 0.5) * 12;
    el.style.setProperty("--tilt-x", `${tiltX.toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${tiltY.toFixed(2)}deg`);
  };

  const handleCardPointerLeave = (event: PointerEvent) => {
    const el = event.currentTarget as HTMLElement;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
  };

  if (reducedMotion) {
    return (
      <>
        <section class="lp-hero" aria-labelledby="hero-heading">
          <div class="lp-container lp-hero-grid">
            <div class="lp-hero-copy">
              <p class="lp-kicker">{content.hero.kicker}</p>
              <h1 id="hero-heading">{content.hero.headline}</h1>
              <p class="lp-subheadline">{content.hero.subheadline}</p>
              <div class="lp-cta-group">
                <a
                  class="lp-btn lp-btn-primary"
                  href={content.contact.trialWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onCtaTap("trial")}
                >
                  {content.hero.primaryCtaLabel}
                </a>
                <a
                  class="lp-btn lp-btn-ghost-light"
                  href={content.contact.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onCtaTap("whatsapp")}
                >
                  <WhatsappIcon size={18} />
                  <span>{content.hero.secondaryCtaLabel}</span>
                </a>
              </div>
            </div>
            <div class="lp-hero-stage" aria-label="Branded NFC card">
              <TapnoshCard tagline={content.hero.cardTagline} tableLabel={content.hero.cardTableLabel} mode="branded" />
            </div>
          </div>
        </section>

        <section class="lp-story-static" aria-label="How the Tapnosh card works on your table">
          <div class="lp-container lp-story-static-grid">
            <article class="lp-story-panel">
              <div class="lp-story-panel-copy">
                <span class="lp-story-badge">01 · Your Table Card</span>
                <h2>Custom branded in navy & gold</h2>
                <p>Each PVC card carries your table number, a tap zone, and a QR backup — ready for every guest.</p>
              </div>
              <div class="lp-story-panel-visual">
                <TapnoshCard tagline={content.hero.cardTagline} tableLabel={content.hero.cardTableLabel} mode="branded" />
              </div>
            </article>

            <article class="lp-story-panel lp-story-panel-warm">
              <div class="lp-story-panel-copy">
                <span class="lp-story-badge">02 · On The Table</span>
                <h2>Built to sit right beside the menu</h2>
                <p>Durable, wipe-clean, and unmistakable on wood, marble, or glass tables.</p>
              </div>
              <div class="lp-story-panel-visual lp-story-table-stage">
                <TableProp />
                <div class="lp-table-card-overlay">
                  <TapnoshCard tagline={content.hero.cardTagline} tableLabel={content.hero.cardTableLabel} mode="branded" />
                </div>
              </div>
            </article>

            <article class="lp-story-panel">
              <div class="lp-story-panel-copy">
                <span class="lp-story-badge">03 · Instant Tap</span>
                <h2>One tap opens your live restaurant page</h2>
                <p>No app download. Guests tap their phone and your menu, Google reviews, Wi-Fi, and games appear in crisp HTML.</p>
              </div>
              <div class="lp-story-panel-visual">
                <DemoPhone
                  restaurantName={content.hero.demoRestaurantName}
                  tagline={content.hero.demoRestaurantTagline}
                  buttons={content.hero.demoButtons}
                  coverKey={content.hero.demoCoverKey}
                  logoKey={content.hero.demoLogoKey}
                />
              </div>
            </article>
          </div>
        </section>
      </>
    );
  }

  return (
    <section class="story-pinned-section" ref={rootRef} aria-labelledby="hero-heading">
      <div class="story-bg" data-story-bg />
      <div class="lp-container story-stage-grid">
        <div class="lp-hero-copy story-hero-copy" data-story-hero-copy>
          <p class="lp-kicker">{content.hero.kicker}</p>
          <h1 id="hero-heading">{content.hero.headline}</h1>
          <p class="lp-subheadline">{content.hero.subheadline}</p>

          <div class="lp-cta-group">
            <a
              class="lp-btn lp-btn-primary"
              href={content.contact.trialWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onCtaTap("trial")}
            >
              {content.hero.primaryCtaLabel}
            </a>
            <a
              class="lp-btn lp-btn-ghost-light"
              href={content.contact.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onCtaTap("whatsapp")}
            >
              <WhatsappIcon size={18} />
              <span>{content.hero.secondaryCtaLabel}</span>
            </a>
          </div>
        </div>

        <div
          class="story-visual-stage"
          onPointerMove={handleCardPointerMove}
          onPointerLeave={handleCardPointerLeave}
        >
          <TableProp />
          <div class="story-card-wrap lp-card-float" data-story-card-wrap>
            <TapnoshCard tagline={content.hero.cardTagline} tableLabel={content.hero.cardTableLabel} mode="flip" />
          </div>
          <div class="story-phone-wrap">
            <DemoPhone
              restaurantName={content.hero.demoRestaurantName}
              tagline={content.hero.demoRestaurantTagline}
              buttons={content.hero.demoButtons}
              coverKey={content.hero.demoCoverKey}
              logoKey={content.hero.demoLogoKey}
            />
          </div>
          <p class="story-scroll-caption" data-story-caption>
            Scroll to see one tap in action
          </p>
        </div>
      </div>
    </section>
  );
}
