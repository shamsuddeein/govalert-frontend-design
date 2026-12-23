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
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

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
  useEffect(()=>{
    const lastApply=new Map<string,number>();
    const onClick=(e:MouseEvent)=>{
      if (isAnalyticsBlockedPath(location.pathname)) return;
      const a=(e.target as HTMLElement)?.closest?.("a") as HTMLAnchorElement|null;
      if(!a) return;
      if(a.hostname==="t.me") trackEvent("telegram_click",{source_path:location.pathname});
      const ev=a.dataset.analyticsEvent;
      if(ev==="apply_click"){
        const slug=a.dataset.jobSlug||""; const now=Date.now();
        if(now-(lastApply.get(slug)||0)<2000) return;
        lastApply.set(slug,now);
        trackEvent("apply_click",{job_slug:slug,category:a.dataset.jobCategory||"",source_path:location.pathname});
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
    {hydrated && gaId && <script async src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} />}
    {hydrated && (
      <script
        async
        src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7757656673728578"
        crossOrigin="anonymous"
      />
    )}
  </>;
}
