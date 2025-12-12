import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { componentTagger } from "lovable-tagger";

// Force the frontend to read env from backend/.env and expose required VITE_* vars
(() => {
  const backendEnv = path.resolve(__dirname, "./backend/.env");
  let backendPort = process.env.BACKEND_PORT || "4000";
  try {
    const raw = fs.readFileSync(backendEnv, "utf-8");
    const m = raw.match(/^\s*BACKEND_PORT\s*=\s*"?(\d+)"?\s*$/m);
    if (m && m[1]) backendPort = m[1];
  } catch {}
  if (!process.env.VITE_BACKEND_CHAT_URL) {
    process.env.VITE_BACKEND_CHAT_URL = `http://localhost:${backendPort}/chat`;
  }
})();

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
