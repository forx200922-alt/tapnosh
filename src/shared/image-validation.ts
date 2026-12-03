export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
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

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}
