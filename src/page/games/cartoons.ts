import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import { z } from "zod";
import { CartoonPublicSchema } from "../../shared/cartoons";
import { UiIcon } from "../../shared/ui-icon";
import "./cartoons.css";

const ResponseSchema = z.strictObject({ data: z.array(CartoonPublicSchema) });
type Props = { slug: string; offline: boolean; t: (key: string) => string };

export function KidsCartoons({ slug, offline, t }: Props) {
  const [videos, setVideos] = useState<z.infer<typeof CartoonPublicSchema>[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (offline) { setSelected(null); return; }
    const controller = new AbortController();
    setFailed(false);
    setVideos([]);
    void fetch(`/api/public/restaurants/${encodeURIComponent(slug)}/cartoons`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) return;
        if (!response.ok) throw new Error();
        const parsed = ResponseSchema.parse(await response.json());
        if (!controller.signal.aborted) setVideos(parsed.data);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [slug, offline, attempt]);
  const back = () => { if (selected !== null) setSelected(null); else setOpen(false); };
  if (offline && !open) return h("p", { class: "cartoon-note", role: "status" }, t("cartoonOffline"));
  if (failed && !open) return h("div", { class: "cartoon-note", role: "status" }, t("cartoonLoadFailed"), " ",
    h("button", { class: "game-secondary", onClick: () => setAttempt((value) => value + 1) }, t("retry")));
  if (!open) return videos.length === 0 ? null : h("button", { class: "feature-row cartoon-card", onClick: () => setOpen(true) },
    h("span", { class: "feature-icon", "aria-hidden": "true" }, h(UiIcon, { name: "image", size: 24 })), h("strong", null, t("cartoons")), h("span", { class: "feature-chevron", "aria-hidden": "true" }, h(UiIcon, { name: "chevron-right", size: 18 })));
  return h("section", { class: "cartoon-view", "aria-label": t("cartoons") },
    h("header", { class: "game-topbar" }, h("button", { class: "game-home", onClick: back, "aria-label": t("back") }, h(UiIcon, { name: "chevron-left", size: 24 })), h("h1", null, t("cartoons"))),
    offline ? h("p", { role: "status" }, t("cartoonOffline")) : selected !== null
      ? h("div", { class: "cartoon-player" }, h("iframe", {
        key: selected, title: videos.find((video) => video.youtube_id === selected)?.title ?? t("cartoons"),
        src: `https://www.youtube-nocookie.com/embed/${selected}?rel=0&mute=1&playsinline=1`,
        referrerPolicy: "strict-origin-when-cross-origin", allow: "encrypted-media; picture-in-picture", allowFullScreen: true,
      }), h("button", { class: "game-secondary", onClick: back }, t("back")))
      : h("div", { class: "cartoon-content" }, h("p", { class: "cartoon-note" }, t("cartoonDataNote")),
        h("div", { class: "cartoon-grid" }, ...videos.map((video) => h("button", {
          key: video.youtube_id, class: "cartoon-tile", onClick: () => setSelected(video.youtube_id),
          "aria-label": `${t("cartoonPlay")}: ${video.title}`,
        }, h("span", { class: "cartoon-thumb" },
          h("img", { src: `https://i.ytimg.com/vi/${video.youtube_id}/mqdefault.jpg`, alt: "", loading: "lazy", decoding: "async" }),
          h("span", { class: "cartoon-play", "aria-hidden": "true" }, h(UiIcon, { name: "play", size: 20 }))), h("strong", null, video.title))))));
}

