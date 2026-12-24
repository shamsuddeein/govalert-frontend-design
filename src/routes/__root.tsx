import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState, lazy, Suspense, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Nav, Footer, SiteChromeProvider, parseSiteConfigPayload } from "../components/layout";
import { fetchPublicSeoVerificationForSsr, fetchSiteChromeForSsr } from "../lib/ssr-data";

const LazyToaster = lazy(() =>
  import("../components/ui/sonner").then((m) => ({ default: m.Toaster })),
);
const LazyPwaInstallPrompt = lazy(() =>
  import("../components/PwaInstallPrompt").then((m) => ({ default: m.PwaInstallPrompt })),
);
const LazySiteAnalytics = lazy(() =>
  import("../components/Analytics").then((m) => ({ default: m.SiteAnalytics })),
);

// Bing Webmaster Tools verification: set VITE_BING_SITE_VERIFICATION in
// Vercel to the msvalidate.01 value from Bing, then redeploy. No token is
// hard-coded because it must come from the site owner's Bing account.
const bingSiteVerification =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_BING_SITE_VERIFICATION) || "";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* React 19 hoists these into <head>, so the 404 page — which has
          no SeoHead of its own, finally carries a title. The status is
          already a real 404 from the router. */}
      <title>Page Not Found | RecruitmentAlert</title>
      <meta name="robots" content="noindex" />
      <Nav /><main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 outline-none">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
          <Link
            to="/jobs"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Browse Jobs
          </Link>
          <Link
            to="/agencies"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Agencies
          </Link>
          <Link
            to="/search"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
          >
            Search
          </Link>
        </div>
      </div>
    </main><Footer /></div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error("Root Route Error:", error);
  const router = useRouter();
  const errorMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  const isChunkError =
    Boolean(errorMessage) &&
    (errorMessage.toLowerCase().includes("dynamically imported module") ||
      errorMessage.toLowerCase().includes("failed to fetch") ||
      errorMessage.toLowerCase().includes("importing a module script failed"));

  const handleTryAgain = () => {
    if (isChunkError) {
      window.location.href = window.location.pathname + "?v=" + Date.now();
    } else {
      router.invalidate();
      reset();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-sans">
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 py-12 outline-none">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-bold tracking-tight text-foreground font-sans">
            {isChunkError ? "New Version Available" : "This page didn't load"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground font-sans">
            {isChunkError
              ? "RecruitmentAlert was updated with new features. Please reload the page to get the latest version."
              : "Something went wrong on our end. You can try refreshing or head back home."}
          </p>
          {import.meta.env.DEV && errorMessage && (
            <div className="mt-3 p-3 text-xs font-mono text-destructive bg-destructive/10 rounded-[8px] border border-destructive/30 text-left overflow-auto max-h-32">
              {errorMessage}
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3 font-sans">
            <button
              type="button"
              onClick={handleTryAgain}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
            >
              {isChunkError ? "Reload Page" : "Try again"}
            </button>
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Go home
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    const [seoVerification, siteConfig] = await Promise.all([
      fetchPublicSeoVerificationForSsr(),
      fetchSiteChromeForSsr().catch(() => null),
    ]);
    return { seoVerification, siteConfig };
  },
  staleTime: 5 * 60_000,
  head: ({ loaderData }) => {
    const googleCode =
      loaderData?.seoVerification?.google !== undefined
        ? loaderData.seoVerification.google
        : "kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk";
    const bingCode = loaderData?.seoVerification?.bing || bingSiteVerification;
    return {
      // Only truly global tags live here. Per-page tags (title, description,
      // robots, canonical, og:title/description/url/type/image and
      // twitter:title/description/image) are rendered by each page's <SeoHead />,
      // so keeping copies here produced duplicate tags in the served HTML.
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "author", content: "RecruitmentAlert" },
        ...(googleCode ? [{ name: "google-site-verification", content: googleCode }] : []),
        ...(bingCode ? [{ name: "msvalidate.01", content: bingCode }] : []),
      { property: "og:site_name", content: "RecruitmentAlert" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@RecruitmentAlertNG" },
      { name: "theme-color", content: "#0a5c38" },
      // Declare native light+dark support so phone browsers do not
      // auto-darken (force-invert) the light theme. Forced dark turned
      // the white agency-logo plates black, hiding dark-text logos
      // (WFP, NSCDC, INEC) on real phones, 24 Dec 2026.
      { name: "color-scheme", content: "light dark" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "RecruitmentAlert" },
    ],
    links: [
      { rel: "manifest", href: "/manifest.json" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", href: "/favicon-32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon-16.png", type: "image/png", sizes: "16x16" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script src="/theme-init.js" />
        <HeadContent />
      </head>
      <body className="overflow-x-clip">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2.5 focus:bg-[#0a5c38] focus:text-white focus:font-semibold focus:rounded-[6px] focus:shadow-xl focus:outline-none focus:ring-2 focus:ring-white"
        >
          Skip to main content
        </a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const loaderData = Route.useLoaderData();
  const initialSiteChrome = useMemo(
    () => (loaderData?.siteConfig ? parseSiteConfigPayload(loaderData.siteConfig) : null),
    [loaderData?.siteConfig],
  );
  const [clientMounted, setClientMounted] = useState(false);

  useEffect(() => {
    setClientMounted(true);
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/service-worker.js", { scope: "/" })
          .then(() => {})
          .catch((err) => {
            console.warn("PWA Service Worker registration failed:", err);
          });
      });
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SiteChromeProvider initialState={initialSiteChrome}>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </SiteChromeProvider>
      {clientMounted ? (
        <Suspense fallback={null}>
          <LazyToaster />
          <LazyPwaInstallPrompt />
          <LazySiteAnalytics />
        </Suspense>
      ) : null}
    </QueryClientProvider>
  );
}

