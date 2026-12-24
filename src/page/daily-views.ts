import { h, type ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Language } from "../shared/i18n";
import { getTurnstileToken } from "./turnstile-token";
import { UiIcon } from "../shared/ui-icon";

type T = (key: string, values?: Record<string, string>) => string;
type ApiErrorBody = { error?: { code?: string } };
type SpinResult = { data: { segments: string[]; winningIndex: number; prize: string; voucher: { id: string; code: string; expires_at: number } | null; spinsLeft: number } };
type Voucher = { id: string; code: string; prizeName: string; expiresAt: number; status: "valid" | "redeemed" | "expired" };
type RiddleData = { data: { riddle: { id: number; question_en: string; question_ru: string; options_en: string[]; options_ru: string[]; hint_en: string; hint_ru: string }; attempt: { chosen_index: number; correct: number } | null; answer: { correct_index: number; explanation_en: string; explanation_ru: string } | null; yesterday: { question_en: string; question_ru: string; options_en: string[]; options_ru: string[]; correct_index: number; explanation_en: string; explanation_ru: string } | null; streak: number; bestStreak: number } };
interface TurnstileWindow extends Window { turnstile?: { render: (element: HTMLElement, options: { sitekey: string; callback: (token: string) => void; "error-callback"?: () => void }) => string } }

export function DailyView({ view, slug, language, t, siteKey, onBack }: { view: "spin" | "riddle"; slug: string; language: Language; t: T; siteKey: string; onBack: () => void }) {
  return view === "spin" ? h(SpinView, { slug, language, t, siteKey, onBack }) : h(RiddleView, { slug, language, t, siteKey, onBack });
}

function SpinView({ slug, language, t, siteKey, onBack }: { slug: string; language: Language; t: T; siteKey: string; onBack: () => void }) {
  const [spinsLeft, setSpinsLeft] = useState(2); const [segments, setSegments] = useState<string[]>([]); const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [result, setResult] = useState<SpinResult["data"] | null>(null); const [redeem, setRedeem] = useState<{ code: string; prizeName: string; displayUntil: number } | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy_m: number } | null>(null); const [needsCheck, setNeedsCheck] = useState(false); const [errorCode, setErrorCode] = useState(""); const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const load = async () => { await getVouchers(slug).then((value) => { setVouchers(value.items); setSpinsLeft(value.spinsLeft); }).catch(() => undefined); };
  useEffect(() => { void load(); }, [slug]);
  const askLocation = () => {
    setErrorCode("");
    if (!navigator.geolocation) { setErrorCode("location_denied"); return; }
    navigator.geolocation.getCurrentPosition((position) => { setCoords({ lat: position.coords.latitude, lng: position.coords.longitude, accuracy_m: position.coords.accuracy }); setNeedsCheck(true); }, () => setErrorCode("location_denied"), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  };
  const spin = async (token: string) => {
    if (guard.current || coords === null) return; guard.current = true; setBusy(true); setErrorCode("");
    try { const payload = await api<SpinResult>("/api/public/spin", { method: "POST", body: JSON.stringify({ restaurant_slug: slug, ...coords, turnstile: token }) }); const localised = { ...payload.data, prize: localiseTryAgain(payload.data.prize, t), segments: payload.data.segments.map((label) => localiseTryAgain(label, t)) }; setResult(localised); setSegments(localised.segments); setSpinsLeft(payload.data.spinsLeft); await load(); }
    catch (error) { setErrorCode(await readError(error)); setNeedsCheck(false); setCoords(null); }
    finally { guard.current = false; setBusy(false); }
  };
  const redeemVoucher = async (id: string) => {
    if (!window.confirm(t("confirmRedeem"))) return;
    try { const turnstile = await getTurnstileToken(siteKey); const response = await api<{ data: { code: string; prizeName: string; displayUntil: number } }>(`/api/public/vouchers/${encodeURIComponent(id)}/redeem`, { method: "POST", body: JSON.stringify({ turnstile }) }); setRedeem(response.data); await load(); }
    catch (error) { setErrorCode(await readError(error)); }
  };
  const title = language === "en" ? t("blockSpin") : t("blockSpin");
  return h(FullView, { title, t, onBack },
    h("p", { class: "daily-spin-count" }, t("spinsLeft", { count: String(spinsLeft) })),
    h("section", { class: "location-card" }, h("p", null, t("spinLocationNotice")), h("button", { class: "diner-button", type: "button", onClick: askLocation, disabled: busy }, t("allowLocation"))),
    h(Wheel, { labels: segments, active: result !== null, winningIndex: result?.winningIndex ?? 0 }),
    h("button", { class: "diner-button daily-primary", type: "button", onClick: askLocation, disabled: busy || spinsLeft <= 0 }, busy ? t("loading") : t("spinNow")),
    needsCheck && h(TurnstileChallenge, { siteKey, t, onToken: (token) => void spin(token) }),
    errorCode && h("p", { role: "alert", class: "daily-error" }, t(errorKey(errorCode))),
    h("section", { class: "daily-vouchers" }, h("h2", null, t("voucherList")), vouchers.map((item) => h("article", { class: `voucher-card ${item.status !== "valid" ? "voucher-muted" : ""}`, key: item.id }, h("strong", null, item.prizeName), h("p", null, item.status === "valid" ? expiryLabel(item.expiresAt, t) : t(item.status === "redeemed" ? "voucherUsed" : "voucherExpired")), item.status === "valid" && h("button", { class: "panel-secondary", onClick: () => void redeemVoucher(item.id) }, t("redeem"))))),
    result !== null && h("div", { class: "daily-modal", role: "dialog", "aria-modal": "true" }, h("section", { class: "daily-modal-card" }, h("h2", null, t("spinResult")), h("p", null, result.prize), result.voucher && h("p", null, result.voucher.code), h("button", { class: "diner-button", onClick: () => setResult(null) }, t("saveVoucher")))),
    redeem !== null && h(RedeemScreen, { redeem, t, onDone: () => setRedeem(null) }),
  );
}

