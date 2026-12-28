import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({ plugins: [react()], server: { port: 5420, strictPort: true, proxy: { "/api": "http://127.0.0.1:4420", "/files": "http://127.0.0.1:4420" }, watch: { ignored: ["**/src-tauri/**"] } }, build: { target: "safari17", rollupOptions: { input: ["index.html", "render.html"] } }, worker: { format: "es" } });
