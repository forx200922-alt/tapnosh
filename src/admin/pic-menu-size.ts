import { PIC_MENU_MAX_IMAGE_HEIGHT } from "../shared/constants";

/** Fit the complete page into a server-compatible canvas without cropping. */
export function picMenuCanvasSize(sourceWidth: number, sourceHeight: number, width: 480 | 960) {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("image_prepare_failed");
  }
  const height = Math.max(1, Math.min(PIC_MENU_MAX_IMAGE_HEIGHT, Math.round(width * sourceHeight / sourceWidth)));
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = Math.max(1, Math.min(width, Math.round(sourceWidth * scale)));
  const drawHeight = Math.max(1, Math.min(height, Math.round(sourceHeight * scale)));
  return { width, height, drawWidth, drawHeight, x: Math.floor((width - drawWidth) / 2), y: Math.floor((height - drawHeight) / 2) };
}
