import { h, type FunctionComponent } from "preact";
import { useState } from "preact/hooks";
import type { GameProps } from "./entry";

/** Reusable responsive wrapper for vendored open-source HTML5/WebGL games under /page/games/<dir>/. */
export function makeOpenSourceGame(dir: string, titleKey: string, sourcePath?: string): FunctionComponent<GameProps> {
  return function OpenSourceGame({ t, lang, restaurantSlug }: GameProps) {
    const [reloadKey, setReloadKey] = useState(0);
    const assetBase = `/r/${encodeURIComponent(restaurantSlug)}/game-assets/${dir}/`;
    return h("section", { class: "game-play os-game-play" },
      h("iframe", {
        key: reloadKey,
        src: `${assetBase}index.html?lang=${lang}`,
        title: t(titleKey),
        class: "os-game-frame",
        sandbox: "allow-scripts allow-same-origin",
        loading: "eager",
      }),
      h("div", { class: "game-controls" },
        h("button", { class: "game-secondary", onClick: () => setReloadKey((n) => n + 1) }, t("gameNew")),
        sourcePath && h("a", { class: "game-secondary game-source-link", href: `${assetBase}${sourcePath}`, download: "tapnosh-webpuzzle-source.tar.gz" }, t("gameSourceCode")),
      ),
    );
  };
}
