import type { LandingIconKey } from "../../shared/schemas/landing";
import { UiIcon } from "../../shared/ui-icon";
import type { UiIconName } from "../../shared/ui-icons";

const LANDING_ICONS = {
  nfc: "nfc",
  tap: "mouse-pointer-click",
  smartphone: "smartphone",
  palette: "palette",
  utensils: "utensils",
  star: "star",
  gamepad: "gamepad-2",
  gift: "gift",
  wifi: "wifi",
  sparkles: "sparkles",
  trending: "chart-no-axes-combined",
  refresh: "refresh-cw",
  sliders: "list-filter",
  users: "users",
} satisfies Record<LandingIconKey, UiIconName>;

export function LandingIcon({ kind, size = 22 }: { kind: LandingIconKey; size?: number }) {
  return <UiIcon name={LANDING_ICONS[kind]} size={size} />;
}
export function WhatsappIcon({ size = 18 }: { size?: number }) {
  return <img src="/page/icons8/color/social/whatsapp.png" width={size} height={size} alt="" aria-hidden="true" style={{ display: "inline-block", verticalAlign: "middle" }} />;
}
