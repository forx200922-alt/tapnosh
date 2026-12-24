export function resolveMenuView(hash: string, mode: "picture" | "digital"): "picture" | "digital" | null {
  if (hash === "pic_menu" || hash === "menu") return mode;
  return null;
}
