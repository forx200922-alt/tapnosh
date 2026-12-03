import { describe, expect, it } from "vitest";
import { validateImageBytes } from "../../src/shared/image-validation";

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
});
