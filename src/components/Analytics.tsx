import { useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { gaMeasurementId, trackEvent } from "../lib/analytics";
export function SiteAnalytics(){
  const gaId = gaMeasurementId();
  useEffect(()=>{
    const onClick=(e:MouseEvent)=>{
      const a=(e.target as HTMLElement)?.closest?.("a") as HTMLAnchorElement|null;
      if(!a) return;
      if(a.hostname==="t.me") trackEvent("telegram_click",{source_path:location.pathname});
      const ev=a.dataset.analyticsEvent;
      if(ev==="apply_click") trackEvent("apply_click",{job_slug:a.dataset.jobSlug||"",category:a.dataset.jobCategory||"",source_path:location.pathname});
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
