import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "/static/",
  plugins: [react()],
  build: {
    outDir: resolve(projectDir, "../frontend_static"),
    emptyOutDir: true,
    assetsDir: "assets",
  },
  server: {
    proxy: {
      "/health": "http://127.0.0.1:8000",
      "/ingest": "http://127.0.0.1:8000",
      "/analyze": "http://127.0.0.1:8000",
      "/profile": "http://127.0.0.1:8000",
      "/workspace": "http://127.0.0.1:8000",
      "/oauth": "http://127.0.0.1:8000",
    },
  },
});
