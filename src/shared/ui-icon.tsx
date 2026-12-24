import { h } from "preact";
import type { HTMLAttributes } from "preact";
import { UI_ICONS, type UiIconName } from "./ui-icons";

export function UiIcon({ name, size = 22, className }: { name: UiIconName; size?: number; className?: string }) {
  const url = UI_ICONS[name];
  const style: NonNullable<HTMLAttributes<HTMLSpanElement>["style"]> = {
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
  return <span class={className ? `ui-icon ${className}` : "ui-icon"} data-ui-icon={name} aria-hidden="true" style={style} />;
}
