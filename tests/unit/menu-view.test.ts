import { describe, expect, it } from "vitest";
import { resolveMenuView } from "../../src/page/menu-view";

describe("diner menu navigation", () => {
  it("opens the selected menu type for the canonical menu link", () => {
    expect(resolveMenuView("menu", "picture")).toBe("picture");
    expect(resolveMenuView("menu", "digital")).toBe("digital");
  });
  it("keeps existing picture links and unrelated views working", () => {
    expect(resolveMenuView("pic_menu", "picture")).toBe("picture");
    expect(resolveMenuView("pic_menu", "digital")).toBe("digital");
    expect(resolveMenuView("games", "digital")).toBeNull();
  });
});