function RiddleView({ slug, language, t, siteKey, onBack }: { slug: string; language: Language; t: T; siteKey: string; onBack: () => void }) {
  const [data, setData] = useState<RiddleData["data"] | null>(null); const [choice, setChoice] = useState<number | null>(null); const [hint, setHint] = useState(false); const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy_m: number } | null>(null); const [needsCheck, setNeedsCheck] = useState(false); const [answer, setAnswer] = useState<{ correct: boolean; correctIndex: number; explanation_en: string; explanation_ru: string; streak: number; counted: boolean } | null>(null); const [errorCode, setErrorCode] = useState(""); const guard = useRef(false);
  const todayUrl = () => { const url = new URL("/api/public/riddle/today", location.origin); url.searchParams.set("restaurant_slug", slug); const card = new URLSearchParams(location.search).get("c"); if (card !== null) url.searchParams.set("c", card); return `${url.pathname}${url.search}`; };
  const loadRiddle = async () => { try { const value = await api<RiddleData>(todayUrl()); setData(value.data); setErrorCode(""); } catch (error) { setErrorCode(await readError(error)); } };
  useEffect(() => { void loadRiddle(); }, [slug]);
  const allowLocation = () => { if (!navigator.geolocation) return; navigator.geolocation.getCurrentPosition((position) => setCoords({ lat: position.coords.latitude, lng: position.coords.longitude, accuracy_m: position.coords.accuracy }), () => setCoords(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }); };
  const sendAnswer = async (token: string) => {
    if (choice === null || guard.current) return; guard.current = true;
    try { const response = await api<{ data: NonNullable<typeof answer> }>("/api/public/riddle/answer", { method: "POST", body: JSON.stringify({ riddle_id: data?.riddle.id, choice, restaurant_slug: slug, ...(coords ?? {}), turnstile: token }) }); setAnswer(response.data); setData((current) => current === null ? null : { ...current, attempt: { chosen_index: choice, correct: Number(response.data.correct) } }); setNeedsCheck(false); }
    catch (error) { setErrorCode(await readError(error)); setNeedsCheck(false); }
    finally { guard.current = false; }
  };
  const restartDeck = async () => {
    try { const turnstile = await getTurnstileToken(siteKey); const card_code = new URLSearchParams(location.search).get("c") ?? undefined; await api("/api/public/riddle/restart", { method: "POST", body: JSON.stringify({ restaurant_slug: slug, card_code, turnstile }) }); setAnswer(null); setChoice(null); setHint(false); await loadRiddle(); }
    catch (error) { setErrorCode(await readError(error)); }
  };
  const title = t("blockChallenge");
  if (data === null) return h(FullView, { title, t, onBack }, errorCode === "riddle_bank_empty" ? h("section", { class: "riddle-card" }, h("p", null, t("riddleBankEmpty")), h("button", { class: "diner-button daily-primary", onClick: () => void restartDeck() }, t("riddleRestartDeck"))) : h("p", { role: errorCode ? "alert" : "status" }, errorCode ? t(errorKey(errorCode)) : t("loading")));
  const question = language === "en" ? data.riddle.question_en : data.riddle.question_ru;
  const options = language === "en" ? data.riddle.options_en : data.riddle.options_ru;
  const answered = data.attempt !== null || answer !== null;
  return h(FullView, { title, t, onBack }, h("p", { class: "streak-chip" }, t("riddleStreak", { count: String(answer?.streak ?? data.streak) })),
    h("p", { class: "location-card" }, t("riddlePlayAnywhere")), h("button", { class: "panel-secondary", onClick: allowLocation }, t("allowLocation")),
      h("article", { class: "riddle-card" }, h("h2", null, question), options.map((option, index) => h("button", { class: `riddle-option ${answered && index === (answer?.correctIndex ?? data.answer?.correct_index) ? "riddle-correct" : ""} ${answered && index === data.attempt?.chosen_index && !(answer?.correct ?? Boolean(data.attempt.correct)) ? "riddle-wrong" : ""}`, key: `${index}-${option}`, onClick: () => !answered && setChoice(index), disabled: answered, "aria-pressed": choice === index }, option)),
      h("button", { class: "text-button", onClick: () => setHint(!hint) }, t("riddleHint")), hint && h("p", null, language === "en" ? data.riddle.hint_en : data.riddle.hint_ru),
      !answered && choice !== null && h("button", { class: "diner-button daily-primary", onClick: () => setNeedsCheck(true) }, t("riddleSubmit")),
      needsCheck && h(TurnstileChallenge, { siteKey, t, onToken: (token) => void sendAnswer(token) }),
      answer !== null && h("p", { role: "status" }, `${answer.correct ? t("riddleCorrect") : t("riddleWrong")}. ${language === "en" ? answer.explanation_en : answer.explanation_ru}`),
      answer === null && data.answer !== null && h("p", { role: "status" }, `${data.attempt?.correct ? t("riddleCorrect") : t("riddleWrong")}. ${language === "en" ? data.answer.explanation_en : data.answer.explanation_ru}`),
      answered && h("p", null, t("riddleAnswered")), errorCode && h("p", { role: "alert" }, t(errorKey(errorCode))),
    ),
    data.yesterday && h("details", { class: "daily-yesterday" }, h("summary", null, t("riddleYesterday")), h("p", null, language === "en" ? data.yesterday.question_en : data.yesterday.question_ru), h("p", null, language === "en" ? data.yesterday.explanation_en : data.yesterday.explanation_ru)),
  );
}

