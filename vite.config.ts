import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Renderer is served from the local loopback interface only.
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5178, strictPort: true },
  preview: { host: "127.0.0.1", port: 4178, strictPort: true },
  build: { outDir: "dist", assetsInlineLimit: 0 },
});
