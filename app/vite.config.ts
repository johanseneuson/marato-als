import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Two pages: the dashboard (/) and the landing page (/landing/).
      input: {
        main: fileURLToPath(new URL("index.html", import.meta.url)),
        landing: fileURLToPath(new URL("landing/index.html", import.meta.url)),
      },
    },
  },
  server: {
    port: 5173,
    // Phone access goes through a cloudflared quick tunnel (https://*.trycloudflare.com).
    allowedHosts: [".trycloudflare.com"],
    proxy: {
      "/api": "http://localhost:8000",
      "/necksense": {
        target: `http://localhost:${process.env.NECKSENSE_PORT || 5176}`,
        rewrite: (p) => p.replace(/^\/necksense/, ""),
      },
    },
    fs: { allow: [".."] },
  },
});
