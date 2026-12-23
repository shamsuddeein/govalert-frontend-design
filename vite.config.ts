import { defineConfig, type LovableViteTanstackOptions } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // Forwarded directly to nitro() at runtime; the wrapper's TS options type omits preset-specific keys like `vercel`.
  nitro: {
    preset: "vercel",
    vercel: {
      functions: {
        runtime: "nodejs22.x",
      },
    },
  } as LovableViteTanstackOptions["nitro"],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // Only VITE_* vars are exposed to the browser bundle. NEXT_PUBLIC_* was
    // removed so a secret accidentally given that prefix cannot ship to
    // clients; public values must use VITE_* names (see .env.example).
    envPrefix: ['VITE_'],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes("node_modules/react/") ||
              id.includes("node_modules/react-dom/") ||
              id.includes("node_modules/scheduler/")
            ) {
              return "react-vendor";
            }
            if (id.includes("node_modules/recharts")) {
              return "recharts-vendor";
            }
            if (id.includes("node_modules/lucide-react/")) {
              return "lucide-vendor";
            }
            if (id.includes("node_modules/d3-") || id.includes("node_modules/lodash")) {
              return "charts-utils";
            }
          },
        },
      },
    },
  },
});
