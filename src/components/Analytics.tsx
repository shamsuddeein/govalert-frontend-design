import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { collectFirstParty, gaMeasurementId, trackEvent } from "../lib/analytics";
export function SiteAnalytics(){
  const gaId = gaMeasurementId();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const firstPath = useRef(true);
  useEffect(()=>{
    collectFirstParty("page_view"); if(firstPath.current){ firstPath.current=false; return; }
    const w:any = window;
    try { if (typeof w.gtag === "function") w.gtag("event","page_view",{page_path:pathname,page_location:location.href,page_title:document.title}); } catch {}
  },[pathname]);
  useEffect(()=>{
    const lastApply=new Map<string,number>();
    const onClick=(e:MouseEvent)=>{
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
  return <>
    <Analytics />
    <SpeedInsights />
    {gaId && <>
      <script async src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} />
      <script dangerouslySetInnerHTML={{__html:`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}} />
    </>}
  </>;
}
