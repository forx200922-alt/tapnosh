import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { TRIVIA_MAX_PLAYERS, TRIVIA_NICKNAMES, TRIVIA_POLL_MS, TRIVIA_QUESTIONS_PER_GAME, TRIVIA_QUESTION_SECONDS } from "../shared/constants";
import type { Language } from "../shared/i18n";
import { getTurnstileToken } from "./turnstile-token";

type T = (key: string, values?: Record<string, string>) => string;
type Question = { id: number; category: string; difficulty: "easy" | "medium" | "hard"; question_en: string; question_ru: string; options_en: string[]; options_ru: string[]; correct_index?: number };
type Player = { id: string; nickname: string; score: number; totalAnswerMs: number; rank: number };
type RoomState = { roomId: string; table: number; status: "lobby" | "countdown" | "question" | "reveal" | "finished"; qIndex: number; question: Question | null; phaseElapsedMs: number; countdownMs: number; answerCount: number; answered: boolean; players: Player[]; pollMs: number };
type TriviaErrorBody = { error?: { code?: string } };
type ChallengeMode = "join" | "start" | "solo" | null;
interface TurnstileWindow extends Window { turnstile?: { render: (element: HTMLElement, options: { sitekey: string; callback: (token: string) => void; "error-callback"?: () => void }) => string } }

