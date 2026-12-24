import type PhotoSwipe from "photoswipe";

type GalleryImage = { src: string; alt: string };

/** Load PhotoSwipe and image metadata only after a diner opens an image. */
export async function openImageViewer(images: GalleryImage[], index: number): Promise<void> {
  if (images.length === 0 || index < 0 || index >= images.length) return;
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  try {
    const [module] = await Promise.all([import("photoswipe"), import("photoswipe/style.css")]);
    const dimensions = await Promise.all(images.map(async ({ src }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return { width: image.naturalWidth, height: image.naturalHeight };
    }));
    const PhotoSwipeConstructor: typeof PhotoSwipe = module.default;
    const viewer = new PhotoSwipeConstructor({
      dataSource: images.map((image, imageIndex) => ({ ...image, ...dimensions[imageIndex] })),
      index,
      showHideAnimationType: "none",
      escKey: true,
      trapFocus: true,
      returnFocus: true,
    });
    viewer.on("afterInit", () => {
      viewer.element?.setAttribute("aria-label", images[index]!.alt);
      viewer.element?.focus();
    });
    viewer.on("destroy", () => { if (trigger?.isConnected) trigger.focus(); });
    const historyKey = "__tapnosh_photo_swipe";
    const previousState = window.history.state !== null && typeof window.history.state === "object" ? window.history.state as Record<string, unknown> : {};
    window.history.pushState({ ...previousState, [historyKey]: true }, "");
    let popped = false;
    const onPopState = () => {
      popped = true;
      viewer.close();
      viewer.destroy();
      viewer.element?.remove();
    };
    window.addEventListener("popstate", onPopState);
    viewer.on("close", () => {
      window.removeEventListener("popstate", onPopState);
      const state = window.history.state;
      if (!popped && state !== null && typeof state === "object" && historyKey in state) window.history.back();
    });
    viewer.init();
  } catch {
    // A missing or corrupt image should not break the diner page.
  }
}
