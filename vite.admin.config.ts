import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/admin",
  base: "/admin/",
  plugins: [react()],
  build: { outDir: "../../dist/admin", emptyOutDir: true },
});
