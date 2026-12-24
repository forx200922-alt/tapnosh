import { describe, expect, it } from "vitest";
import { imageDimensionsMatch, readImageDimensions, validateImageBytes } from "../../src/shared/image-validation";

describe("image validation", () => {
  it("accepts correctly identified JPEG, PNG and WebP files", () => {
    expect(validateImageBytes(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]), "image/jpeg")).toMatchObject({ ok: true, extension: "jpg" });
    expect(validateImageBytes(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).toMatchObject({ ok: true, extension: "png" });
    expect(validateImageBytes(new TextEncoder().encode("RIFF0000WEBP"), "image/webp")).toMatchObject({ ok: true, extension: "webp" });
  });

  it("rejects mismatched types, non-images and files above the compressed size limit", () => {
    expect(validateImageBytes(Uint8Array.from([0xff, 0xd8, 0xff]), "image/png")).toEqual({ ok: false, reason: "unsupported_type" });
    expect(validateImageBytes(new TextEncoder().encode("not an image"), "image/png")).toEqual({ ok: false, reason: "invalid_image" });
    expect(validateImageBytes(new Uint8Array(4), "image/png", 3)).toEqual({ ok: false, reason: "too_large" });
  });

  it("reads WebP dimensions from the file signature and rejects impossible sizes", () => {
    const bytes = new Uint8Array(30); bytes.set([82, 73, 70, 70, 22, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88, 10, 0, 0, 0]);
    bytes[24] = 0xff; bytes[25] = 1; bytes[27] = 0x57; bytes[28] = 2;
    expect(readImageDimensions(bytes)).toEqual({ width: 512, height: 600 });
    expect(imageDimensionsMatch(bytes, { minWidth: 500, minHeight: 500, maxWidth: 512, maxHeight: 600 })).toBe(true);
    expect(imageDimensionsMatch(bytes, { minWidth: 513, minHeight: 500, maxWidth: 1600, maxHeight: 1600 })).toBe(false);
  });
});
