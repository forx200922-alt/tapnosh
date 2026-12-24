import { createElement as h, Fragment, useEffect, useState, type ReactNode } from "react";

export type SidebarItem = {
  id: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  onSelect: () => void;
  badgeCount?: number;
};

type ResponsiveSidebarProps = {
  className: string;
  navClassName: string;
  itemClassName: string;
  iconBoxClassName: string;
  labelClassName: string;
  signOutClassName: string;
  navLabel: string;
  items: SidebarItem[];
  signOutLabel: string;
  signOutIcon: ReactNode;
  onSignOut: () => void;
  header?: ReactNode;
  drawerOpen?: boolean;
  onClose?: () => void;
  mobile?: {
    showLabels?: boolean;
    className: string;
    menuClassName: string;
    itemClassName: string;
    moreItemClassName: string;
    menuItemClassName: string;
    iconBoxClassName: string;
    navLabel: string;
    moreLabel: string;
    moreIcon: ReactNode;
    moreMenuLabel: string;
    signOutInMenu: boolean;
  };
};

/** Shared desktop rail and mobile overflow behavior for both panels. */
export function ResponsiveSidebar({ className, navClassName, itemClassName, iconBoxClassName, labelClassName, signOutClassName, navLabel, items, signOutLabel, signOutIcon, onSignOut, header, drawerOpen = false, onClose, mobile }: ResponsiveSidebarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const close = () => onClose?.();
  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setMoreOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);
  const primaryItems = items.slice(0, 4);
  const overflowItems = items.slice(4);
  return h(Fragment, null,
    h("aside", { className: `${className} responsive-sidebar${drawerOpen ? " is-open" : ""}` },
    header,
    h("nav", { className: navClassName, "aria-label": navLabel },
      ...items.map((item) => h("button", {
        key: item.id,
        type: "button",
        className: itemClassName,
        title: item.label,
        "aria-label": item.label,
        "aria-current": item.active ? "page" : undefined,
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => { item.onSelect(); close(); event.currentTarget.blur(); },
      },
      h("span", { className: iconBoxClassName }, item.icon),
      h("span", { className: labelClassName }, item.label), item.badgeCount !== undefined && item.badgeCount > 0 && h("span", { className: "sidebar-badge", "aria-label": String(item.badgeCount) }, item.badgeCount > 99 ? "99+" : item.badgeCount))),
    ),
    h("button", { type: "button", className: signOutClassName, title: signOutLabel, "aria-label": signOutLabel, onClick: onSignOut },
      h("span", { className: iconBoxClassName }, signOutIcon),
      h("span", { className: labelClassName }, signOutLabel),
    ),
    ),
    mobile && h("nav", { className: mobile.className, "aria-label": mobile.navLabel },
      ...primaryItems.map((item) => h("button", { key: item.id, type: "button", className: mobile.itemClassName, title: item.label, "aria-label": item.label, "aria-current": item.active ? "page" : undefined, onClick: () => { item.onSelect(); setMoreOpen(false); } }, h("span", { className: mobile.iconBoxClassName }, item.icon), mobile.showLabels && h("span", { className: "mobile-nav-label" }, item.label))),
      h("button", { type: "button", className: mobile.moreItemClassName, title: mobile.moreLabel, "aria-label": mobile.moreLabel, "aria-current": overflowItems.some((item) => item.active) ? "page" : undefined, "aria-expanded": moreOpen, "aria-controls": `${mobile.className}-menu`, onClick: () => setMoreOpen((open) => !open) }, h("span", { className: mobile.iconBoxClassName }, mobile.moreIcon), mobile.showLabels && h("span", { className: "mobile-nav-label" }, mobile.moreLabel)),
      moreOpen && h("div", { id: `${mobile.className}-menu`, className: mobile.menuClassName, role: "menu", "aria-label": mobile.moreMenuLabel },
      ...overflowItems.map((item) => h("button", { key: item.id, type: "button", className: mobile.menuItemClassName, role: "menuitem", onClick: () => { item.onSelect(); setMoreOpen(false); } }, h("span", { className: mobile.iconBoxClassName }, item.icon), item.label, item.badgeCount !== undefined && item.badgeCount > 0 && h("span", { className: "sidebar-badge", "aria-label": String(item.badgeCount) }, item.badgeCount > 99 ? "99+" : item.badgeCount))),
        mobile.signOutInMenu && h("button", { type: "button", className: mobile.menuItemClassName, role: "menuitem", onClick: () => { setMoreOpen(false); onSignOut(); } }, h("span", { className: mobile.iconBoxClassName }, signOutIcon), signOutLabel),
      ),
    ),
  );
}
