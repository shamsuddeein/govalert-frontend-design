import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { adminApi } from "../lib/adminApi";
export const Route = createFileRoute("/admin/analytics")({ component: Page });
const ranges = [["24h","24 hours"],["7d","7 days"],["30d","30 days"]] as const;
function Page(){
 const [range,setRange]=useState("7d"); const [data,setData]=useState<any>(null); const [err,setErr]=useState("");
 useEffect(()=>{ let live=true; setErr("");
  adminApi.getAnalytics(range).then(d=>{if(live)setData(d)}).catch(()=>{if(live)setErr("Could not load analytics. Sign in to admin first.")});
  return ()=>{live=false};
 },[range]);
 const t=data?.totals||{}; const max=Math.max(1,...(data?.daily||[]).map((d:any)=>Number(d.pageviews||0)));
 const cards=[["Visitors",t.visitors],["Sessions",t.sessions],["Page views",t.pageviews],["Returning visitors",t.returning_visitors],["Job views",t.job_views],["Apply clicks",t.apply_clicks],["Sign-ups",t.signups],["Alerts created",t.alerts],["Telegram clicks",t.telegram_clicks]];
 return <main className="p-4 sm:p-5 md:p-10 max-w-6xl mx-auto w-full overflow-x-hidden">
  <p className="text-xs uppercase tracking-widest text-muted-foreground">RecruitmentAlert</p>
  <h1 className="text-3xl sm:text-4xl md:text-6xl font-semibold tracking-tight mt-2">Analytics</h1>
  <p className="text-muted-foreground mt-3">First-party counts from this site. GA4 remains the external check. Apply clicks show intent, not completed applications.</p>
  <div className="mt-6">
   <div className="inline-flex items-center gap-1 rounded-full bg-muted p-1" role="tablist" aria-label="Analytics range">{ranges.map(([v,l])=><button key={v} onClick={()=>setRange(v)} className={`h-9 whitespace-nowrap rounded-full px-3 text-[13px] leading-none sm:px-4 sm:text-sm ${range===v?"bg-emerald-700 text-white":"text-foreground"}`}>{l}</button>)}</div>
   <a className="mt-3 block whitespace-nowrap text-sm font-medium text-emerald-700" href={data?.ga4?.realtime_url||"https://analytics.google.com/analytics/web/#/a421223262p570562438/realtime/overview"} target="_blank" rel="noreferrer">Open GA4 Realtime ›</a>
  </div>
  {err&&<p className="mt-8 text-red-600">{err}</p>}
  {!data&&!err&&<p className="mt-8 text-muted-foreground">Loading…</p>}
  {data&&<>
   <section className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-8">{cards.map(([l,v])=><div key={String(l)} className="rounded-3xl bg-muted/50 p-4 sm:p-5 min-w-0"><p className="text-sm text-muted-foreground">{l}</p><p className="text-3xl sm:text-4xl font-semibold mt-2 break-words">{Number(v||0).toLocaleString()}</p></div>)}</section>
   <section className="mt-10"><h2 className="text-2xl font-semibold">Daily page views</h2><div className="flex items-end gap-2 h-44 mt-5 border-b">{(data.daily||[]).map((d:any)=><div key={d.day} className="flex-1 min-w-3" title={`${d.day}: ${d.pageviews} views, ${d.visitors} visitors`}><div className="bg-emerald-600 rounded-t-lg" style={{height:`${Math.max(4,Number(d.pageviews||0)/max*160)}px`}}/><p className="text-[10px] text-muted-foreground mt-2 truncate">{String(d.day).slice(5)}</p></div>)}</div>{!data.daily?.length&&<p className="text-muted-foreground mt-4">No events yet in this range. New visits will appear here.</p>}</section>
   <div className="grid md:grid-cols-2 gap-10 mt-10">
    <section><h2 className="text-2xl font-semibold">Sources</h2>{(data.sources||[]).map((s:any)=><div key={s.source} className="flex justify-between gap-3 py-3 border-b min-w-0"><span>{s.source}</span><strong>{s.sessions} sessions</strong></div>)}</section>
    <section><h2 className="text-2xl font-semibold">Top pages</h2>{(data.pages||[]).map((s:any)=><div key={s.path} className="flex justify-between gap-4 py-3 border-b"><span className="truncate">{s.path}</span><strong>{s.views}</strong></div>)}</section>
   </div>
   <section className="mt-10"><h2 className="text-2xl font-semibold">Jobs</h2>{(data.jobs||[]).map((s:any)=><div key={s.job_slug} className="flex justify-between gap-4 py-3 border-b"><span className="truncate">{s.job_slug}</span><span>{s.views} views · {s.apply_clicks} apply clicks</span></div>)}</section>
   <p className="text-sm text-muted-foreground mt-10">Anonymous visitor and session IDs are stored only as hashes. Raw IP addresses and personal details are not stored. Events are kept for {data.retention_days} days. GA4 API in admin: {data.ga4?.api_configured?"configured":"not configured, first-party data shown"}.</p>
  </>}
 </main>;
}
