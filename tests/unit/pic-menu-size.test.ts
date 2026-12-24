import { describe, expect, it } from "vitest";
import { picMenuCanvasSize } from "../../src/admin/pic-menu-size";

describe("picture menu canvas sizing", () => {
  it.each([
    [600, 1800], [1800, 600], [1080, 1920], [320, 200], [1, 100000],
  ])("fits a %i × %i image without cropping", (sourceWidth, sourceHeight) => {
    for (const targetWidth of [480, 960] as const) {
      const size = picMenuCanvasSize(sourceWidth, sourceHeight, targetWidth);
      expect(size.width).toBe(targetWidth);
      expect(size.height).toBeGreaterThanOrEqual(1);
      expect(size.height).toBeLessThanOrEqual(8000);
      expect(size.x).toBeGreaterThanOrEqual(0);
      expect(size.y).toBeGreaterThanOrEqual(0);
      expect(size.x + size.drawWidth).toBeLessThanOrEqual(size.width + 0.001);
      expect(size.y + size.drawHeight).toBeLessThanOrEqual(size.height + 0.001);
      const scale = Math.min(size.width / sourceWidth, size.height / sourceHeight);
      expect(Math.abs(size.drawWidth - sourceWidth * scale)).toBeLessThanOrEqual(1);
      expect(Math.abs(size.drawHeight - sourceHeight * scale)).toBeLessThanOrEqual(1);
    }
  });

  it.each([[0, 100], [100, -1], [Number.NaN, 100], [100, Number.POSITIVE_INFINITY]])(
    "rejects invalid source dimensions %s × %s", (width, height) => {
      expect(() => picMenuCanvasSize(width, height, 480)).toThrow("image_prepare_failed");
    },
  );
});
