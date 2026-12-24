import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import { z } from "zod";
import manifest from "../../../content/colouring/manifest.json";
import { COLOURING_PALETTE } from "../../shared/constants";
import type { GameProps } from "./entry";
import { applyFill, emptyFillState, redoFill, undoFill, type FillState } from "./kids-colouring/logic";
import { readState, saveState } from "./kids-colouring/storage";
import "./colouring.css";

const PictureSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/u),
  title: z.strictObject({ en: z.string().min(1), ru: z.string().min(1) }),
  category: z.string().min(1),
  level: z.enum(["easy", "medium", "hard"]),
  regionCount: z.number().int().positive(),
  estimatedMinutes: z.number().int().positive(),
  thumbnail: z.string().regex(/^[a-z0-9-]+\.svg$/u),
});
const PicturesSchema = z.array(PictureSchema).min(1);
const pictures = PicturesSchema.parse(manifest);
type Picture = z.infer<typeof PictureSchema>;
type Level = Picture["level"];

const pictureSources = import.meta.glob<string>("../../../content/colouring/studio/*.svg", { query: "?raw", import: "default" });
const pictureUrls = import.meta.glob<string>("../../../content/colouring/studio/*.svg", { eager: true, query: "?url", import: "default" });

function pictureTitle(picture: Picture, lang: GameProps["lang"]): string {
  return lang === "ur" ? picture.title.ru : picture.title.en;
}

function renderPicture(source: string, fills: Readonly<Record<string, string>>, t: GameProps["t"]): string {
  return source.replace(/<path\b([^>]*?)\sdata-region="(\d+)"([^>]*?)\/>/gu, (_match, before: string, number: string, after: string) => {
    const regionId = `r${number}`;
    const fill = fills[regionId] ?? "#ffffff";
    const attributes = `data-region="${regionId}"`;
    const region = `<path${before} ${attributes}${after}`.replace(/\sfill="#[0-9a-fA-F]{6}"/u, ` fill="${fill}"`);
    return `${region} role="button" tabindex="0" aria-label="${t("colouringRegion", { number })}"/>`;
  });
}

export function Game({ t, lang }: GameProps) {
  const [level, setLevel] = useState<Level>("easy");
  const [selected, setSelected] = useState<Picture | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [state, setState] = useState<FillState>(emptyFillState);
  const [color, setColor] = useState<string>(COLOURING_PALETTE[0]);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if (selected === null) { setSource(null); return; }
    let active = true;
    const assetPath = `../../../content/colouring/studio/${selected.id}.svg`;
    const load = pictureSources[assetPath];
    setSource(null);
    setState(readState(selected.id));
    if (load === undefined) return () => { active = false; };
    void load().then((value) => { if (active) setSource(value); }).catch(() => { if (active) setSource(null); });
    return () => { active = false; };
  }, [selected?.id]);

  const changeFill = (regionId: string) => {
    if (selected === null) return;
    setState((current) => {
      const next = applyFill(current, regionId, color);
      if (next !== current) saveState(selected.id, next);
      return next;
    });
  };
  const changeHistory = (operation: (current: FillState) => FillState) => {
    if (selected === null) return;
    setState((current) => {
      const next = operation(current);
      if (next !== current) saveState(selected.id, next);
      return next;
    });
  };
  const clear = () => {
    if (selected === null || !window.confirm(t("gameClearConfirm"))) return;
    const next = emptyFillState();
    setState(next);
    saveState(selected.id, next);
  };
  const fillAtEvent = (event: PointerEvent | KeyboardEvent) => {
    const target = event.target instanceof Element ? event.target.closest<SVGPathElement>("[data-region]") : null;
    const regionId = target?.dataset.region;
    if (regionId !== undefined && regionId !== "") { event.preventDefault(); changeFill(regionId); }
  };

  if (selected === null) {
    const visiblePictures = pictures.filter((picture) => picture.level === level);
    const levels: readonly Level[] = ["easy", "medium", "hard"];
    return h("section", { class: "colouring-studio" },
      h("header", { class: "colouring-studio-heading" },
        h("h2", null, t("colouringChoosePicture")),
        h("label", { class: "colouring-level-label" },
          h("span", null, t("colouringLevel")),
          h("select", { value: level, onChange: (event: Event) => setLevel((event.currentTarget as HTMLSelectElement).value as Level) },
            ...levels.map((value) => h("option", { value, key: value }, t(`colouringLevel${value[0]?.toUpperCase()}${value.slice(1)}`))),
          ),
        ),
      ),
      h("div", { class: "colouring-picture-grid" }, ...visiblePictures.map((picture) => {
        const thumbnailPath = `../../../content/colouring/studio/${picture.thumbnail}`;
        return h("button", { class: "colouring-picture", type: "button", key: picture.id, onClick: () => setSelected(picture) },
          online ? h("img", { src: pictureUrls[thumbnailPath], alt: "", loading: "lazy", width: 120, height: 120 }) : h("span", { class: "colouring-offline-mark", "aria-hidden": "true" }, h("img", { class: "colouring-offline-img", src: "/page/icons8/color/memory/palette.png", alt: "", width: 64, height: 64 })),
          h("strong", null, pictureTitle(picture, lang)),
          h("small", null, t("colouringPictureTime", { minutes: String(picture.estimatedMinutes) })),
        );
      })),
    );
  }

  return h("section", { class: "colouring-studio" },
    h("header", { class: "colouring-studio-heading" },
      h("button", { class: "colouring-toolbar-button", type: "button", onClick: () => setSelected(null) }, t("gamePickPicture")),
      h("h2", null, pictureTitle(selected, lang)),
    ),
    h("div", { class: "colouring-toolbar" },
      h("button", { class: "colouring-toolbar-button", type: "button", disabled: state.undo.length === 0, onClick: () => changeHistory(undoFill) }, t("gameUndo")),
      h("button", { class: "colouring-toolbar-button", type: "button", disabled: state.redo.length === 0, onClick: () => changeHistory(redoFill) }, t("gameRedo")),
      h("button", { class: "colouring-toolbar-button", type: "button", disabled: Object.keys(state.fills).length === 0, onClick: clear }, t("gameReset")),
    ),
    source === null
      ? h("p", { class: "colouring-loading", role: "status" }, t("loading"))
      : h("div", {
        class: "colouring-art",
        role: "group",
        "aria-label": pictureTitle(selected, lang),
        onPointerDown: fillAtEvent,
        onPointerOver: (event: PointerEvent) => { if (event.buttons === 1) fillAtEvent(event); },
        onKeyDown: (event: KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") fillAtEvent(event); },
        dangerouslySetInnerHTML: { __html: renderPicture(source, state.fills, t) },
      }),
    h("div", { class: "colouring-palette", role: "group", "aria-label": t("colouringPalette") },
      ...COLOURING_PALETTE.map((value, index) => h("button", {
        class: `colouring-swatch${color === value ? " selected" : ""}`,
        type: "button",
        key: value,
        style: { backgroundColor: value },
        "aria-label": t("colouringSelectColor", { number: String(index + 1) }),
        "aria-pressed": color === value,
        onClick: () => setColor(value),
      })),
    ),
    h("p", { class: "colouring-progress", role: "status" }, t("colouringSavedLocally")),
  );
}
