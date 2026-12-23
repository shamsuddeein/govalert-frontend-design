import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Nav, Footer } from "../components/layout";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { GoogleAuthButton } from "../lib/googleAuth";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

function safeRedirectTarget(raw: unknown): string {
  const s = String(raw || "").trim();
  if (/^\/(?!\/)/.test(s) && !s.startsWith("/sign-in") && !s.startsWith("/register")) {
    return s;
  }
  return "/dashboard";
}

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" && search.redirect ? search.redirect : undefined,
  }),
  component: SignInPage,
});

function SignInPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const nextPath = safeRedirectTarget(redirect);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const googleWrapRef = useRef<HTMLDivElement>(null);
  const [googleReady, setGoogleReady] = useState(false);
  useEffect(() => {
    const wrap = googleWrapRef.current;
    if (!wrap) return;
    const check = () => {
      if (wrap.querySelector("[data-google-fallback]")) { setGoogleReady(true); return; }
      const iframe = wrap.querySelector("iframe");
      if (!iframe) {
        setGoogleReady(false);
        return;
      }
      const rect = iframe.getBoundingClientRect();
      setGoogleReady(rect.width > 10 && rect.height > 10);
    };
    check();
    const timer = setInterval(check, 400);
    const stopTimer = setTimeout(() => clearInterval(timer), 15000);
    const observer = new MutationObserver(check);
    observer.observe(wrap, { childList: true, subtree: true });
    return () => { observer.disconnect(); clearInterval(timer); clearTimeout(stopTimer); };
  }, []);

  const goToNextPath = () => {
    const [pathname, query = ""] = nextPath.split("?");
    const search = Object.fromEntries(new URLSearchParams(query));
    navigate({ to: pathname as any, search: search as any });
  };

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const idToken = hash.get("id_token");
    if (idToken) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      void handleGoogleCredential(idToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleCredential = async (idToken: string) => {
    setGoogleLoading(true);
    setAuthError(null);
    const res = await api.googleAuth(idToken);
    setGoogleLoading(false);
    if (res.tokens) {
      toast.success("Successfully signed in with Google!");
      goToNextPath();
    } else {
      setAuthError(res.error || "Google authentication failed. Please try again.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);

    const res = await api.login(email.trim(), password);
    setLoading(false);

    if (res.tokens) {
      toast.success("Successfully signed in!");
      goToNextPath();
    } else {
      setAuthError(res.error || "Invalid email or password. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Sign In | RecruitmentAlert"
        description="Sign in to your RecruitmentAlert account to manage your saved jobs and keyword alerts."
        canonicalUrl="/sign-in"
        noindex
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-start px-4 sm:px-6 py-8 sm:py-12 md:py-16 outline-none">
        <div className="w-full max-w-md rounded-[18px] bg-card border border-border p-5 sm:p-8 relative flex flex-col items-center shadow-sm">
          <div className="self-start mb-4">
            <BackButton to="/" label="Back to Home" />
          </div>
          <div className="flex items-center gap-2 mb-5 select-none">
            <span className="text-xl font-extrabold tracking-tight text-primary">
              RecruitmentAlert
            </span>
          </div>

          <div className="text-center w-full mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Sign in to RecruitmentAlert
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Save jobs, track deadlines, and manage your keyword alerts in one place.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="w-full space-y-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="signin-email" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Email
              </label>
              <input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                aria-invalid={Boolean(authError)}
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 px-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 transition-all"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="signin-password" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Password
              </label>
              <div className="relative">
                <input
                  id="signin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  aria-invalid={Boolean(authError)}
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 pl-3 pr-12 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 transition-all"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-[8px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="flex justify-end pt-0.5">
                <Link
                  to="/forgot-password"
                  search={{ token: "" }}
                  className="inline-flex min-h-[44px] items-center text-xs text-primary hover:underline font-medium"
                >
                  Forgot password? ›
                </Link>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive text-center"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full min-h-[44px] inline-flex items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {googleReady ? (
            <div className="my-5 flex w-full items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">or</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          ) : null}

          <div ref={googleWrapRef} className="w-full flex justify-center" style={googleReady ? undefined : { height: 44, overflow: "hidden", opacity: 0 }}>
            <GoogleAuthButton onCredential={handleGoogleCredential} text="signin_with" disabled={googleLoading || loading} />
          </div>

          <div className="mt-7 w-full border-t border-border pt-5 text-center text-[13px] text-muted-foreground">
            No account?{" "}
            <Link
              to="/register"
              search={{ redirect: redirect || "" }}
              className="font-semibold text-primary hover:underline"
            >
              Create one ›
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
