import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { TRIVIA_CATEGORIES, TRIVIA_MAX_PLAYERS, TRIVIA_NICKNAMES, TRIVIA_POLL_MS, TRIVIA_QUESTION_COUNTS, TRIVIA_QUESTIONS_PER_GAME, TRIVIA_QUESTION_SECONDS } from "../shared/constants";
import type { Language } from "../shared/i18n";
import { dictionaries, type TranslationKey } from "../shared/i18n";
import { getTurnstileToken } from "./turnstile-token";
import { UiIcon } from "../shared/ui-icon";
import { createOfflineTriviaRound, scoreOfflineTrivia, type OfflineTriviaQuestion, type OfflineTriviaOperation } from "./offline-trivia";

type T = (key: string, values?: Record<string, string>) => string;
type Question = { id: number; category: string; difficulty: "easy" | "medium" | "hard"; question_en: string; question_ru: string; options_en: string[]; options_ru: string[]; correct_index?: number; offlineData?: Pick<OfflineTriviaQuestion, "operation" | "left" | "right"> };
type Player = { id: string; nickname: string; score: number; totalAnswerMs: number; rank: number };
type LeaderboardEntry = Player & { date: string };
type RoomState = { roomId: string; table: number; questionCount: number; category: string | null; difficulty: string | null; status: "lobby" | "countdown" | "question" | "reveal" | "finished"; qIndex: number; question: Question | null; phaseElapsedMs: number; countdownMs: number; answerCount: number; answered: boolean; players: Player[]; restaurantLeaderboard: { today: LeaderboardEntry[]; allTime: LeaderboardEntry[] } | null; pollMs: number };
type TriviaErrorBody = { error?: { code?: string } };
type ChallengeMode = "join" | "start" | "solo" | null;
interface TurnstileWindow extends Window { turnstile?: { render: (element: HTMLElement, options: { sitekey: string; callback: (token: string) => void; "error-callback"?: () => void }) => string } }
const OFFLINE_PROMPTS: Record<OfflineTriviaOperation, TranslationKey> = { add: "triviaOfflineAdd", subtract: "triviaOfflineSubtract", multiply: "triviaOfflineMultiply", divide: "triviaOfflineDivide" };

function toOfflineQuestion(question: OfflineTriviaQuestion): Question {
  return { id: question.id, category: "everyday life", difficulty: question.difficulty, question_en: "", question_ru: "", options_en: question.options_en, options_ru: question.options_ru, correct_index: question.correct_index, offlineData: { operation: question.operation, left: question.left, right: question.right } };
}

function interpolate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/gu, (_, key: string) => values[key] ?? "");
}

