import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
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
