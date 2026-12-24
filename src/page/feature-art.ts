import { h } from "preact";

const FEATURES: Record<string, { color: string; src: string }> = {
  google_review: { color: "#e6aa45", src: "/page/icons8/color/features/google_review.png" },
  wifi: { color: "#64b6d7", src: "/page/icons8/color/features/wifi.png" },
  menu: { color: "#e8ab53", src: "/page/icons8/color/features/menu.png" },
  pic_menu: { color: "#d99b65", src: "/page/icons8/color/features/pic_menu.png" },
  games: { color: "#a48cdb", src: "/page/icons8/color/features/games.png" },
  kids_corner: { color: "#dc87af", src: "/page/icons8/color/features/kids_corner.png" },
  daily_spin: { color: "#e59070", src: "/page/icons8/color/features/daily_spin.png" },
  daily_challenge: { color: "#df9477", src: "/page/icons8/color/features/daily_challenge.png" },
  table_trivia: { color: "#70b8d8", src: "/page/icons8/color/features/table_trivia.png" },
  deals: { color: "#69ba94", src: "/page/icons8/color/features/deals.png" },
  find_your_taste: { color: "#75ba99", src: "/page/icons8/color/features/find_your_taste.png" },
  testimonials: { color: "#d88fa9", src: "/page/icons8/color/features/testimonials.png" },
  split_bill: { color: "#d5ae6d", src: "/page/icons8/color/features/split_bill.png" },
  payment_details: { color: "#87a9d0", src: "/page/icons8/color/features/payment_details.png" },
  feedback: { color: "#d88fa9", src: "/page/icons8/color/features/feedback.png" },
};

export function FeatureArt({ feature }: { feature: string }) {
  const art = FEATURES[feature] ?? FEATURES.menu!;
  return h("img", { class: "feature-art", src: art.src, alt: "", width: 80, height: 56, loading: "lazy", decoding: "async", style: { backgroundColor: art.color } });
}
