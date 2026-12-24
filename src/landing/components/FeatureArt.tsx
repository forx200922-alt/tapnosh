import type { LandingIconKey } from "../../shared/schemas/landing";

const ART_SOURCES: Record<LandingIconKey, string> = {
  nfc: "/page/icons8/color/landing/nfc.png",
  tap: "/page/icons8/color/landing/tap.png",
  smartphone: "/page/icons8/color/landing/smartphone.png",
  palette: "/page/icons8/color/landing/palette.png",
  utensils: "/page/icons8/color/landing/utensils.png",
  star: "/page/icons8/color/landing/star.png",
  gamepad: "/page/icons8/color/landing/gamepad.png",
  gift: "/page/icons8/color/landing/gift.png",
  wifi: "/page/icons8/color/landing/wifi.png",
  sparkles: "/page/icons8/color/landing/sparkles.png",
  trending: "/page/icons8/color/landing/trending.png",
  refresh: "/page/icons8/color/landing/refresh.png",
  sliders: "/page/icons8/color/landing/sliders.png",
  users: "/page/icons8/color/landing/users.png",
};

export function FeatureArt({ kind }: { kind: LandingIconKey }) {
  return (
    <div class={`lp-feature-art lp-art-${kind}`} aria-hidden="true">
      <img class="lp-art-image" src={ART_SOURCES[kind]} alt="" decoding="async" />
    </div>
  );
}
