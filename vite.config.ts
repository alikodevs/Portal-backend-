import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || "http://127.0.0.1:3000";
  return {
    server: {
      host: "::",
      port: 8080,
      fs: {
        deny: [".env", ".env.*", "*.{crt,pem,key}", "**/.git/**", "**/.secrets/**"],
      },
      headers: {
        "Cache-Control": "no-store",
      },
      proxy: {
        "/api": {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
    optimizeDeps: {
      force: true,
    },
    // The optional tagger scans outside the workspace on Windows and can prevent Vite from starting.
    plugins: [react()],
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 2000,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
