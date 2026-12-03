import { describe, expect, it } from "vitest";
import { filterBlocks, type AccountPacks, type BlockSetting } from "../../src/shared/blocks";

const blocks: BlockSetting[] = [
  { key: "google_review", enabled: true }, { key: "wifi", enabled: true }, { key: "pic_menu", enabled: true },
  { key: "menu", enabled: true }, { key: "deals", enabled: true }, { key: "daily_spin", enabled: true }, { key: "feedback", enabled: false },
];

describe("pack filtering for feature blocks", () => {
  it("keeps only core and owned pack blocks", () => {
    expect(filterBlocks(blocks, { basic: true, premium: false, advanced: false })).toEqual([
      { key: "google_review", enabled: true }, { key: "wifi", enabled: true }, { key: "pic_menu", enabled: true },
    ]);
  });

  it("prefers the digital menu when Basic and Premium are both enabled", () => {
    expect(filterBlocks(blocks, { basic: true, premium: true, advanced: false })).toEqual([
      { key: "google_review", enabled: true }, { key: "wifi", enabled: true }, { key: "menu", enabled: true }, { key: "deals", enabled: true },
    ]);
  });

  it("removes deals with no active deal and exposes Advanced blocks only to Advanced", () => {
    const packs: AccountPacks = { basic: false, premium: false, advanced: true };
    expect(filterBlocks(blocks, packs, false)).toEqual([{ key: "google_review", enabled: true }, { key: "daily_spin", enabled: true }]);
  });
});
