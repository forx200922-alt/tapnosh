import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{html,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#0E1A2B", 800: "#263140", 700: "#3E4855", 600: "#565F6B", 500: "#868C95", 300: "#B7BABF", 200: "#CFD1D5", 100: "#E7E8EA", 50: "#F3F4F4" },
        gold: { DEFAULT: "#D99A2B", light: "#F0B54A", 700: "#986C1E", 600: "#AE7B22", 300: "#E8C280", 200: "#F0D7AA", 100: "#F7EBD5", 50: "#FBF5EA" },
        cream: "#FAF7F0", line: "#E4E0D6", "ink-muted": "#5B6573",
        success: { DEFAULT: "#17794E", tint: "#E3F3EA" },
        warning: { DEFAULT: "#9A5B00", tint: "#FDF0D8" },
        danger: { DEFAULT: "#B03225", tint: "#FBE4E1" },
      },
    },
  },
  plugins: [],
} satisfies Config;
