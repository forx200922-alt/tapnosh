import { describe, expect, it } from "vitest";
import { imageDimensionsMatch } from "../../src/shared/image-validation";

// A VP8X header is sufficient for the shared dimension reader.
function webpHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WEBPVP8X"), 8);
  for (let index = 0; index < 3; index++) {
    bytes[24 + index] = ((width - 1) >> (index * 8)) & 255;
    bytes[27 + index] = ((height - 1) >> (index * 8)) & 255;
  }
  return bytes;
}

describe("dish upload variant dimensions", () => {
  it.each([480, 960])("accepts valid %i-pixel variants in different orientations", (width) => {
    const limits = { minWidth: width, maxWidth: width, minHeight: 1, maxHeight: 8000 };
    for (const height of [1, 360, 720, 1280, 8000]) {
      expect(imageDimensionsMatch(webpHeader(width, height), limits)).toBe(true);
    }
    expect(imageDimensionsMatch(webpHeader(width - 1, 720), limits)).toBe(false);
    expect(imageDimensionsMatch(webpHeader(width, 8001), limits)).toBe(false);
  });
});