export function TriviaView({ slug, table, language, t, siteKey, onBack }: { slug: string; table: number | null; language: Language; t: T; siteKey: string; onBack: () => void }) {
  const [room, setRoom] = useState<{ id: string; playerId: string; nickname: string } | null>(null);
  const [state, setState] = useState<RoomState | null>(null);
  const [nickname, setNickname] = useState<string>(TRIVIA_NICKNAMES[0]);
  const [questionCount, setQuestionCount] = useState<number>(TRIVIA_QUESTIONS_PER_GAME);
  const [availableQuestionCounts, setAvailableQuestionCounts] = useState<number[] | null>(null);
  const [category, setCategory] = useState<(typeof TRIVIA_CATEGORIES)[number] | null>(null);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard" | null>(null);
  const [challenge, setChallenge] = useState<ChallengeMode>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [soloRun, setSoloRun] = useState<{ id: string; questionCount: number; questions: Question[]; offline: boolean } | null>(null);
  const [soloIndex, setSoloIndex] = useState(0);
  const [soloChoices, setSoloChoices] = useState<number[]>([]);
  const [soloResult, setSoloResult] = useState<{ score: number; correctCount: number; answers: number[] } | null>(null);
  const inFlight = useRef(false);
  const pollTimer = useRef<number | null>(null);
  const text = (question: Question) => question.offlineData === undefined
    ? language === "en" ? question.question_en : question.question_ru
    : interpolate(dictionaries[language][OFFLINE_PROMPTS[question.offlineData.operation]], { left: String(question.offlineData.left), right: String(question.offlineData.right) });
  const options = (question: Question) => language === "en" ? question.options_en : question.options_ru;

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams();
    if (category !== null) query.set("category", category);
    if (difficulty !== null) query.set("difficulty", difficulty);
    void fetch(`/api/public/trivia/question-counts?${query.toString()}`, { credentials: "include" })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok || typeof body !== "object" || body === null || !("data" in body) || typeof body.data !== "object" || body.data === null || !("questionCounts" in body.data) || !Array.isArray(body.data.questionCounts) || !body.data.questionCounts.every((value) => typeof value === "number" && TRIVIA_QUESTION_COUNTS.includes(value as (typeof TRIVIA_QUESTION_COUNTS)[number]))) throw new Error("question_counts_unavailable");
        return body.data.questionCounts as number[];
      })
      .then((counts) => {
        if (!active) return;
        setAvailableQuestionCounts(counts);
      })
      .catch(() => { if (active) setAvailableQuestionCounts(null); });
    return () => { active = false; };
  }, [category, difficulty]);

  const poll = async (joined = room) => {
    if (joined === null) return;
    try { const next = await api<{ data: RoomState }>(`/api/public/trivia/${encodeURIComponent(joined.id)}/state?playerId=${encodeURIComponent(joined.playerId)}&lang=${language}`); setState(next.data); if (next.data.status === "finished" && pollTimer.current !== null) { window.clearInterval(pollTimer.current); pollTimer.current = null; } }
    catch (reason) { setError(errorKey(await readError(reason))); }
  };
  useEffect(() => {
    if (room === null) return;
    void poll(room);
    pollTimer.current = window.setInterval(() => void poll(room), TRIVIA_POLL_MS);
    return () => { if (pollTimer.current !== null) window.clearInterval(pollTimer.current); pollTimer.current = null; };
  }, [room?.id, room?.playerId, language]);
  useEffect(() => { setSelected(null); }, [state?.qIndex]);

  const submitChallenge = async (token: string) => {
    if (inFlight.current || challenge === null) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      if (challenge === "join") {
        if (table === null) throw new Error("room_not_found");
        const response = await api<{ data: { roomId: string; playerId: string; nickname: string; questionCount: number } }>("/api/public/trivia/join", { method: "POST", body: JSON.stringify({ slug, table, nickname, questionCount, category, difficulty, turnstile: token }) });
        const joined = { id: response.data.roomId, playerId: response.data.playerId, nickname: response.data.nickname };
        setRoom(joined); setState(null); setChallenge(null); void poll(joined);
      } else if (challenge === "start" && room !== null) {
        await api(`/api/public/trivia/${encodeURIComponent(room.id)}/start`, { method: "POST", body: JSON.stringify({ turnstile: token }) }); setChallenge(null); await poll(room);
      } else if (challenge === "solo" && soloRun !== null) {
        const result = await api<{ data: { score: number; correctCount: number; answers: number[] } }>("/api/public/trivia/solo/score", { method: "POST", body: JSON.stringify({ runId: soloRun.id, choices: soloChoices, turnstile: token }) }); setSoloResult(result.data); setChallenge(null);
      }
    } catch (reason) { const code = await readError(reason); if (code === "question_pool_empty") { setRoom(null); setState(null); } setError(errorKey(code)); setChallenge(null); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const startSolo = async () => {
    setBusy(true); setError("");
    try { const turnstile = await getTurnstileToken(siteKey); const result = await api<{ data: { runId: string; questionCount: number; questions: Question[] } }>("/api/public/trivia/solo", { method: "POST", body: JSON.stringify({ questionCount, category, difficulty, turnstile }) }); setSoloRun({ id: result.data.runId, questionCount: result.data.questionCount, questions: result.data.questions, offline: false }); setSoloIndex(0); setSoloChoices([]); setSoloResult(null); }
    catch (reason) { setError(errorKey(await readError(reason))); }
    finally { setBusy(false); }
  };
  const startOfflineSolo = () => {
    setError("");
    try {
      const questions = createOfflineTriviaRound(questionCount, difficulty ?? undefined).map(toOfflineQuestion);
      setSoloRun({ id: "offline", questionCount, questions, offline: true }); setSoloIndex(0); setSoloChoices([]); setSoloResult(null); setRoom(null); setState(null);
    } catch {
      setError("triviaOfflineQuestionGenerationError");
    }
  };
  const answer = async (choice: number) => {
    if (room === null || state === null || state.answered || selected !== null) return;
    setSelected(choice);
    try { const turnstile = await getTurnstileToken(siteKey); await api(`/api/public/trivia/${encodeURIComponent(room.id)}/answer`, { method: "POST", body: JSON.stringify({ playerId: room.playerId, qIndex: state.qIndex, choice, turnstile }) }); await poll(room); }
    catch (reason) { setError(errorKey(await readError(reason))); setSelected(null); }
  };
  const saveSoloChoice = (choice: number) => setSoloChoices((current) => { const next = [...current]; next[soloIndex] = choice; return next; });
  const finishOfflineSolo = () => {
    if (soloRun === null || !soloRun.offline) return;
    const result = scoreOfflineTrivia(soloRun.questions.map((question) => ({ correct_index: question.correct_index ?? -1, options_en: question.options_en })), soloChoices);
    setSoloResult({ ...result, answers: soloRun.questions.map((question) => question.correct_index ?? -1) });
  };
  const advanceSolo = () => { if (soloRun !== null && soloIndex + 1 < soloRun.questionCount) setSoloIndex((index) => index + 1); else if (soloRun?.offline) finishOfflineSolo(); else setChallenge("solo"); };
  const joinAgain = () => { setState(null); setRoom(null); setChallenge("join"); };

  return h("section", { class: "diner-full-view" },
    h("header", { class: "full-view-header" }, h("button", { class: "back-button", onClick: onBack, "aria-label": t("back") }, h(UiIcon, { name: "chevron-left", size: 24 })), h("h1", null, t("triviaLobby")), h("span", { class: "language-pill in-header" }, language === "en" ? "EN" : "RU")),
    h("div", { class: "full-view-content trivia-content" },
      table !== null && h("p", { class: "trivia-table-title" }, t("triviaTable", { number: String(table) })),
      room === null && soloRun === null && h("section", { class: "trivia-card" },
        h("h2", null, t("triviaDisplayName")), h("input", { class: "trivia-name-input", value: nickname, minLength: 2, maxLength: 20, onInput: (event: Event) => setNickname((event.currentTarget as HTMLInputElement).value), "aria-label": t("triviaDisplayName"), autoComplete: "nickname" }),
        h("div", { class: "trivia-nickname-grid", "aria-label": t("triviaSuggestions") }, ...TRIVIA_NICKNAMES.map((name) => h("button", { class: `trivia-nickname ${nickname === name ? "selected" : ""}`, onClick: () => setNickname(name), "aria-pressed": nickname === name, key: name }, name))),
        h("label", { class: "trivia-setting" }, t("triviaQuestionCount"), h("select", { value: questionCount, onChange: (event: Event) => setQuestionCount(Number((event.currentTarget as HTMLSelectElement).value)) }, ...TRIVIA_QUESTION_COUNTS.map((count) => h("option", { key: count, value: count, disabled: availableQuestionCounts !== null && !availableQuestionCounts.includes(count) }, String(count))))),
        h("label", { class: "trivia-setting" }, t("triviaCategory"), h("select", { value: category ?? "", onChange: (event: Event) => setCategory((event.currentTarget as HTMLSelectElement).value === "" ? null : (event.currentTarget as HTMLSelectElement).value as (typeof TRIVIA_CATEGORIES)[number]) }, h("option", { value: "" }, t("triviaCategoryAll")), ...TRIVIA_CATEGORIES.map((value) => h("option", { key: value, value }, t(triviaCategoryKey(value)))))),
        h("label", { class: "trivia-setting" }, t("triviaDifficulty"), h("select", { value: difficulty ?? "", onChange: (event: Event) => setDifficulty((event.currentTarget as HTMLSelectElement).value === "" ? null : (event.currentTarget as HTMLSelectElement).value as "easy" | "medium" | "hard") }, h("option", { value: "" }, t("triviaDifficultyAll")), ...(["easy", "medium", "hard"] as const).map((value) => h("option", { key: value, value }, t(`triviaDifficulty${value[0]!.toUpperCase()}${value.slice(1)}`))))),
        availableQuestionCounts?.length === 0 && h("p", { role: "status" }, t("triviaNoQuestionPool")),
        table !== null ? h("button", { class: "diner-button", disabled: busy || (availableQuestionCounts !== null && !availableQuestionCounts.includes(questionCount)), onClick: () => setChallenge("join") }, t("triviaJoin")) : h("p", null, t("triviaNeedTable")),
        h("p", null, t("triviaJoinHint")), h("button", { class: "panel-secondary trivia-solo-button", disabled: busy || (availableQuestionCounts !== null && !availableQuestionCounts.includes(questionCount)), onClick: () => void startSolo() }, t("triviaSolo")),
        h("button", { class: "panel-secondary trivia-solo-button", onClick: startOfflineSolo }, t("triviaOfflinePractice")),
        h("p", { class: "trivia-offline-note" }, t("triviaOfflinePracticeHint")),
      ),
      room !== null && state !== null && state.status === "lobby" && h("section", { class: "trivia-card" }, h("h2", null, t("triviaTable", { number: String(state.table) })), h("p", null, t("triviaLobbySummary", { count: String(state.questionCount), players: String(state.players.length), max: String(TRIVIA_MAX_PLAYERS) })), h("div", { class: "trivia-player-chips" }, ...state.players.map((player) => h("span", { class: "trivia-player-chip", key: player.id }, player.nickname))), h("button", { class: "diner-button", disabled: busy || state.players.length === 0, onClick: () => setChallenge("start") }, t("triviaStart")), h("button", { class: "panel-secondary", onClick: () => void startSolo() }, t("triviaSolo")), h("p", null, t("triviaJoinHint"))),
      room !== null && state !== null && state.status === "countdown" && h("section", { class: "trivia-card trivia-center" }, h("h2", null, t("triviaCountdown")), h("strong", null, Math.ceil(state.countdownMs / 1000))),
      room !== null && state !== null && (state.status === "question" || state.status === "reveal") && state.question !== null && h("section", { class: "trivia-card" },
        h("p", { class: "trivia-progress" }, t("triviaQuestion", { current: String(state.qIndex + 1), total: String(state.questionCount) })),
        state.status === "question" && h("div", { class: "trivia-timer" }, h("span", { style: { width: `${Math.max(0, 100 - state.phaseElapsedMs / (TRIVIA_QUESTION_SECONDS * 1000) * 100)}%` } })),
        h("h2", { class: "trivia-question" }, text(state.question)),
        ...options(state.question).map((option, index) => h("button", { class: `trivia-option ${state.status === "reveal" && index === state.question?.correct_index ? "trivia-correct" : ""} ${selected === index ? "trivia-selected" : ""}`, disabled: state.status === "reveal" || state.answered || busy, onClick: () => void answer(index), key: `${index}-${option}` }, option)),
        state.status === "question" ? h("p", { class: "trivia-answer-count" }, t("triviaAnsweredCount", { count: String(state.answerCount) })) : h("p", { class: "trivia-answer-count" }, t("triviaReveal")),
        state.status === "reveal" && h(Scoreboard, { players: state.players, t, compact: true, currentPlayerId: room.playerId }),
      ),
      room !== null && state !== null && state.status === "finished" && h("section", { class: "trivia-card" }, h("h2", null, t("triviaEnd")), h("h3", null, t("triviaPodium")), h(Scoreboard, { players: state.players, t, compact: false, currentPlayerId: room.playerId }),
        state.restaurantLeaderboard !== null && h("div", { class: "trivia-restaurant-leaderboards" },
          h("section", null, h("h3", null, t("triviaTodayTopTen")), h("ol", { class: "trivia-scoreboard" }, ...state.restaurantLeaderboard.today.map((player) => leaderboardEntry(player, room.playerId, t)))),
          h("section", null, h("h3", null, t("triviaAllTimeTopTen")), h("ol", { class: "trivia-scoreboard" }, ...state.restaurantLeaderboard.allTime.map((player) => leaderboardEntry(player, room.playerId, t)))),
        ),
        h("button", { class: "diner-button", onClick: joinAgain }, t("triviaPlayAgain"))),
      soloRun?.offline && h("p", { class: "trivia-offline-note" }, t("triviaOfflinePracticeHint")),
      soloRun !== null && soloResult === null && h("section", { class: "trivia-card" }, h("p", null, t("triviaQuestion", { current: String(soloIndex + 1), total: String(soloRun.questionCount) })), h("h2", { class: "trivia-question" }, text(soloRun.questions[soloIndex]!)), ...options(soloRun.questions[soloIndex]!).map((option, index) => h("button", { class: `trivia-option ${soloChoices[soloIndex] === index ? "trivia-selected" : ""}`, onClick: () => saveSoloChoice(index), "aria-pressed": soloChoices[soloIndex] === index, key: `${index}-${option}` }, option)), h("button", { class: "diner-button", disabled: soloChoices[soloIndex] === undefined, onClick: advanceSolo }, soloIndex + 1 === soloRun.questionCount ? t("triviaSubmit") : t("triviaNext"))),
      soloResult !== null && soloRun !== null && h("section", { class: "trivia-card" }, h("h2", null, t("triviaSoloScore", { score: String(soloResult.score) })), h("p", null, `${soloResult.correctCount}/${soloRun.questionCount}`), soloRun.offline && h("p", { class: "trivia-offline-note" }, t("triviaOfflineScoreNote")), h("button", { class: "diner-button", onClick: () => { setSoloRun(null); setSoloResult(null); } }, t("done"))),
      challenge !== null && h(TurnstileChallenge, { siteKey, t, onToken: (token) => void submitChallenge(token) }),
      error && h("p", { role: "alert", class: "daily-error" }, t(error)),
      busy && h("p", { role: "status" }, t("loading")),
      h("small", { class: "trivia-attribution" }, t("triviaAttribution")),
    ),
  );
}

