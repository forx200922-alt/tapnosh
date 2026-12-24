/** @jsxImportSource react */
import { useEffect, useRef, useState } from "react";
import type { TranslationKey } from "../shared/i18n";
import { DEFAULT_LANDING_CONTENT } from "../shared/landing-defaults";
import {
  LANDING_ICON_KEYS,
  LandingContentSchema,
  type LandingContent,
  type LandingIconKey,
  type LandingSectionKey,
} from "../shared/schemas/landing";

interface LandingEditorProps {
  setMessage: (msg: string) => void;
  t: (key: TranslationKey) => string;
}

const SECTION_LABELS: Record<LandingSectionKey, TranslationKey> = {
  howItWorks: "landingHow", features: "adminLandingFeaturesLabel", whyLoveIt: "landingWhy",
  getStarted: "landingGetStarted", faq: "landingFaq", finalCta: "landingFinalCta",
};
const RESET_LABELS: Record<string, TranslationKey> = {
  sectionOrder: "landingOrder", hero: "landingHero", contact: "landingContact", howItWorks: "landingHow",
  features: "adminLandingFeaturesLabel", whyLoveIt: "landingWhy", getStarted: "landingGetStarted",
  faq: "landingFaq", finalCta: "landingFinalCta", footer: "landingFooter", seo: "landingSeo",
};

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = (await response.json()) as { data?: T; error?: { message?: string } };
  if (!response.ok || body.data === undefined) {
    throw new Error(body.error?.message ?? "Request failed");
  }
  return body.data;
}