function Wheel({ labels, active, winningIndex }: { labels: string[]; active: boolean; winningIndex: number }) {
  const wheelLabels = labels.length === 8 ? labels : Array.from({ length: 8 }, (_, index) => labels[index] ?? "");
  return h("div", { class: "wheel-wrap" }, h("svg", { class: "wheel-pointer", viewBox: "0 0 24 32", "aria-hidden": "true" }, h("path", { d: "M12 32 1 1h22z", fill: "var(--diner-text)" })), h("svg", { class: "spin-wheel", viewBox: "0 0 300 300", role: "img", "aria-label": wheelLabels.join(", "), style: { transform: active ? `rotate(${360 * 4 - winningIndex * 45}deg)` : undefined } },
    ...wheelLabels.map((label, index) => {
      const start = -112.5 + index * 45; const end = start + 45; const middle = start + 22.5;
      const point = (angle: number, radius: number) => ({ x: 150 + radius * Math.cos(angle * Math.PI / 180), y: 150 + radius * Math.sin(angle * Math.PI / 180) });
      const first = point(start, 145); const last = point(end, 145); const text = point(middle, 95);
      return h("g", { key: `${index}-${label}` }, h("path", { d: `M150 150 L${first.x.toFixed(2)} ${first.y.toFixed(2)} A145 145 0 0 1 ${last.x.toFixed(2)} ${last.y.toFixed(2)} Z`, fill: index % 2 === 0 ? "var(--diner-accent)" : "var(--diner-surface)", stroke: "var(--diner-text)", "stroke-width": 1.5 }), h("text", { x: text.x, y: text.y, fill: "var(--diner-text)", "font-size": 10, "font-weight": 600, "text-anchor": "middle", "dominant-baseline": "middle" }, label));
    }),
    h("circle", { cx: 150, cy: 150, r: 19, fill: "var(--diner-surface)", stroke: "var(--diner-text)", "stroke-width": 3 }),
  ));
}

