import { defineConfig } from "vitest/config";
import path from "node:path";

// Standalone Vitest config: intentionally does NOT load vite.config.ts,
// whose TanStack Start plugin (via @lovable.dev/vite-tanstack-config)
// crashes Vitest 4 at startup with
// "TypeError: defineCacheKeyGenerator is not a function"
// in @tanstack/start-plugin-core configureVitest.
// Unit tests only need module resolution + the @ alias.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts"],
  },
});
