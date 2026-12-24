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
    // Migration/backfill tests run real SQLite migrations and
    // concurrent-connection scenarios; several legitimately take
    // 5-15s on CI runners. Default 5s caused repeated CI failures
    // (386/387 passing, one timeout) on 24 Dec 2026.
    testTimeout: 30000,
    include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts"],
  },
});
