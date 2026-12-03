import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/panel",
  base: "/panel/",
  plugins: [react()],
  build: { outDir: "../../dist/panel", emptyOutDir: true },
});
