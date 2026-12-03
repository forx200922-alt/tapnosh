import { describe, expect, it } from "vitest";
import { qrSvg } from "../../src/server/admin/cards/qr";

describe("qrSvg", () => {
  it("returns a self-contained SVG with a four-module quiet zone", () => {
    const svg = qrSvg("https://tapnosh.example/t/ABCDEFGH");
    const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/u) ?? [];

    expect(svg).toContain("<svg xmlns=\"http://www.w3.org/2000/svg\"");
    expect(Number(width)).toBeGreaterThan(29);
    expect(height).toBe(width);
    expect(svg).toContain("fill=\"#000\"");
  });

  it("rejects empty and unreasonably long QR payloads", () => {
    expect(() => qrSvg("")).toThrow(RangeError);
    expect(() => qrSvg("x".repeat(513))).toThrow(RangeError);
  });
});
