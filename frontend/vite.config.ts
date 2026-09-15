import path from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { brand } from "./src/config/brand";

const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const brandIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#2563eb"/><text x="16" y="22" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="white" text-anchor="middle">${escapeHtml(brand.logoLetter)}</text></svg>`;

export default defineConfig({
  plugins: [react(), {
    name: "display-brand",
    transformIndexHtml: (html) => html
      .replace("__DISPLAY_BRAND__", escapeHtml(brand.name))
      .replace("__DISPLAY_ICON__", `data:image/svg+xml,${encodeURIComponent(brandIcon)}`),
  }],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    exclude: ["**/node_modules/**", "**/e2e/**"],
  },
});
