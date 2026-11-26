import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The dev server proxies /api to the FastAPI backend, so the phone/laptop only
// needs to reach one address. `npm run dev -- --host` exposes it on your LAN.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": { target: process.env.WINGIT_API ?? "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
});