export function TriviaView({ slug, table, language, t, siteKey, onBack }: { slug: string; table: number | null; language: Language; t: T; siteKey: string; onBack: () => void }) {
  const [room, setRoom] = useState<{ id: string; playerId: string; nickname: string } | null>(null);
  const [state, setState] = useState<RoomState | null>(null);
  const [nickname, setNickname] = useState<string>(TRIVIA_NICKNAMES[0]);
  const [challenge, setChallenge] = useState<ChallengeMode>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [soloRun, setSoloRun] = useState<{ id: string; questions: Question[] } | null>(null);
  const [soloIndex, setSoloIndex] = useState(0);
  const [soloChoices, setSoloChoices] = useState<number[]>([]);
  const [soloResult, setSoloResult] = useState<{ score: number; correctCount: number; answers: number[] } | null>(null);
  const inFlight = useRef(false);
  const text = (question: Question) => language === "en" ? question.question_en : question.question_ru;
  const options = (question: Question) => language === "en" ? question.options_en : question.options_ru;

  const poll = async (joined = room) => {
    if (joined === null) return;
    try { const next = await api<{ data: RoomState }>(`/api/public/trivia/${encodeURIComponent(joined.id)}/state?playerId=${encodeURIComponent(joined.playerId)}&lang=${language}`); setState(next.data); }
    catch (reason) { setError(errorKey(await readError(reason))); }
  };
  useEffect(() => {
    if (room === null) return;
    void poll(room);
    const timer = window.setInterval(() => void poll(room), TRIVIA_POLL_MS);
    return () => window.clearInterval(timer);
  }, [room?.id, room?.playerId, language]);
  useEffect(() => { setSelected(null); }, [state?.qIndex]);

  const submitChallenge = async (token: string) => {
    if (inFlight.current || challenge === null) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      if (challenge === "join") {
        if (table === null) throw new Error("room_not_found");
        const response = await api<{ data: { roomId: string; playerId: string; nickname: string } }>("/api/public/trivia/join", { method: "POST", body: JSON.stringify({ slug, table, nickname, turnstile: token }) });
        const joined = { id: response.data.roomId, playerId: response.data.playerId, nickname: response.data.nickname };
        setRoom(joined); setState(null); setChallenge(null); void poll(joined);
      } else if (challenge === "start" && room !== null) {
        await api(`/api/public/trivia/${encodeURIComponent(room.id)}/start`, { method: "POST", body: JSON.stringify({ turnstile: token }) }); setChallenge(null); await poll(room);
      } else if (challenge === "solo" && soloRun !== null) {
        const result = await api<{ data: { score: number; correctCount: number; answers: number[] } }>("/api/public/trivia/solo/score", { method: "POST", body: JSON.stringify({ runId: soloRun.id, choices: soloChoices, turnstile: token }) }); setSoloResult(result.data); setChallenge(null);
      }
    } catch (reason) { setError(errorKey(await readError(reason))); setChallenge(null); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const startSolo = async () => {
    setBusy(true); setError("");
    try { const turnstile = await getTurnstileToken(siteKey); const result = await api<{ data: { runId: string; questions: Question[] } }>("/api/public/trivia/solo", { method: "POST", body: JSON.stringify({ turnstile }) }); setSoloRun({ id: result.data.runId, questions: result.data.questions }); setSoloIndex(0); setSoloChoices([]); setSoloResult(null); }
    catch (reason) { setError(errorKey(await readError(reason))); }
    finally { setBusy(false); }
  };
  const answer = async (choice: number) => {
    if (room === null || state === null || state.answered || selected !== null) return;
    setSelected(choice);
    try { const turnstile = await getTurnstileToken(siteKey); await api(`/api/public/trivia/${encodeURIComponent(room.id)}/answer`, { method: "POST", body: JSON.stringify({ playerId: room.playerId, qIndex: state.qIndex, choice, turnstile }) }); await poll(room); }
    catch (reason) { setError(errorKey(await readError(reason))); setSelected(null); }
  };
  const saveSoloChoice = (choice: number) => setSoloChoices((current) => { const next = [...current]; next[soloIndex] = choice; return next; });
  const advanceSolo = () => { if (soloIndex + 1 < TRIVIA_QUESTIONS_PER_GAME) setSoloIndex((index) => index + 1); else setChallenge("solo"); };
  const joinAgain = () => { setState(null); setRoom(null); setChallenge("join"); };

  return h("section", { class: "diner-full-view" },
    h("header", { class: "full-view-header" }, h("button", { class: "back-button", onClick: onBack, "aria-label": t("back") }, "‹"), h("h1", null, t("triviaLobby")), h("span", { class: "language-pill in-header" }, language === "en" ? "EN" : "RU")),
    h("div", { class: "full-view-content trivia-content" },
      table !== null && h("p", { class: "trivia-table-title" }, t("triviaTable", { number: String(table) })),
      room === null && soloRun === null && h("section", { class: "trivia-card" },
        h("h2", null, t("triviaNickname")), h("div", { class: "trivia-nickname-grid" }, ...TRIVIA_NICKNAMES.map((name) => h("button", { class: `trivia-nickname ${nickname === name ? "selected" : ""}`, onClick: () => setNickname(name), "aria-pressed": nickname === name, key: name }, name))),
        table !== null ? h("button", { class: "diner-button", disabled: busy, onClick: () => setChallenge("join") }, t("triviaJoin")) : h("p", null, t("triviaNeedTable")),
        h("p", null, t("triviaJoinHint")), h("button", { class: "panel-secondary trivia-solo-button", disabled: busy, onClick: () => void startSolo() }, t("triviaSolo")),
      ),
      room !== null && state !== null && state.status === "lobby" && h("section", { class: "trivia-card" }, h("h2", null, t("triviaTable", { number: String(state.table) })), h("p", null, `${t("triviaPlayers")}: ${state.players.length}/${TRIVIA_MAX_PLAYERS}`), h("div", { class: "trivia-player-chips" }, ...state.players.map((player) => h("span", { class: "trivia-player-chip", key: player.id }, player.nickname))), h("button", { class: "diner-button", disabled: busy || state.players.length === 0, onClick: () => setChallenge("start") }, t("triviaStart")), h("button", { class: "panel-secondary", onClick: () => void startSolo() }, t("triviaSolo")), h("p", null, t("triviaJoinHint"))),
      room !== null && state !== null && state.status === "countdown" && h("section", { class: "trivia-card trivia-center" }, h("h2", null, t("triviaCountdown")), h("strong", null, Math.ceil(state.countdownMs / 1000))),
      room !== null && state !== null && (state.status === "question" || state.status === "reveal") && state.question !== null && h("section", { class: "trivia-card" },
        h("p", { class: "trivia-progress" }, t("triviaQuestion", { current: String(state.qIndex + 1), total: String(TRIVIA_QUESTIONS_PER_GAME) })),
        state.status === "question" && h("div", { class: "trivia-timer" }, h("span", { style: { width: `${Math.max(0, 100 - state.phaseElapsedMs / (TRIVIA_QUESTION_SECONDS * 1000) * 100)}%` } })),
        h("h2", { class: "trivia-question" }, text(state.question)),
        ...options(state.question).map((option, index) => h("button", { class: `trivia-option ${state.status === "reveal" && index === state.question?.correct_index ? "trivia-correct" : ""} ${selected === index ? "trivia-selected" : ""}`, disabled: state.status === "reveal" || state.answered || busy, onClick: () => void answer(index), key: `${index}-${option}` }, option)),
        state.status === "question" ? h("p", { class: "trivia-answer-count" }, t("triviaAnsweredCount", { count: String(state.answerCount) })) : h("p", { class: "trivia-answer-count" }, t("triviaReveal")),
        state.status === "reveal" && h(Scoreboard, { players: state.players, t, compact: true }),
      ),
      room !== null && state !== null && state.status === "finished" && h("section", { class: "trivia-card" }, h("h2", null, t("triviaEnd")), h("h3", null, t("triviaPodium")), h(Scoreboard, { players: state.players, t, compact: false }), h("button", { class: "diner-button", onClick: joinAgain }, t("triviaPlayAgain"))),
      soloRun !== null && soloResult === null && h("section", { class: "trivia-card" }, h("p", null, t("triviaQuestion", { current: String(soloIndex + 1), total: String(TRIVIA_QUESTIONS_PER_GAME) })), h("h2", { class: "trivia-question" }, text(soloRun.questions[soloIndex]!)), ...options(soloRun.questions[soloIndex]!).map((option, index) => h("button", { class: `trivia-option ${soloChoices[soloIndex] === index ? "trivia-selected" : ""}`, onClick: () => saveSoloChoice(index), "aria-pressed": soloChoices[soloIndex] === index, key: `${index}-${option}` }, option)), h("button", { class: "diner-button", disabled: soloChoices[soloIndex] === undefined, onClick: advanceSolo }, soloIndex + 1 === TRIVIA_QUESTIONS_PER_GAME ? t("triviaSubmit") : t("triviaNext"))),
      soloResult !== null && h("section", { class: "trivia-card" }, h("h2", null, t("triviaSoloScore", { score: String(soloResult.score) })), h("p", null, `${soloResult.correctCount}/${TRIVIA_QUESTIONS_PER_GAME}`), h("button", { class: "diner-button", onClick: () => { setSoloRun(null); setSoloResult(null); } }, t("done"))),
      challenge !== null && h(TurnstileChallenge, { siteKey, t, onToken: (token) => void submitChallenge(token) }),
      error && h("p", { role: "alert", class: "daily-error" }, t(error)),
      busy && h("p", { role: "status" }, t("loading")),
    ),
  );
}

function Scoreboard({ players, t, compact }: { players: Player[]; t: T; compact: boolean }) {
  return h("ol", { class: `trivia-scoreboard ${compact ? "compact" : ""}` }, ...players.map((player) => h("li", { key: player.id }, h("span", null, player.nickname), h("strong", null, `${player.score}`), h("small", null, t("triviaRank", { rank: String(player.rank) })))));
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
