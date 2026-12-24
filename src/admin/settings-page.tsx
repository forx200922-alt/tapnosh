import { createElement as h, useEffect, useState } from "react";
import { z } from "zod";
import type { TranslationKey } from "../shared/i18n";
import { addDaysToDayKey, lastDayOfMonth } from "../shared/time";
import { BILLING_FIXED_DAY_OPTIONS } from "../shared/constants";
import { FEATURE_BLOCKS } from "../shared/blocks";

const ValuesSchema = z.object({
  pricing: z.object({
    base_card_rs: z.number(), monthly_card_rs: z.number(), yearly_card_rs: z.number(), onetime_card_rs: z.number(),
    basic_pack_rs: z.number(), premium_pack_rs: z.number(), advanced_pack_rs: z.number(), change_fee_rs: z.number(),
    annual_increase_step_rs: z.number(), annual_increase_years: z.number(), apply_increase_existing: z.boolean(),
    one_time_multiplier: z.number(), physical_card_price_rs: z.number(), service_fee_rs: z.number(),
    addon_prices: z.record(z.enum(FEATURE_BLOCKS), z.number().nullable()), every_feature_price_rs: z.number().nullable(),
  }),
  billing: z.object({
    billing_period_mode: z.enum(["anniversary", "calendar_month", "fixed_days"]), billing_period_days: z.number(), billing_grace_days: z.number(), trial_days: z.number(),
    billing_auto_block: z.boolean(), billing_allow_advance: z.boolean(), billing_reminder_days: z.array(z.number()), billing_reminder_template: z.string(),
  }),
  pages: z.object({
    paused_page: z.object({ title_en: z.string(), title_ru: z.string(), message_en: z.string(), message_ru: z.string() }),
    support_whatsapp: z.string(), powered_by_footer: z.string(), fair_use_limit: z.number(),
  }),
  system: z.object({ system_timezone: z.literal("Asia/Karachi"), system_date_format: z.enum(["dd MMM yyyy", "yyyy-MM-dd"]), system_currency: z.literal("Rs") }),
});
type Values = z.infer<typeof ValuesSchema>;
type Section = keyof Values;
type Translator = (key: TranslationKey) => string;

const priceNumbers: Array<[keyof Omit<Values["pricing"], "addon_prices" | "every_feature_price_rs" | "apply_increase_existing">, TranslationKey]> = [
  ["base_card_rs", "settingBaseCard"], ["monthly_card_rs", "settingMonthlyCard"], ["yearly_card_rs", "settingYearlyCard"], ["onetime_card_rs", "settingOneTimeCard"],
  ["basic_pack_rs", "basicPack"], ["premium_pack_rs", "premiumPack"], ["advanced_pack_rs", "advancedPack"], ["change_fee_rs", "settingChangeFee"],
  ["annual_increase_step_rs", "settingAnnualStep"], ["annual_increase_years", "settingAnnualYears"], ["one_time_multiplier", "settingOneTimeMultiplier"],
  ["physical_card_price_rs", "settingPhysicalCard"], ["service_fee_rs", "settingServiceFee"],
];
const sectionLabels: Record<Section, TranslationKey> = { pricing: "settingPricing", billing: "settingBilling", pages: "settingPages", system: "settingSystem" };
const featureLabels: Record<(typeof FEATURE_BLOCKS)[number], TranslationKey> = {
  google_review: "blockGoogleReview", wifi: "blockWifi", pic_menu: "blockPicMenu", menu: "blockMenu", deals: "blockDeals", find_your_taste: "blockTaste", daily_spin: "blockSpin", daily_challenge: "blockChallenge", table_trivia: "blockTrivia", games: "blockGames", kids_corner: "blockKids", testimonials: "blockTestimonials", split_bill: "blockSplitBill", payment_details: "blockPaymentDetails", feedback: "blockFeedback",
};

