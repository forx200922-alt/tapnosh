import { IMAGE_KIND_MAX_BYTES, IMAGE_LIMITS } from "../shared/constants";
import { ACCEPTED_IMAGE_TYPES } from "../shared/image-validation";
import { nowTimestamp } from "../shared/time";
import { picMenuCanvasSize } from "./pic-menu-size";
export type ImageKind = "logo" | "cover" | "dish" | "deal" | "pic_menu" | "payment_qr";
export type PreparedImage = { width: 480 | 960 | 512 | 1600; file: File };

export async function prepareImage(file: File, kind: ImageKind, focus = { x: 0.5, y: 0.5 }): Promise<PreparedImage[]> {
  if (file.size > IMAGE_LIMITS.originalBytes) throw new Error("image_original_too_large");
  if (!ACCEPTED_IMAGE_TYPES.some((type) => type === file.type)) throw new Error("image_type_invalid");
  let source: ImageBitmap;
  try { source = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error("image_prepare_failed"); }
  const minimum = kind === "logo" ? { width: 500, height: 500 } : kind === "cover" ? { width: 1600, height: 600 }
    : kind === "pic_menu" || kind === "dish" ? { width: 1, height: 1 }
      : kind === "deal" ? { width: 960, height: 540 } : { width: 512, height: 512 };
  if (source.width < minimum.width || source.height < minimum.height) { source.close(); throw new Error("image_dimensions_too_small"); }
  const widths: PreparedImage["width"][] = kind === "logo" ? [IMAGE_LIMITS.logoWidth] : kind === "cover" ? [IMAGE_LIMITS.coverWidth] : [480, 960];
  try {
    return await Promise.all(widths.map(async (width) => {
      if (kind === "pic_menu" && (width === 480 || width === 960)) {
        const size = picMenuCanvasSize(source.width, source.height, width);
        const canvas = document.createElement("canvas");
        canvas.width = size.width; canvas.height = size.height;
        try {
          const context = canvas.getContext("2d");
          if (context === null) throw new Error("image_prepare_failed");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(source, size.x, size.y, size.drawWidth, size.drawHeight);
          const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result === null ? reject(new Error("image_prepare_failed")) : resolve(result), "image/webp", IMAGE_LIMITS.quality));
          if (blob.type !== "image/webp") throw new Error("image_prepare_failed");
          if (blob.size > IMAGE_KIND_MAX_BYTES[kind]) throw new Error("image_compressed_too_large");
          return { width, file: new File([blob], `${kind}-${width}.webp`, { type: "image/webp", lastModified: nowTimestamp() }) };
        } finally { canvas.width = canvas.height = 0; }
      }
      const ratio = kind === "logo" ? 1 : kind === "cover" ? IMAGE_LIMITS.coverWidth / IMAGE_LIMITS.coverHeight : kind === "dish" ? 3 / 4 : kind === "deal" ? 16 / 9 : source.width / source.height;
      // The upload API validates exact variant widths, including when the
      // accepted original is narrower than the larger output variant.
      const targetWidth = kind === "cover" ? IMAGE_LIMITS.coverWidth : width;
      const targetHeight = Math.max(1, Math.round(targetWidth / ratio));
      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const context = canvas.getContext("2d");
      if (context === null) throw new Error("image_prepare_failed");
      const cropWidth = Math.min(source.width, source.height * ratio);
      const cropHeight = Math.min(source.height, source.width / ratio);
      const cropX = Math.max(0, Math.min(source.width - cropWidth, (source.width - cropWidth) * focus.x));
      const cropY = Math.max(0, Math.min(source.height - cropHeight, (source.height - cropHeight) * focus.y));
      context.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result === null ? reject(new Error("image_prepare_failed")) : resolve(result), "image/webp", IMAGE_LIMITS.quality));
      if (blob.type !== "image/webp") throw new Error("image_prepare_failed");
      if (blob.size > IMAGE_KIND_MAX_BYTES[kind]) throw new Error("image_compressed_too_large");
      canvas.width = canvas.height = 0;
      return { width, file: new File([blob], `${kind}-${width}.webp`, { type: "image/webp", lastModified: nowTimestamp() }) };
    }));
  } finally { source.close(); }
}