function RedeemScreen({ redeem, t, onDone }: { redeem: { code: string; prizeName: string; displayUntil: number }; t: T; onDone: () => void }) {
  const [now, setNow] = useState(Date.now()); useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const remaining = Math.max(0, Math.ceil((redeem.displayUntil - now) / 1000));
  return h("section", { class: "redeem-screen" }, h("h1", null, redeem.prizeName), h("time", null, new Date(now).toLocaleTimeString("en-GB")), h("div", { class: "redeem-band" }, h("span", null, "TAPNOSH")), h("strong", { class: "redeem-code" }, redeem.code), h("p", null, `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`), h("p", null, t("showStaff")), h("button", { class: "diner-button", onClick: onDone }, t("done")));
}

function TurnstileChallenge({ siteKey, t, onToken }: { siteKey: string; t: T; onToken: (value: string) => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null); useEffect(() => {
    if (host === null || !siteKey) return;
    const windowWithTurnstile = window as TurnstileWindow;
    const existing = document.getElementById("tapnosh-turnstile-script");
    if (!existing) { const script = document.createElement("script"); script.id = "tapnosh-turnstile-script"; script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; script.async = true; document.head.appendChild(script); }
    const timer = window.setInterval(() => { if (windowWithTurnstile.turnstile) { window.clearInterval(timer); windowWithTurnstile.turnstile.render(host, { sitekey: siteKey, callback: onToken }); } }, 150);
    return () => window.clearInterval(timer);
  }, [host, siteKey]);
  return h("div", { class: "turnstile-box" }, siteKey ? h("div", { ref: setHost }) : h("p", null, t("turnstileUnavailable")));
}

function FullView({ title, t, onBack, children }: { title: string; t: T; onBack: () => void; children?: ComponentChildren }) {
  return h("section", { class: "diner-full-view" }, h("header", { class: "full-view-header" }, h("button", { class: "back-button", onClick: onBack, "aria-label": t("back") }, h(UiIcon, { name: "chevron-left", size: 24 })), h("h1", null, title)), h("div", { class: "full-view-content daily-view-content" }, children));
}
async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) { const parsed = body as ApiErrorBody | null; throw new Error(parsed?.error?.code ?? "server_error"); }
  return body as T;
}
async function getVouchers(slug: string): Promise<{ items: Voucher[]; spinsLeft: number }> { const data = (await api<{ data: { vouchers: Voucher[]; spinsLeft: number } }>(`/api/public/vouchers?restaurant_slug=${encodeURIComponent(slug)}`)).data; return { items: data.vouchers, spinsLeft: data.spinsLeft }; }
async function readError(error: unknown): Promise<string> { return error instanceof Error ? error.message : "server_error"; }
export function errorKey(code: string): string { if (code === "location_denied") return "spinErrorLocationDenied"; if (code === "rate_limited") return "spinErrorRateLimited"; if (code === "turnstile_failed") return "spinErrorTurnstile"; if (code === "origin_invalid") return "spinErrorInvalidRequest"; if (code === "riddle_bank_empty") return "riddleBankEmpty"; return `spinError${code.split("_").map((part) => part[0]!.toUpperCase() + part.slice(1)).join("")}`; }
function expiryLabel(expiresAt: number, t: T): string { const remaining = Math.max(0, expiresAt - Date.now()); return t("expiresIn", { time: `${Math.floor(remaining / 86_400_000)}d ${Math.floor((remaining % 86_400_000) / 3_600_000)}h` }); }
function localiseTryAgain(value: string, t: T): string { return value === "Try again" || value === "__try_again__" ? t("tryAgain") : value; }
