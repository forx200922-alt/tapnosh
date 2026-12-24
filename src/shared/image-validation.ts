import { IMAGE_LIMITS } from "./constants";
export const MAX_IMAGE_BYTES = IMAGE_LIMITS.compressedBytes;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AcceptedImageType = (typeof ACCEPTED_IMAGE_TYPES)[number];

export type ImageValidationResult = { ok: true; mediaType: AcceptedImageType; extension: "jpg" | "png" | "webp" } | { ok: false; reason: "too_large" | "unsupported_type" | "invalid_image" };

export function validateImageBytes(bytes: Uint8Array, claimedType: string, maxBytes = MAX_IMAGE_BYTES): ImageValidationResult {
  if (bytes.byteLength > maxBytes) return { ok: false, reason: "too_large" };
  const detected = detectImageType(bytes);
  if (detected === null) return { ok: false, reason: "invalid_image" };
  if (!ACCEPTED_IMAGE_TYPES.includes(claimedType as AcceptedImageType) || claimedType !== detected) return { ok: false, reason: "unsupported_type" };
  const extension = detected === "image/jpeg" ? "jpg" : detected === "image/png" ? "png" : "webp";
  return { ok: true, mediaType: detected, extension };
}

export function detectImageType(bytes: Uint8Array): AcceptedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  return null;
}

export function readImageDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (detectImageType(bytes) === "image/png" && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (detectImageType(bytes) === "image/webp" && bytes.length >= 30) {
    const kind = ascii(bytes, 12, 4);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (kind === "VP8X") return { width: read24(view, 24) + 1, height: read24(view, 27) + 1 };
    if (kind === "VP8L" && bytes[20] === 0x2f) {
      const b1 = bytes[21] ?? 0; const b2 = bytes[22] ?? 0; const b3 = bytes[23] ?? 0; const b4 = bytes[24] ?? 0;
      return { width: 1 + b1 + ((b2 & 0x3f) << 8), height: 1 + (b2 >> 6) + (b3 << 2) + ((b4 & 0x0f) << 10) };
    }
    if (kind === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    }
  }
  if (detectImageType(bytes) === "image/jpeg") return jpegDimensions(bytes);
  return null;
}

export function imageDimensionsMatch(bytes: Uint8Array, limits: { minWidth: number; minHeight: number; maxWidth: number; maxHeight: number }): boolean {
  const dimensions = readImageDimensions(bytes);
  return dimensions !== null && dimensions.width >= limits.minWidth && dimensions.height >= limits.minHeight
    && dimensions.width <= limits.maxWidth && dimensions.height <= limits.maxHeight
    && dimensions.width * dimensions.height <= 40_000_000;
}

function read24(view: DataView, offset: number): number {
  return view.getUint8(offset) + (view.getUint8(offset + 1) << 8) + (view.getUint8(offset + 2) << 16);
}

function jpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const frameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) { offset += 1; continue; }
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset]; offset += 1;
    if (marker === undefined || marker === 0xd9 || marker === 0xda) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if (frameMarkers.has(marker)) return { height: view.getUint16(offset + 3), width: view.getUint16(offset + 5) };
    offset += length;
  }
  return null;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}
