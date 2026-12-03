import { describe, expect, it } from "vitest";
import { deriveTheme, themeContrast } from "../../src/shared/theme";

describe("restaurant theme contrast", () => {
  it("uses the better of black and white and enforces 3:1 minimum contrast", () => {
    expect(themeContrast({ background: "#FFFFFF", button: "#000000", accent: "#D99A2B" })).toMatchObject({ warning: false, canSave: true });
    expect(themeContrast({ background: "#777777", button: "#777777", accent: "#D99A2B" })).toMatchObject({ warning: false, canSave: true });
    expect(themeContrast({ background: "#888888", button: "#888888", accent: "#D99A2B" }).canSave).toBe(true);
  });

  it("derives readable text and a six percent surface variant", () => {
    expect(deriveTheme({ background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" })).toMatchObject({ text: "#FFFFFF", buttonText: "#000000", surface: "#1C2838" });
  });
});
