/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt": a new version waits until the user accepts, so an open check-in form is never reloaded mid-entry.
      registerType: "prompt",
      includeAssets: ["apple-touch-icon.png", "brand/*.png", "notification-click.js"],
      manifest: {
        id: "/",
        name: "Amberstone Check-ins",
        short_name: "Check-ins",
        description: "Visitor check-in and lead management for Amberstone reception.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any",
        background_color: "#f5f9fc",
        theme_color: "#1a9b5c",
        categories: ["business", "productivity"],
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "New check-in", short_name: "Check-in", url: "/check-in", icons: [{ src: "pwa-192x192.png", sizes: "192x192" }] },
          { name: "Dashboard", short_name: "Dashboard", url: "/dashboard", icons: [{ src: "pwa-192x192.png", sizes: "192x192" }] },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,png,svg,ico}"],
        cleanupOutdatedCaches: true,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith("/api/"), handler: "NetworkOnly" }],
        // SW helper that opens the right route when a notification is tapped.
        importScripts: ["notification-click.js"],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { proxy: { "/api": "http://localhost:8000" } },
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test-setup.ts"] },
});