function Scoreboard({ players, t, compact, currentPlayerId }: { players: Player[]; t: T; compact: boolean; currentPlayerId?: string }) {
  return h("ol", { class: `trivia-scoreboard ${compact ? "compact" : ""}` }, ...players.map((player) => h("li", { key: player.id, class: player.id === currentPlayerId ? "trivia-current-player" : undefined }, h("span", null, player.nickname, player.id === currentPlayerId && h("small", { class: "trivia-you" }, t("triviaYou"))), h("strong", null, `${player.score}`), h("small", null, t("triviaRank", { rank: String(player.rank) })))));
}
function leaderboardEntry(player: LeaderboardEntry, currentPlayerId: string, t: T) {
  return h("li", { key: player.id, class: player.id === currentPlayerId ? "trivia-current-player" : undefined }, h("span", null, player.nickname, player.id === currentPlayerId && h("small", { class: "trivia-you" }, t("triviaYou"))), h("strong", null, String(player.score)), h("small", null, player.date));
}
function triviaCategoryKey(category: (typeof TRIVIA_CATEGORIES)[number]): string {
  const keys: Record<(typeof TRIVIA_CATEGORIES)[number], string> = { food: "triviaCategoryFood", world: "triviaCategoryWorld", science: "triviaCategoryScience", cricket: "triviaCategoryCricket", Pakistan: "triviaCategoryPakistan", "movies and music": "triviaCategoryMoviesMusic", "everyday life": "triviaCategoryEveryday" };
  return keys[category];
}

