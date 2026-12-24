import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import {
  collectFirstParty,
  gaMeasurementId,
  isAnalyticsBlockedPath,
  scrubAnalyticsPath,
  scrubAnalyticsUrl,
  trackEvent,
  trackLinkedInConversion,
  LINKEDIN_CONVERSION_IDS,
} from "../lib/analytics";

// GA is configured once per page load, with automatic page_view disabled:
// the automatic hit would send the full URL (including any ?token=...).
// Every page_view below is sent manually with a scrubbed path/location.
let gaConfiguredFor = "";

function ensureGtag(gaId: string) {
  const w: any = window;
  w.dataLayer = w.dataLayer || [];
  if (typeof w.gtag !== "function") {
    w.gtag = function gtag() {
      w.dataLayer.push(arguments);
    };
  }
  if (gaConfiguredFor !== gaId) {
    gaConfiguredFor = gaId;
    w.gtag("js", new Date());
    w.gtag("config", gaId, {
      anonymize_ip: true,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
  }
  return w.gtag as (...args: unknown[]) => void;
}

// LinkedIn Insight Tag (Partner ID 10376346): loaded once, after hydration
// and the same idle/interaction gate as GA/AdSense, so it never blocks
// rendering. Event conversions (Telegram/Apply clicks, see the click
// handler below) queue through trackLinkedInConversion if a click lands
// before this gate opens; no user data is sent.
// The module flag plus the existing-script check prevent duplicates across
// route changes and React remounts within a page load.
const LINKEDIN_PARTNER_ID = "10376346";
const LINKEDIN_INSIGHT_SRC =
  "https://snap.licdn.com/li.lms-analytics/insight.min.js";
let linkedInTagStarted = false;

function ensureLinkedInInsightTag() {
  if (linkedInTagStarted) return;
  // Never load on URLs carrying preview/token-like query params: the tag
  // reports the page URL to LinkedIn, and those values must not leave here.
  if (
    /(?:^|[?&])(?:preview|preview_token|token|code|secret|password|credential|session|otp|reset|unsubscribe|api[_-]?key)=/i.test(
      location.search,
    )
  ) {
    return;
  }
  linkedInTagStarted = true;
  const w: any = window;
  w._linkedin_partner_id = LINKEDIN_PARTNER_ID;
  w._linkedin_data_partner_ids = w._linkedin_data_partner_ids || [];
  if (!w._linkedin_data_partner_ids.includes(LINKEDIN_PARTNER_ID)) {
    w._linkedin_data_partner_ids.push(LINKEDIN_PARTNER_ID);
  }
  // Preserve an existing lintrk queue: trackLinkedInConversion may have
  // created the stub and queued a conversion click before this gate opened.
  if (typeof w.lintrk !== "function") {
    w.lintrk = function lintrk(...args: unknown[]) {
      w.lintrk.q.push(args);
    };
    w.lintrk.q = [];
  } else if (!Array.isArray(w.lintrk.q)) {
    w.lintrk.q = [];
  }
  if (document.querySelector(`script[src="${LINKEDIN_INSIGHT_SRC}"]`)) return;
  const script = document.createElement("script");
  script.type = "text/javascript";
  script.async = true;
  script.src = LINKEDIN_INSIGHT_SRC;
  const firstScript = document.getElementsByTagName("script")[0];
  if (firstScript?.parentNode) {
    firstScript.parentNode.insertBefore(script, firstScript);
  } else {
    document.head.appendChild(script);
  }
}

// Vercel Analytics / Speed Insights beforeSend: cancel on admin/auth paths,
// otherwise strip query/hash so tokens in URLs never leave the browser.
function scrubBeforeSend(event: { url: string }) {
  try {
    const url = new URL(event.url);
    if (isAnalyticsBlockedPath(url.pathname)) return null;
    return { ...event, url: scrubAnalyticsUrl(event.url) };
  } catch {
    return null;
  }
}

export function SiteAnalytics(){
  const gaId = gaMeasurementId();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const blocked = isAnalyticsBlockedPath(pathname);
  const [thirdPartyReady, setThirdPartyReady] = useState(false);

  useEffect(() => {
    if (blocked || thirdPartyReady) return;
    let done = false;
    let timeoutId: number | null = null;
    let idleId: number | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const activate = () => {
      if (done) return;
      done = true;
      setThirdPartyReady(true);
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener("pointerdown", activate);
      window.removeEventListener("keydown", activate);
      window.removeEventListener("touchstart", activate);
      window.removeEventListener("scroll", activate);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (idleId !== null && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleId);
      }
    };

    window.addEventListener("pointerdown", activate, { passive: true, once: true });
    window.addEventListener("keydown", activate, { passive: true, once: true });
    window.addEventListener("touchstart", activate, { passive: true, once: true });
    window.addEventListener("scroll", activate, { passive: true, once: true });

    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(activate, { timeout: 1800 });
    } else {
      timeoutId = window.setTimeout(activate, 1400);
    }

    return cleanup;
  }, [blocked, thirdPartyReady]);

  useEffect(()=>{
    if (blocked) return;
    collectFirstParty("page_view");
    if (gaId) {
      try {
        const gtag = ensureGtag(gaId);
        gtag("event","page_view",{
          page_path: scrubAnalyticsPath(pathname),
          page_location: `${location.origin}${scrubAnalyticsPath(pathname)}`,
          page_title: document.title,
        });
      } catch {}
    }
  },[pathname, blocked, gaId]);
  useEffect(() => {
    if (blocked || !thirdPartyReady) return;
    try {
      ensureLinkedInInsightTag();
    } catch {}
  }, [blocked, thirdPartyReady]);
  useEffect(()=>{
    const lastApply=new Map<string,number>();
    const onClick=(e:MouseEvent)=>{
      if (isAnalyticsBlockedPath(location.pathname)) return;
      const a=(e.target as HTMLElement)?.closest?.("a") as HTMLAnchorElement|null;
      if(!a) return;
      const ev=a.dataset.analyticsEvent;
      // Telegram join/channel links site-wide (t.me, excluding share
      // intents) plus any link explicitly marked telegram_click.
      const isTelegramShare=a.hostname==="t.me" && a.pathname.startsWith("/share");
      if(!isTelegramShare && ((a.hostname==="t.me") || ev==="telegram_click")){
        trackEvent("telegram_click",{source_path:location.pathname,job_slug:a.dataset.jobSlug||"",category:a.dataset.jobCategory||"",placement:a.dataset.placement||"site_link"});
        trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.telegramClick);
      }
      // Apply = only elements the job page marks apply_click: the primary
      // official-apply CTA, distinct final application-route links, and
      // application-track links. Internal/agency navigation is not marked.
      if(ev==="apply_click"){
        const slug=a.dataset.jobSlug||""; const now=Date.now();
        if(now-(lastApply.get(slug)||0)<2000) return;
        lastApply.set(slug,now);
        trackEvent("apply_click",{job_slug:slug,category:a.dataset.jobCategory||"",source_path:location.pathname});
        trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.applyClick);
      }
    };
    document.addEventListener("click",onClick);
    return ()=>document.removeEventListener("click",onClick);
  },[]);
  // On admin/auth pages render no analytics at all: no GA script, no AdSense,
  // no Vercel Analytics, no Speed Insights. Load third-party scripts only after
  // React hydration so external scripts never mutate <head>/<body> pre-hydration.
  if (blocked) return null;
  return <>
    <Analytics beforeSend={scrubBeforeSend as any} />
    <SpeedInsights beforeSend={scrubBeforeSend as any} />
    {thirdPartyReady && gaId && <script async src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} />}
    {thirdPartyReady && (
      <script
        async
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7757656673728578"
        crossOrigin="anonymous"
      />
    )}
    {/* LinkedIn Insight Tag noscript pixel (Partner ID 10376346). Rendered
        only on non-blocked public pages; with JS enabled the browser treats
        noscript content as inert text, so this never double-fires with the
        JS tag above. */}
    <noscript
      dangerouslySetInnerHTML={{
        __html:
          '<img height="1" width="1" style="display:none;" alt="" src="https://px.ads.linkedin.com/collect/?pid=10376346&fmt=gif" />',
      }}
    />
  </>;
}
