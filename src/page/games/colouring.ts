import { h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import fish from "../../../content/colouring/fish.svg?raw"; import house from "../../../content/colouring/house.svg?raw"; import car from "../../../content/colouring/car.svg?raw"; import flower from "../../../content/colouring/flower.svg?raw"; import burger from "../../../content/colouring/burger.svg?raw"; import iceCream from "../../../content/colouring/ice-cream.svg?raw";
import fishUrl from "../../../content/colouring/fish.svg?url"; import houseUrl from "../../../content/colouring/house.svg?url"; import carUrl from "../../../content/colouring/car.svg?url"; import flowerUrl from "../../../content/colouring/flower.svg?url"; import burgerUrl from "../../../content/colouring/burger.svg?url"; import iceCreamUrl from "../../../content/colouring/ice-cream.svg?url";
import { GAME_PALETTE } from "./kids-utils";
import type { GameProps } from "./entry";
const PICTURES = [{ raw: fish, url: fishUrl }, { raw: house, url: houseUrl }, { raw: car, url: carUrl }, { raw: flower, url: flowerUrl }, { raw: burger, url: burgerUrl }, { raw: iceCream, url: iceCreamUrl }] as const;
export function Game({ t }: GameProps) {
  const host = useRef<HTMLDivElement>(null); const [picture, setPicture] = useState(0); const [color, setColor] = useState<string>(GAME_PALETTE[1]); const [fills, setFills] = useState<Record<string, string>>({}); const [history, setHistory] = useState<Array<Record<string, string>>>([]);
  useEffect(() => {
    const container = host.current; const source = PICTURES[picture]?.raw; if (!container || !source) return;
    const parsed = new DOMParser().parseFromString(source, "image/svg+xml"); const svg = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement;
    svg.setAttribute("class", "coloring-board"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", t("gameColouring"));
    for (const region of svg.querySelectorAll<SVGElement>("[id]")) {
      region.setAttribute("fill", fills[region.id] ?? "#FFFFFF"); region.setAttribute("tabindex", "0"); region.setAttribute("role", "button"); region.setAttribute("aria-label", t("gameColouring"));
      const apply = () => { setHistory((current) => [...current, fills]); setFills((current) => ({ ...current, [region.id]: color })); };
      region.addEventListener("click", apply); region.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") apply(); });
    }
    container.replaceChildren(svg);
    return () => container.replaceChildren();
  }, [picture, fills, color, t]);
  const changePicture = (index: number) => { setPicture(index); setFills({}); setHistory([]); };
  return h("section", { class: "game-play coloring-game" }, h("div", { class: "picture-choose" }, ...PICTURES.map((item, index) => h("button", { class: picture === index ? "selected" : "", onClick: () => changePicture(index), key: item.url, "aria-label": t("gamePickPicture") }, h("img", { src: item.url, alt: "" })))),
    h("div", { class: "coloring-host", ref: host }),
    h("div", { class: "color-palette" }, ...GAME_PALETTE.map((value) => h("button", { key: value, class: color === value ? "selected" : "", style: { background: value }, onClick: () => setColor(value), "aria-label": t("gameColouring") }))),
    h("div", { class: "game-controls" }, h("button", { class: "game-secondary", onClick: () => { setFills(history.at(-1) ?? {}); setHistory(history.slice(0, -1)); } }, t("gameUndo")), h("button", { class: "game-secondary", onClick: () => { setFills({}); setHistory([]); } }, t("gameReset")), h("button", { class: "game-primary", onClick: () => { setFills({}); setHistory([]); } }, t("gameNew"))),
  );
}
