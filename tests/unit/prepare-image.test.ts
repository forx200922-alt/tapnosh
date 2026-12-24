import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareImage } from "../../src/admin/prepare-image";

afterEach(() => vi.unstubAllGlobals());

describe("image preparation", () => {
  it.each([[800, 800], [1200, 675], [320, 240], [1, 1]])("creates exact upload widths for a %i × %i dish photo", async (width, height) => {
    const close = vi.fn();
    const outputWidths: number[] = [];
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width, height, close })));
    vi.stubGlobal("document", { createElement: () => {
      const canvas = {
        width: 0, height: 0,
        getContext: () => ({ drawImage: () => undefined }),
        toBlob: (callback: (blob: Blob) => void) => { outputWidths.push(canvas.width); callback(new Blob(["image"], { type: "image/webp" })); },
      };
      return canvas;
    } });
    const images = await prepareImage(new File(["photo"], "photo.jpg", { type: "image/jpeg" }), "dish");
    expect(images.map(({ width }) => width)).toEqual([480, 960]);
    expect(outputWidths).toEqual([480, 960]);
    expect(close).toHaveBeenCalledOnce();
  });
});
