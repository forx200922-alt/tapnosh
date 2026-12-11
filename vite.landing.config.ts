import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/landing",
  base: "/landing/",
  publicDir: "../../public",
  plugins: [preact()],
  build: { outDir: "../../dist/landing", emptyOutDir: true },
});
