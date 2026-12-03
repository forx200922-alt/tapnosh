import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/page",
  base: "/page/",
  plugins: [preact()],
  build: { outDir: "../../dist/page", emptyOutDir: true },
});
