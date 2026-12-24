import { describe, expect, it } from "vitest";
import { getEnabledFeatures } from "../../src/shared/entitlements";

describe("individual feature selection", () => {
  it("turns off a pack feature without removing its pack", () => {
    const enabled = getEnabledFeatures({ packs: { basic: false, premium: true, advanced: false }, all_features: false, addons: [], disabled: ["menu"] });
    expect(enabled.has("menu")).toBe(false);
    expect(enabled.has("deals")).toBe(true);
  });

  it("allows a separately purchased feature and can disable it", () => {
    const enabled = getEnabledFeatures({ packs: { basic: false, premium: false, advanced: false }, all_features: false, addons: ["wifi"], disabled: ["wifi"] });
    expect(enabled.has("wifi")).toBe(false);
  });

  it("honours feature switches under Every feature", () => {
    const enabled = getEnabledFeatures({ packs: { basic: false, premium: false, advanced: false }, all_features: true, addons: [], disabled: ["daily_spin"] });
    expect(enabled.has("daily_spin")).toBe(false);
    expect(enabled.has("kids_corner")).toBe(true);
  });
});
