import React, { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    google?: any;
  }
}

export const GOOGLE_CLIENT_ID =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_GOOGLE_CLIENT_ID) ||
  "161621432417-5tghsaflem2av3tm1njlmt252d04eahr.apps.googleusercontent.com";

export function loadGoogleGsiScript(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const existingScript = document.getElementById("google-gsi-script") as HTMLScriptElement | null;
    if (existingScript) {
      if (existingScript.dataset.loaded === "true" || existingScript.dataset.failed === "true") {
        resolve();
        return;
      }
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener("error", () => resolve(), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = "google-gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => {
      script.dataset.failed = "true";
      resolve();
    };
    document.head.appendChild(script);
  });
}

interface GoogleAuthButtonProps {
  onCredential: (idToken: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with";
  disabled?: boolean;
}

export function GoogleAuthButton({ onCredential, text = "continue_with", disabled }: GoogleAuthButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const lastWidthRef = useRef<number>(0);
  // Show our own Google button from the first paint. Google's iframe can
  // take seconds on slow connections; hiding the area until it arrives made
  // the register page look as if Google sign-up did not exist and shifted
  // the form when it finally appeared. The own button uses the redirect
  // flow; once the GIS iframe is really rendered it replaces it in the
  // same fixed-height slot, so there is no layout shift either way.
  const [gisReady, setGisReady] = useState(false);
  useEffect(() => {
    if (gisReady) return;
    const check = () => {
      const iframe = containerRef.current?.querySelector("iframe");
      const rect = iframe?.getBoundingClientRect();
      if (rect && rect.width > 10 && rect.height > 10) setGisReady(true);
    };
    check();
    const timer = setInterval(check, 200);
    const stop = setTimeout(() => clearInterval(timer), 15000);
    return () => { clearInterval(timer); clearTimeout(stop); };
  }, [gisReady]);

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let isMounted = true;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    const renderBtn = (force = false) => {
      if (!isMounted || !window.google?.accounts?.id || !containerRef.current) return;

      const parent = containerRef.current.parentElement;
      const availableWidth = parent ? parent.clientWidth : 320;
      // Google GIS accepts width integers between 200 and 400
      const buttonWidth = Math.round(Math.min(Math.max(availableWidth, 200), 400));
      if (!force && buttonWidth === lastWidthRef.current) return;
      lastWidthRef.current = buttonWidth;

      try {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response: { credential?: string }) => {
            if (response?.credential) {
              callbackRef.current(response.credential);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        containerRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: text,
          shape: "rectangular",
          logo_alignment: "left",
          width: buttonWidth,
        });
      } catch (err) {
        console.error("Google GIS initialization error:", err);
      }
    };

    loadGoogleGsiScript().then(() => {
      renderBtn(true);
    });

    const observerTarget = containerRef.current?.parentElement;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderBtn(false), 150);
    });

    if (observerTarget) {
      resizeObserver.observe(observerTarget);
    }

    return () => {
      isMounted = false;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeObserver.disconnect();
    };
  }, [text]);

  return (
    <div className={`relative w-full flex justify-center my-3 h-[44px] max-w-full overflow-hidden ${disabled ? "opacity-50 pointer-events-none" : ""}`}>
      <div ref={containerRef} aria-hidden={!gisReady} className="absolute inset-0 w-full flex items-center justify-center max-w-full [&_iframe]:!max-w-full [&_iframe]:!box-border" style={gisReady ? undefined : { visibility: "hidden" }} />
      {!gisReady ? (
        <button type="button" data-google-fallback="true" disabled={disabled} onClick={() => startGoogleRedirect()} className="relative w-full max-w-[400px] h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-border bg-background text-sm font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-4.8C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 4.8C36.9 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z"/></svg> Continue with Google
        </button>
      ) : null}
    </div>
  );
}

export function initializeGoogleAuth(onCredential: (idToken: string) => void) {
  loadGoogleGsiScript().then(() => {
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response: { credential?: string }) => {
        if (response?.credential) {
          onCredential(response.credential);
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });
  });
}

export function triggerGoogleSignIn(onCredential: (idToken: string) => void) {
  loadGoogleGsiScript().then(() => {
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response: { credential?: string }) => {
        if (response?.credential) {
          onCredential(response.credential);
        }
      },
    });
    window.google.accounts.id.prompt();
  });
}

export function startGoogleRedirect() {
  const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
  try { sessionStorage.setItem("google_oauth_nonce", nonce); } catch {}
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: window.location.origin + window.location.pathname,
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    prompt: "select_account",
  });
  window.location.href = "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString();
}
