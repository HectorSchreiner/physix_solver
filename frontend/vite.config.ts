import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, API and page images come from the FastAPI server (uv run physix).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/figures": "http://127.0.0.1:8000",
    },
  },
});
