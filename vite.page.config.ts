import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/page",
  base: "/page/",
  plugins: [preact()],
  build: {
    outDir: "../../dist/page", emptyOutDir: true, manifest: true,
    rollupOptions: {
      input: { main: "index.html", serviceWorker: "service-worker.ts" },
      output: { entryFileNames: (chunk) => chunk.name === "serviceWorker" ? "service-worker.js" : "assets/[name]-[hash].js" },
    },
  },
});
