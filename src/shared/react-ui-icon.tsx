import { createElement, type CSSProperties } from "react";
import { UI_ICONS, type UiIconName } from "./ui-icons";

export function ReactUiIcon({ name, size = 22, className }: { name: UiIconName; size?: number; className?: string | undefined }) {
  const url = UI_ICONS[name];
  const style: CSSProperties = {
    display: "inline-block",
    width: `${size}px`,
    height: `${size}px`,
    flexShrink: 0,
    verticalAlign: "middle",
    backgroundColor: "currentColor",
    maskImage: `url(${url})`,
    WebkitMaskImage: `url(${url})`,
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
    maskSize: "contain",
    WebkitMaskSize: "contain",
  };
  return createElement("span", { className: className ? `ui-icon ${className}` : "ui-icon", "data-ui-icon": name, "aria-hidden": true, style });
}
