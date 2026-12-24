import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/help",
  base: "/help/",
  plugins: [react()],
  build: { outDir: "../../dist/help", emptyOutDir: true },
});
