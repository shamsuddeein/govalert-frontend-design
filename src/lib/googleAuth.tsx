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
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      const iframe = containerRef.current?.querySelector("iframe");
      const rect = iframe?.getBoundingClientRect();
      if (!rect || rect.width <= 10 || rect.height <= 10) setFallback(true);
    }, 4000);
    return () => clearTimeout(t);
  }, []);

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
    <div className={`w-full flex justify-center my-3 min-h-[44px] max-w-full overflow-hidden ${disabled ? "opacity-50 pointer-events-none" : ""}`}>
      <div ref={containerRef} className="w-full flex justify-center max-w-full [&_iframe]:!max-w-full [&_iframe]:!box-border" style={fallback ? { display: "none" } : undefined} />
      {fallback ? (
        <button type="button" data-google-fallback="true" disabled={disabled} onClick={() => triggerGoogleSignIn(callbackRef.current)} className="w-full max-w-[400px] min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-border bg-background text-sm font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer">
          <span aria-hidden="true" className="font-bold">G</span> Continue with Google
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
