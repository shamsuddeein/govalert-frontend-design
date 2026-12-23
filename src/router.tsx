import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

function DefaultPending() {
  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <main className="mx-auto w-full max-w-[760px] px-4 sm:px-6 py-12" aria-busy="true">
        <div className="h-8 w-2/3 rounded bg-muted animate-pulse" />
        <div className="mt-4 h-4 w-full rounded bg-muted animate-pulse" />
        <div className="mt-2 h-4 w-5/6 rounded bg-muted animate-pulse" />
        <p className="mt-6 text-sm text-muted-foreground">Loading…</p>
      </main>
    </div>
  );
}

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadDelay: 80,
    defaultPreloadStaleTime: 20_000,
    // Show pending UI quickly instead of leaving the previous page
    // visible at the new URL while a loader runs (stale-page flash).
    defaultPendingMs: 200,
    defaultPendingMinMs: 300,
    defaultPendingComponent: DefaultPending,
  });

  return router;
};