function TurnstileChallenge({ siteKey, t, onToken }: { siteKey: string; t: T; onToken: (value: string) => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (host === null || siteKey === "") return;
    const windowWithTurnstile = window as TurnstileWindow;
    if (document.getElementById("tapnosh-turnstile-script") === null) { const script = document.createElement("script"); script.id = "tapnosh-turnstile-script"; script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; script.async = true; document.head.appendChild(script); }
    const timer = window.setInterval(() => { if (windowWithTurnstile.turnstile) { window.clearInterval(timer); windowWithTurnstile.turnstile.render(host, { sitekey: siteKey, callback: onToken }); } }, 150);
    return () => window.clearInterval(timer);
  }, [host, siteKey]);
  return h("div", { class: "turnstile-box" }, siteKey ? h("div", { ref: setHost }) : h("p", null, t("turnstileUnavailable")));
}

async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) { const parsed = body as TriviaErrorBody | null; throw new Error(parsed?.error?.code ?? "server_error"); }
  return body as T;
}
async function readError(reason: unknown) { return reason instanceof Error ? reason.message : "server_error"; }
function errorKey(code: string): string { if (code === "turnstile_failed") return "triviaErrorTurnstile"; if (code === "origin_invalid") return "triviaErrorInvalidRequest"; return `triviaError${code.split("_").map((part) => part[0]!.toUpperCase() + part.slice(1)).join("")}`; }
