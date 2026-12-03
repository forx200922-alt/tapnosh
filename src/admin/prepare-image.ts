export type ImageKind = "logo" | "cover" | "dish" | "deal" | "pic_menu" | "payment_qr";
export type PreparedImage = { width: 480 | 960 | 1440; file: File };

export async function prepareImage(file: File, kind: ImageKind, focus = { x: 0.5, y: 0.5 }): Promise<PreparedImage[]> {
  const source = await createImageBitmap(file, { imageOrientation: "from-image" });
  const widths: Array<480 | 960 | 1440> = kind === "cover" ? [960, 1440] : [480, 960];
  try {
    return await Promise.all(widths.map(async (width) => {
      const ratio = kind === "cover" ? 2 : kind === "dish" ? 3 / 4 : kind === "deal" ? 16 / 9 : source.width / source.height;
      const targetHeight = Math.max(1, Math.round(width / ratio));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = targetHeight;
      const context = canvas.getContext("2d");
      if (context === null) throw new Error("Image could not be prepared.");
      const cropWidth = Math.min(source.width, source.height * ratio);
      const cropHeight = Math.min(source.height, source.width / ratio);
      const cropX = Math.max(0, Math.min(source.width - cropWidth, (source.width - cropWidth) * focus.x));
      const cropY = Math.max(0, Math.min(source.height - cropHeight, (source.height - cropHeight) * focus.y));
      context.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result === null ? reject(new Error("Image could not be prepared.")) : resolve(result), "image/webp", 0.8));
      return { width, file: new File([blob], `${kind}-${width}.webp`, { type: "image/webp", lastModified: Date.now() }) };
    }));
  } finally { source.close(); }
}
