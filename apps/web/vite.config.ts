import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API runs on its own port; in production Netlify proxies /api to it, on the
// same origin (netlify.toml), so the API needs no CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