export function LandingEditor({ setMessage, t }: LandingEditorProps) {
  const [draft, setDraft] = useState<LandingContent>(DEFAULT_LANDING_CONTENT);
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!previewOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = previewRef.current;
    dialog?.querySelector<HTMLButtonElement>(".landing-preview-close")?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewOpen(false);
      if (event.key !== "Tab" || !dialog) return;
      const controls = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled)")];
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first && last) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => { window.removeEventListener("keydown", closeOnEscape); previous?.focus(); };
  }, [previewOpen]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState<"demoCover" | "demoLogo" | null>(null);

  useEffect(() => {
    void apiJson<LandingContent>("/api/admin/landing")
      .then((data) => setDraft(data))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load landing content"))
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setError("");
    const parsed = LandingContentSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the fields.");
      return;
    }
    setSaving(true);
    try {
      const saved = await apiJson<LandingContent>("/api/admin/landing", {
        method: "PUT",
        body: JSON.stringify(parsed.data),
      });
      setDraft(saved);
      setMessage("Landing page saved and edge cache purged.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const resetSection = async (section: string) => {
    const labelKey = RESET_LABELS[section];
    const confirmation = section === "all" ? t("resetAllConfirm") : t("resetSectionConfirmNamed").replace("{section}", labelKey ? t(labelKey) : section);
    if (!window.confirm(confirmation)) return;
    setError("");
    setSaving(true);
    try {
      const updated = await apiJson<LandingContent>("/api/admin/landing/reset", {
        method: "POST",
        body: JSON.stringify({ section }),
      });
      setDraft(updated);
      setMessage(`Reset "${section}" to default.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (kind: "demoCover" | "demoLogo", file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    setError("");
    try {
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      const response = await fetch("/api/admin/landing/upload", {
        method: "POST",
        credentials: "include",
        body: form,
      });
      const body = (await response.json()) as { data?: { key: string }; error?: { message?: string } };
      if (!response.ok || !body.data) {
        throw new Error(body.error?.message ?? "Upload failed");
      }
      setDraft((prev) => ({
        ...prev,
        hero: {
          ...prev.hero,
          demoCoverKey: kind === "demoCover" ? body.data!.key : prev.hero.demoCoverKey,
          demoLogoKey: kind === "demoLogo" ? body.data!.key : prev.hero.demoLogoKey,
        },
      }));
      setMessage("Demo image uploaded. Click Save to publish.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.sectionOrder.length) return;
    const next = [...draft.sectionOrder];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    setDraft((prev) => ({ ...prev, sectionOrder: next }));
  };

  if (loading) {
    return <p role="status">{t("loading")}</p>;
  }

  return (
    <div className={`website-editor landing-editor${previewOpen ? " is-preview-open" : ""}`}>
      <div className="space-y-6">
        <div className="admin-card landing-editor-toolbar">
          <div>
            <h2 className="font-bold text-lg">{t("landingContent")}</h2>
            <p className="text-sm text-[var(--ink-muted)]">
              {t("landingContentHint")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="admin-secondary landing-preview-trigger" onClick={() => setPreviewOpen(true)}>{t("preview")}</button>
            <button type="button" className="admin-secondary" disabled={saving} onClick={() => void resetSection("all")}>
              {t("landingResetAll")}
            </button>
            <button type="button" className="admin-primary" disabled={saving} onClick={() => void save()}>
              {saving ? t("loading") : t("saveChanges")}
            </button>
          </div>
        </div>

        {error && (
          <p className="admin-card text-[var(--danger)] font-semibold" role="alert">
            {error}
          </p>
        )}

        {/* Section Order & Toggles */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingOrder")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("sectionOrder")}>
              {t("landingResetSection")}
            </button>
          </div>
          <ul className="space-y-2">
            {draft.sectionOrder.map((key, idx) => {
              const enabled = draft[key].enabled;
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 p-2 border border-[var(--line)] rounded-lg">
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], enabled: e.currentTarget.checked },
                        }))
                      }
                    />
                    <span>{t(SECTION_LABELS[key])}</span>
                  </label>
                  <div className="flex gap-1">
                    <button type="button" className="admin-secondary" disabled={idx === 0} onClick={() => moveSection(idx, -1)}>
                      {t("moveUp")}
                    </button>
                    <button
                      type="button"
                      className="admin-secondary"
                      disabled={idx === draft.sectionOrder.length - 1}
                      onClick={() => moveSection(idx, 1)}
                    >
                      {t("moveDown")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Hero & Demo Phone */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingHero")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("hero")}>
              {t("landingResetSection")}
            </button>
          </div>
          <label className="admin-field">
            <span>{t("adminLandingKickerLabel")}</span>
            <input
              className="admin-input"
              value={draft.hero.kicker}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, kicker: e.currentTarget.value } })}
            />
          </label>
          <label className="admin-field">
            <span>{t("adminLandingHeadlineLabel")}</span>
            <input
              className="admin-input"
              value={draft.hero.headline}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headline: e.currentTarget.value } })}
            />
          </label>
          <label className="admin-field">
            <span>{t("landingSubheadline")}</span>
            <textarea
              className="admin-input"
              rows={2}
              value={draft.hero.subheadline}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, subheadline: e.currentTarget.value } })}
            />
          </label>
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>{t("landingPrimaryCta")}</span>
              <input
                className="admin-input"
                value={draft.hero.primaryCtaLabel}
                onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, primaryCtaLabel: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingSecondaryCta")}</span>
              <input
                className="admin-input"
                value={draft.hero.secondaryCtaLabel}
                onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, secondaryCtaLabel: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingCardTagline")}</span>
              <input
                className="admin-input"
                value={draft.hero.cardTagline}
                onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, cardTagline: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingCardTable")}</span>
              <input
                className="admin-input"
                value={draft.hero.cardTableLabel}
                onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, cardTableLabel: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingDemoName")}</span>
              <input
                className="admin-input"
                value={draft.hero.demoRestaurantName}
                onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, demoRestaurantName: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingDemoTagline")}</span>
              <input
                className="admin-input"
                value={draft.hero.demoRestaurantTagline}
                onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, demoRestaurantTagline: e.currentTarget.value } })}
              />
            </label>
          </div>

          <div className="admin-form-grid">
            <label className="admin-field">
              <span>{t("landingDemoCover")} {uploading === "demoCover" ? t("loading") : ""}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleImageUpload("demoCover", e.currentTarget.files?.[0])}
              />
              <small className="landing-image-status">{draft.hero.demoCoverKey ? t("imageConfigured") : t("imageMissing")}</small>
            </label>
            <label className="admin-field">
              <span>{t("landingDemoLogo")} {uploading === "demoLogo" ? t("loading") : ""}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleImageUpload("demoLogo", e.currentTarget.files?.[0])}
              />
              <small className="landing-image-status">{draft.hero.demoLogoKey ? t("imageConfigured") : t("imageMissing")}</small>
            </label>
          </div>
        </section>

        {/* Contact & WhatsApp */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingContact")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("contact")}>
              {t("landingResetSection")}
            </button>
          </div>
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>{t("landingWhatsappNumber")}</span>
              <input
                className="admin-input"
                value={draft.contact.whatsappNumber}
                onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, whatsappNumber: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingWhatsappUrl")}</span>
              <input
                className="admin-input"
                value={draft.contact.whatsappUrl}
                onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, whatsappUrl: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingTrialUrl")}</span>
              <input
                className="admin-input"
                value={draft.contact.trialWhatsappUrl}
                onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, trialWhatsappUrl: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingStickyCta")}</span>
              <input
                className="admin-input"
                value={draft.contact.stickyCtaLabel}
                onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, stickyCtaLabel: e.currentTarget.value } })}
              />
            </label>
          </div>
        </section>

        {/* How It Works */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingHow")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("howItWorks")}>
              {t("landingResetSection")}
            </button>
          </div>
          <label className="admin-field">
            <span>{t("landingTitle")}</span>
            <input
              className="admin-input"
              value={draft.howItWorks.title}
              onChange={(e) => setDraft({ ...draft, howItWorks: { ...draft.howItWorks, title: e.currentTarget.value } })}
            />
          </label>
          <label className="admin-field">
            <span>{t("landingSubtitle")}</span>
            <input
              className="admin-input"
              value={draft.howItWorks.subtitle}
              onChange={(e) => setDraft({ ...draft, howItWorks: { ...draft.howItWorks, subtitle: e.currentTarget.value } })}
            />
          </label>
          {draft.howItWorks.steps.map((step, idx) => (
            <div key={step.number} className="p-3 border border-[var(--line)] rounded-lg space-y-2">
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>{t("landingStepTitle").replace("{number}", String(step.number))}</span>
                  <input
                    className="admin-input"
                    value={step.title}
                    onChange={(e) => {
                      const steps = [...draft.howItWorks.steps];
                      steps[idx] = { ...step, title: e.currentTarget.value };
                      setDraft({ ...draft, howItWorks: { ...draft.howItWorks, steps } });
                    }}
                  />
                </label>
                <label className="admin-field">
                  <span>{t("landingIcon")}</span>
                  <select
                    className="admin-input"
                    value={step.icon}
                    onChange={(e) => {
                      const steps = [...draft.howItWorks.steps];
                      steps[idx] = { ...step, icon: e.currentTarget.value as LandingIconKey };
                      setDraft({ ...draft, howItWorks: { ...draft.howItWorks, steps } });
                    }}
                  >
                    {LANDING_ICON_KEYS.map((icon) => (
                      <option key={icon} value={icon}>
                        {icon}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="admin-field">
                <span>{t("landingDescription")}</span>
                <textarea
                  className="admin-input" rows={3}
                  value={step.description}
                  onChange={(e) => {
                    const steps = [...draft.howItWorks.steps];
                    steps[idx] = { ...step, description: e.currentTarget.value };
                    setDraft({ ...draft, howItWorks: { ...draft.howItWorks, steps } });
                  }}
                />
              </label>
            </div>
          ))}
        </section>

        {/* Features */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("adminLandingFeaturesLabel")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("features")}>
              {t("landingResetSection")}
            </button>
          </div>
          <label className="admin-field">
            <span>{t("landingTitle")}</span>
            <input
              className="admin-input"
              value={draft.features.title}
              onChange={(e) => setDraft({ ...draft, features: { ...draft.features, title: e.currentTarget.value } })}
            />
          </label>
          {draft.features.items.map((item, idx) => (
            <div key={item.id} className="p-3 border border-[var(--line)] rounded-lg space-y-2">
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>{t("landingFeatureTitle")}</span>
                  <input
                    className="admin-input"
                    value={item.title}
                    onChange={(e) => {
                      const items = [...draft.features.items];
                      items[idx] = { ...item, title: e.currentTarget.value };
                      setDraft({ ...draft, features: { ...draft.features, items } });
                    }}
                  />
                </label>
                <label className="admin-field">
                  <span>{t("landingIcon")}</span>
                  <select
                    className="admin-input"
                    value={item.icon}
                    onChange={(e) => {
                      const items = [...draft.features.items];
                      items[idx] = { ...item, icon: e.currentTarget.value as LandingIconKey };
                      setDraft({ ...draft, features: { ...draft.features, items } });
                    }}
                  >
                    {LANDING_ICON_KEYS.map((icon) => (
                      <option key={icon} value={icon}>
                        {icon}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="admin-field">
                <span>{t("landingBenefit")}</span>
                <textarea
                  className="admin-input" rows={3}
                  value={item.benefit}
                  onChange={(e) => {
                    const items = [...draft.features.items];
                    items[idx] = { ...item, benefit: e.currentTarget.value };
                    setDraft({ ...draft, features: { ...draft.features, items } });
                  }}
                />
              </label>
            </div>
          ))}
        </section>

        {/* FAQ */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingFaq")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("faq")}>
              {t("landingResetSection")}
            </button>
          </div>
          {draft.faq.items.map((item, idx) => (
            <div key={item.id} className="p-3 border border-[var(--line)] rounded-lg space-y-2">
              <label className="admin-field">
                <span>{t("landingQuestion")}</span>
                <input
                  className="admin-input"
                  value={item.question}
                  onChange={(e) => {
                    const items = [...draft.faq.items];
                    items[idx] = { ...item, question: e.currentTarget.value };
                    setDraft({ ...draft, faq: { ...draft.faq, items } });
                  }}
                />
              </label>
              <label className="admin-field">
                <span>{t("landingAnswer")}</span>
                <textarea
                  className="admin-input"
                  rows={2}
                  value={item.answer}
                  onChange={(e) => {
                    const items = [...draft.faq.items];
                    items[idx] = { ...item, answer: e.currentTarget.value };
                    setDraft({ ...draft, faq: { ...draft.faq, items } });
                  }}
                />
              </label>
            </div>
          ))}
        </section>

        {/* Footer & Craftivance */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingFooter")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("footer")}>
              {t("landingResetSection")}
            </button>
          </div>
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>{t("adminLandingCopyrightLabel")}</span>
              <input
                className="admin-input"
                value={draft.footer.copyrightText}
                onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, copyrightText: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingPowered")}</span>
              <input
                className="admin-input"
                value={draft.footer.poweredByPrefix}
                onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, poweredByPrefix: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingCraftivanceLabel")}</span>
              <input
                className="admin-input"
                value={draft.footer.craftivanceLabel}
                onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, craftivanceLabel: e.currentTarget.value } })}
              />
            </label>
            <label className="admin-field">
              <span>{t("landingCraftivanceUrl")}</span>
              <input
                className="admin-input"
                value={draft.footer.craftivanceUrl}
                onChange={(e) => setDraft({ ...draft, footer: { ...draft.footer, craftivanceUrl: e.currentTarget.value } })}
              />
            </label>
          </div>
        </section>

        {/* SEO */}
        <section className="admin-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold">{t("landingSeo")}</h3>
            <button type="button" className="admin-secondary" onClick={() => void resetSection("seo")}>
              {t("landingResetSection")}
            </button>
          </div>
          <label className="admin-field">
            <span>{t("landingPageTitle")}</span>
            <input
              className="admin-input"
              value={draft.seo.title}
              onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, title: e.currentTarget.value } })}
            />
          </label>
          <label className="admin-field">
            <span>{t("landingMetaDescription")}</span>
            <textarea
              className="admin-input"
              rows={2}
              value={draft.seo.description}
              onChange={(e) => setDraft({ ...draft, seo: { ...draft.seo, description: e.currentTarget.value } })}
            />
          </label>
        </section>
        <div className="landing-save-footer">
          <button type="button" className="admin-secondary landing-preview-trigger" onClick={() => setPreviewOpen(true)}>{t("preview")}</button>
          <button type="button" className="admin-primary" disabled={saving} onClick={() => void save()}>{saving ? t("loading") : t("saveChanges")}</button>
        </div>
      </div>

      {/* Live Preview Column */}
      {previewOpen && <button className="landing-preview-backdrop" tabIndex={-1} aria-hidden="true" onClick={() => setPreviewOpen(false)} />}
      <aside ref={previewRef} className="website-preview-column landing-preview-column space-y-4" aria-label={t("preview")} role={previewOpen ? "dialog" : undefined} aria-modal={previewOpen ? true : undefined}>
        <div className="admin-card space-y-4">
          <div className="flex items-center justify-between">
            <strong className="landing-preview-title">{t("landingLivePreview")}</strong>
            <button type="button" className="admin-secondary landing-preview-close" onClick={() => setPreviewOpen(false)}>{t("closePreview")}</button>
            <a href="/" target="_blank" rel="noopener noreferrer" className="admin-secondary">
              {t("landingOpenLive")}
            </a>
          </div>

          <div className="rounded-xl p-4 text-white" style={{ background: "#0E1A2B" }}>
            <p className="text-xs font-medium" style={{ color: "#F0B54A" }}>
              {draft.hero.kicker}
            </p>
            <h4 className="font-bold text-base mt-1 leading-snug">{draft.hero.headline}</h4>
            <p className="text-xs opacity-80 mt-2">{draft.hero.subheadline}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <span className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: "#D99A2B", color: "#0E1A2B" }}>
                {draft.hero.primaryCtaLabel}
              </span>
              <span className="px-3 py-1.5 rounded-lg text-xs border border-white/30">{draft.hero.secondaryCtaLabel}</span>
            </div>
            <div className="mt-4 p-3 rounded-lg border border-white/15 bg-white/5 text-xs">
              <div className="flex justify-between">
                <span style={{ color: "#F0B54A" }}>{draft.hero.cardTagline}</span>
                <span className="opacity-75">{draft.hero.cardTableLabel}</span>
              </div>
              <div className="mt-2 font-semibold">{draft.hero.demoRestaurantName}</div>
              <div className="opacity-75">{draft.hero.demoRestaurantTagline}</div>
            </div>
          </div>

          <div className="text-xs text-[var(--ink-muted)] border-t border-[var(--line)] pt-3 flex flex-wrap justify-between gap-2">
            <span>{draft.footer.copyrightText}</span>
            <span>
              {draft.footer.poweredByPrefix}{" "}
              <a href={draft.footer.craftivanceUrl} target="_blank" rel="noopener" className="underline">
                {draft.footer.craftivanceLabel}
              </a>
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
