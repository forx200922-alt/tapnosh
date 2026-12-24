import { createElement as h, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { dictionaries, type Language, type TranslationKey } from "../shared/i18n";
import { SUPPORT_SCREENSHOT_MAX_BYTES } from "../shared/constants";
import { validateImageBytes } from "../shared/image-validation";
import { getTurnstileToken } from "../page/turnstile-token";
import "../shared/styles.css";
import "./help.css";

const ConfigSchema = z.strictObject({ data: z.strictObject({ turnstileSiteKey: z.string() }) });
const ResultSchema = z.strictObject({ data: z.strictObject({ id: z.string().min(1) }) });
const ErrorSchema = z.object({ error: z.object({ code: z.string() }) });
const root = document.getElementById("root");
if (root === null) throw new Error("Help root is missing");

function Help() {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem("tapnosh-language") === "ur" ? "ur" : "en");
  const [turnstileSiteKey, setTurnstileSiteKey] = useState("");
  const [restaurantId] = useState(() => new URLSearchParams(location.search).get("restaurant_id") ?? "");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const t = (key: TranslationKey) => dictionaries[language][key];

  useEffect(() => { document.title = t("helpTitle"); }, [language]);
  useEffect(() => {
    localStorage.setItem("tapnosh-language", language);
  }, [language]);
  useEffect(() => {
    void fetch("/api/public/support/config").then(async (response) => {
      const parsed = ConfigSchema.safeParse(await response.json());
      if (response.ok && parsed.success) setTurnstileSiteKey(parsed.data.data.turnstileSiteKey);
    }).catch(() => undefined);
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const screenshot = data.get("screenshot");
    if (screenshot instanceof File && screenshot.size > 0) {
      const bytes = new Uint8Array(await screenshot.arrayBuffer());
      if (!validateImageBytes(bytes, screenshot.type, SUPPORT_SCREENSHOT_MAX_BYTES).ok) {
        setError(t(screenshot.size > SUPPORT_SCREENSHOT_MAX_BYTES ? "supportErrorImageTooLarge" : "supportErrorInvalidImage")); setBusy(false); return;
      }
    }
    try {
      const token = await getTurnstileToken(turnstileSiteKey);
      data.set("turnstile", token);
      if (restaurantId !== "") data.set("restaurant_id", restaurantId);
      const response = await fetch("/api/public/support", { method: "POST", body: data, credentials: "same-origin" });
      const result: unknown = await response.json();
      if (!response.ok) {
        const parsedError = ErrorSchema.safeParse(result);
        const key: TranslationKey = parsedError.success && parsedError.data.error.code === "rate_limited" ? "supportErrorRateLimited"
          : parsedError.success && parsedError.data.error.code === "turnstile_failed" ? "supportErrorTurnstile"
            : parsedError.success && parsedError.data.error.code === "image_too_large" ? "supportErrorImageTooLarge"
              : parsedError.success && parsedError.data.error.code === "invalid_image" ? "supportErrorInvalidImage"
                : parsedError.success && parsedError.data.error.code === "server_error" ? "supportErrorServer" : "supportErrorInvalidRequest";
        throw new Error(key);
      }
      if (!ResultSchema.safeParse(result).success) throw new Error("supportErrorServer");
      setSuccess(true); form.reset();
    } catch (exception) {
      const message = exception instanceof Error ? exception.message : "";
      setError(message.startsWith("supportError") ? t(message as TranslationKey) : message === "turnstile_failed" ? t("helpTurnstileError") : t("helpError"));
    } finally { setBusy(false); }
  };

  return h("main", { className: "help-page", lang: language === "ur" ? "ur" : "en" },
    h("header", { className: "help-header" }, h("a", { className: "help-brand", href: "/panel/" }, t("appName")),
      h("select", { className: "help-language", value: language, onChange: (event: React.ChangeEvent<HTMLSelectElement>) => setLanguage(event.target.value as Language), "aria-label": t("language") },
        h("option", { value: "en" }, t("languageEnglish")), h("option", { value: "ur" }, t("languageRomanUrdu")))),
    h("section", { className: "help-card" }, h("h1", null, t("helpTitle")), h("p", { className: "help-intro" }, t("helpIntro")),
      success ? h("div", { className: "help-success", role: "status" }, t("helpSuccess")) : h("form", { className: "help-form", onSubmit: (event: React.FormEvent<HTMLFormElement>) => void submit(event) },
        h("label", null, t("helpName"), h("input", { name: "name", required: true, maxLength: 100, autoComplete: "name" })),
        h("label", null, t("helpRestaurantName"), h("input", { name: "restaurant_name", required: true, maxLength: 120, autoComplete: "organization" })),
        h("div", { className: "help-contact-fields" }, h("label", null, t("helpPhone"), h("input", { name: "phone", type: "tel", maxLength: 40, autoComplete: "tel" })), h("label", null, t("helpEmail"), h("input", { name: "email", type: "email", maxLength: 254, autoComplete: "email" }))),
        h("p", { className: "help-hint" }, t("helpContactHint")),
        h("label", null, t("helpSubject"), h("input", { name: "subject", required: true, minLength: 3, maxLength: 160 })),
        h("label", null, t("helpMessage"), h("textarea", { name: "message", required: true, minLength: 10, maxLength: 5000, rows: 6 })),
        h("label", null, t("helpScreenshot"), h("input", { name: "screenshot", type: "file", accept: "image/jpeg,image/png,image/webp" })),
        error && h("p", { className: "help-error", role: "alert" }, error),
        h("button", { className: "help-submit", disabled: busy || turnstileSiteKey.length === 0 }, busy ? t("helpSending") : t("helpSubmit"))),
      h("a", { className: "help-back", href: "/panel/" }, t("helpBackToPanel"))),
  );
}

createRoot(root).render(h(Help));