export function SettingsPage({ t }: { t: Translator }) {
  const [draft, setDraft] = useState<Values | null>(null);
  const [section, setSection] = useState<Section>("pricing");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reminderDaysInput, setReminderDaysInput] = useState("");
  const refresh = async () => {
    const response = await fetch("/api/admin/settings", { credentials: "include" });
    if (!response.ok) throw new Error(t("serverError"));
    const parsed = z.object({ data: ValuesSchema }).parse(await response.json() as unknown);
    setDraft(parsed.data);
    setReminderDaysInput(parsed.data.billing.billing_reminder_days.join(", "));
  };
  useEffect(() => { void refresh().catch(() => setError(t("serverError"))); }, []);
  const change = (part: Section, key: string, value: unknown) => setDraft((current) => current === null ? null : { ...current, [part]: { ...current[part], [key]: value } } as Values);
  const save = async (reset: boolean) => {
    if (draft === null) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch(`/api/admin/settings/${section}${reset ? "/reset" : ""}`, { method: reset ? "POST" : "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, ...(!reset ? { body: JSON.stringify(draft[section]) } : {}) });
      if (!response.ok) throw new Error(t("invalidRequest"));
      await refresh(); setMessage(t("saved"));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t("serverError")); }
    finally { setBusy(false); }
  };
  const numberInput = (part: Section, key: string, label: TranslationKey) => h("label", { className: "admin-field", key }, t(label),
    h("input", { className: "admin-input", type: "number", min: 0, value: String((draft?.[part] as Record<string, unknown> | undefined)?.[key] ?? ""), onChange: (event: React.ChangeEvent<HTMLInputElement>) => change(part, key, key === "every_feature_price_rs" && event.target.value === "" ? null : Number(event.target.value)) }));
  const textInput = (part: Section, key: string, label: TranslationKey, value: string) => h("label", { className: "admin-field", key }, t(label),
    h("input", { className: "admin-input", value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => change(part, key, event.target.value) }));
  const checkInput = (part: Section, key: string, label: TranslationKey, checked: boolean) => h("label", { className: "flex items-center gap-2 min-h-12", key },
    h("input", { type: "checkbox", checked, onChange: (event: React.ChangeEvent<HTMLInputElement>) => change(part, key, event.target.checked) }), t(label));
  const exampleEnd = lastDayOfMonth("2026-12");
  const exampleDue = addDaysToDayKey(exampleEnd, 1);
  const exampleBlock = addDaysToDayKey(exampleDue, (draft?.billing.billing_grace_days ?? 7) + 1);
  const reminderPreview = draft?.billing.billing_reminder_template.replace("{date}", exampleDue) ?? "";
  if (draft === null) return h("p", { role: "status" }, error || t("loading"));
  return h("section", { className: "admin-card space-y-5" },
    h("div", { className: "flex flex-wrap gap-2" }, ...(["pricing", "billing", "pages", "system"] as const).map((item) => h("button", { key: item, className: section === item ? "admin-primary" : "admin-secondary", type: "button", onClick: () => { setSection(item); setMessage(""); setError(""); } }, t(sectionLabels[item])))),
    h("h2", { className: "text-xl font-bold" }, t(sectionLabels[section])),
    section === "pricing" && h("div", { className: "admin-form-grid" },
      h("p", { className: "col-span-full admin-form-hint" }, t("priceRsUnit")),
      ...priceNumbers.map(([key, label]) => numberInput("pricing", key, label)),
      checkInput("pricing", "apply_increase_existing", "settingExistingAccounts", draft.pricing.apply_increase_existing),
      h("div", { className: "admin-field" }, numberInput("pricing", "every_feature_price_rs", "everyFeature"), h("small", null, t("everyFeatureHint"))),
      h("div", { className: "col-span-full" }, h("h3", { className: "font-bold" }, t("featureAddons")), h("p", { className: "admin-form-hint" }, t("addonPriceHint"))),
      ...FEATURE_BLOCKS.map((feature) => h("label", { className: "admin-field", key: feature }, t(featureLabels[feature]), h("input", { className: "admin-input", type: "number", min: 0, value: draft.pricing.addon_prices[feature] ?? "", onChange: (event: React.ChangeEvent<HTMLInputElement>) => change("pricing", "addon_prices", { ...draft.pricing.addon_prices, [feature]: event.target.value === "" ? null : Number(event.target.value) }) })) )),
    section === "billing" && h("div", { className: "admin-form-grid" },
      h("label", { className: "admin-field" }, t("settingPeriodMode"), h("select", { className: "admin-input", value: draft.billing.billing_period_mode, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => change("billing", "billing_period_mode", event.target.value) },
        ...(["anniversary", "calendar_month", "fixed_days"] as const).map((mode) => h("option", { value: mode, key: mode }, t(mode === "anniversary" ? "settingAnniversary" : mode === "calendar_month" ? "settingCalendarMonth" : "settingFixedDays"))))),
      draft.billing.billing_period_mode === "fixed_days" && h("label", { className: "admin-field" }, t("settingPeriodDays"),
        h("select", { className: "admin-input", value: draft.billing.billing_period_days, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => change("billing", "billing_period_days", Number(event.target.value)) },
          ...BILLING_FIXED_DAY_OPTIONS.map((days) => h("option", { key: days, value: days }, String(days)))), h("small", null, t("billingDaysHint"))), numberInput("billing", "billing_grace_days", "settingGraceDays"), numberInput("billing", "trial_days", "settingTrialDays"),
      checkInput("billing", "billing_auto_block", "settingAutoBlock", draft.billing.billing_auto_block), checkInput("billing", "billing_allow_advance", "settingAdvancePayments", draft.billing.billing_allow_advance),
      h("label", { className: "admin-field" }, t("settingReminderDays"), h("input", { className: "admin-input", value: reminderDaysInput, onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setReminderDaysInput(event.target.value);
        change("billing", "billing_reminder_days", event.target.value.split(",").map((part) => Number(part.trim())).filter((value) => Number.isInteger(value)));
      } })),
      h("label", { className: "admin-field col-span-full" }, t("settingReminderTemplate"), h("textarea", { className: "admin-input", rows: 3, value: draft.billing.billing_reminder_template, onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => change("billing", "billing_reminder_template", event.target.value) })),
      h("div", { className: "col-span-full flex flex-wrap gap-2" },
        h("button", { className: "admin-secondary", type: "button", onClick: () => void navigator.clipboard.writeText(reminderPreview).then(() => setMessage(t("copied"))).catch(() => setError(t("serverError"))) }, t("copy")),
        h("a", { className: "admin-secondary", href: `https://wa.me/?text=${encodeURIComponent(reminderPreview)}`, target: "_blank", rel: "noopener noreferrer" }, t("whatsapp"))),
      h("p", { className: "col-span-full text-ink-muted" }, t("settingExample").replace("{end}", exampleEnd).replace("{due}", exampleDue).replace("{blocked}", exampleBlock))),
    section === "pages" && h("div", { className: "admin-form-grid" },
      ...(["title_en", "title_ru", "message_en", "message_ru"] as const).map((key) => h("label", { className: "admin-field", key }, t(key === "title_en" ? "settingPausedTitleEn" : key === "title_ru" ? "settingPausedTitleRu" : key === "message_en" ? "settingPausedMessageEn" : "settingPausedMessageRu"), h("input", { className: "admin-input", value: draft.pages.paused_page[key], onChange: (event: React.ChangeEvent<HTMLInputElement>) => change("pages", "paused_page", { ...draft.pages.paused_page, [key]: event.target.value }) }))),
      textInput("pages", "support_whatsapp", "settingSupportWhatsapp", draft.pages.support_whatsapp), textInput("pages", "powered_by_footer", "settingPoweredBy", draft.pages.powered_by_footer), numberInput("pages", "fair_use_limit", "fairUseUnit")),
    section === "system" && h("div", { className: "admin-form-grid" },
      h("p", null, `${t("settingTimezone")}: ${draft.system.system_timezone}`),
      h("label", { className: "admin-field" }, t("settingDateFormat"), h("select", { className: "admin-input", value: draft.system.system_date_format, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => change("system", "system_date_format", event.target.value) }, h("option", { value: "dd MMM yyyy" }, t("settingDateFormatLong")), h("option", { value: "yyyy-MM-dd" }, t("settingDateFormatIso")))),
      h("p", null, `${t("settingCurrency")}: ${draft.system.system_currency}`)),
    error && h("p", { role: "alert" }, error), message && h("p", { role: "status" }, message),
    h("div", { className: "flex flex-wrap gap-2" }, h("button", { className: "admin-primary", disabled: busy, onClick: () => void save(false) }, t("save")), h("button", { className: "admin-secondary", disabled: busy, onClick: () => void save(true) }, t("settingResetDefaults"))),
  );
}
