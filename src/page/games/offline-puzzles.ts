import { h } from "preact";
import { useState } from "preact/hooks";
import type { GameProps } from "./entry";

const SUDOKU_SOLUTION = Array.from({ length: 81 }, (_, i) => {
  const row = Math.floor(i / 9), col = i % 9;
  return (row * 3 + Math.floor(row / 3) + col) % 9 + 1;
});

export function Sudoku({ t }: GameProps) {
  const [offset, setOffset] = useState(0);
  const [values, setValues] = useState<Record<number, number>>({});
  const [selected, setSelected] = useState<number | null>(null);
  const fixed = (i: number) => (i * 7 + Math.floor(i / 9) + offset) % 5 < 2;
  const solution = (i: number) => (SUDOKU_SOLUTION[i]! - 1 + offset) % 9 + 1;
  const valid = (i: number, n: number) => Array.from({ length: 81 }, (_, j) => j).every((j) => {
    if (j === i || (fixed(j) ? solution(j) : values[j]) !== n) return true;
    const r = Math.floor(i / 9), c = i % 9, rr = Math.floor(j / 9), cc = j % 9;
    return r !== rr && c !== cc && (Math.floor(r / 3) !== Math.floor(rr / 3) || Math.floor(c / 3) !== Math.floor(cc / 3));
  });
  const complete = SUDOKU_SOLUTION.every((_, i) => fixed(i) || (values[i] !== undefined && valid(i, values[i]!)));
  const enter = (n: number) => {
    if (selected === null) return;
    setValues((old) => { const next = { ...old }; if (n === 0) delete next[selected]; else next[selected] = n; return next; });
  };
  return h("section", { class: "game-play" },
    h("div", { style: { display: "grid", gridTemplateColumns: "repeat(9,minmax(0,1fr))", maxWidth: "480px", margin: "auto" } },
      ...SUDOKU_SOLUTION.map((_, i) => h("button", { key: i, disabled: fixed(i), onClick: () => setSelected(i), "aria-label": `${Math.floor(i / 9) + 1}, ${i % 9 + 1}`, style: { aspectRatio: "1", padding: 0, border: "1px solid #89939b", borderLeftWidth: i % 9 % 3 === 0 ? "3px" : "1px", borderTopWidth: Math.floor(i / 9) % 3 === 0 ? "3px" : "1px", background: selected === i ? "#d5e2df" : "#f2f1eb", color: "#26343d", fontWeight: fixed(i) ? 700 : 400 } }, fixed(i) ? solution(i) : values[i] ?? ""))),
    h("div", { class: "game-controls" }, ...Array.from({ length: 10 }, (_, n) => h("button", { class: "game-secondary", key: n, onClick: () => enter(n) }, n === 0 ? t("gameClear") : n))),
    complete && h("p", { role: "status" }, t("gameLevelUp")),
    h("button", { class: "game-secondary", onClick: () => { setOffset((n) => n + 1); setValues({}); setSelected(null); } }, t("gameNew")));
}

export function Parity({ t }: GameProps) {
  const [board, setBoard] = useState<number[]>(() => [0,1,0,1,0,1,0,1,0]);
  const [cursor, setCursor] = useState(0);
  const solved = board.every((v) => v === board[0]);
  const move = (i: number) => {
    if (solved) return;
    const a = Math.floor(cursor / 3), b = cursor % 3, c = Math.floor(i / 3), d = i % 3;
    if (Math.abs(a - c) + Math.abs(b - d) !== 1) { setCursor(i); return; }
    setBoard((old) => old.map((v, j) => j === i ? 1 - v : v)); setCursor(i);
  };
  return h("section", { class: "game-play" },
    h("div", { style: { display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "6px", maxWidth: "340px", margin: "auto" } }, ...board.map((v, i) => h("button", { key: i, onClick: () => move(i), "aria-pressed": cursor === i, style: { aspectRatio: "1", background: v ? "#899b98" : "#deded4", color: "#25343a", border: cursor === i ? "3px solid #354e55" : "1px solid #89939b", fontSize: "2rem" } }, v + 1))),
    solved && h("p", { role: "status" }, t("gameLevelUp")),
    h("button", { class: "game-secondary", onClick: () => { setBoard([0,1,0,1,0,1,0,1,0]); setCursor(0); } }, t("gameNew")));
}

const PRISM_COLORS = ["#879e9a", "#a99d83", "#9296aa", "#ac918a"];
function newPrism(): number[] { return Array.from({ length: 36 }, () => Math.floor(Math.random() * PRISM_COLORS.length)); }
export function Prism({ t }: GameProps) {
  const [board, setBoard] = useState(newPrism);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const clear = (start: number) => {
    if (moves >= 20 || board[start] === -1) return;
    const color = board[start], group = new Set<number>();
    const visit = (i: number) => {
      if (i < 0 || i >= 36 || group.has(i) || board[i] !== color) return;
      group.add(i);
      if (i % 6 > 0) visit(i - 1);
      if (i % 6 < 5) visit(i + 1);
      visit(i - 6); visit(i + 6);
    };
    visit(start); setSelected(start);
    if (group.size < 2) return;
    const next = board.map((v, i) => group.has(i) ? -1 : v);
    for (let col = 0; col < 6; col++) {
      const remaining = Array.from({ length: 6 }, (_, row) => next[row * 6 + col]!).filter((v) => v !== -1);
      for (let row = 5; row >= 0; row--) next[row * 6 + col] = remaining.pop() ?? Math.floor(Math.random() * PRISM_COLORS.length);
    }
    setBoard(next); setScore((v) => v + group.size * group.size); setMoves((v) => v + 1); setSelected(null);
  };
  return h("section", { class: "game-play" }, h("p", null, `${t("gameScore")}: ${score} · ${t("gameMoves")}: ${moves}`),
    h("div", { style: { display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: "4px", maxWidth: "400px", margin: "auto" } }, ...board.map((v, i) => h("button", { key: i, onClick: () => clear(i), "aria-label": `${i + 1}`, style: { aspectRatio: "1", background: PRISM_COLORS[v], color: "#1c2931", border: selected === i ? "3px solid #25343a" : "1px solid transparent", borderRadius: "5px" } }, v + 1))),
    moves >= 20 && h("p", { role: "status" }, t("gameFinished")),
    h("button", { class: "game-secondary", onClick: () => { setBoard(newPrism()); setScore(0); setMoves(0); setSelected(null); } }, t("gameNew")));
}
