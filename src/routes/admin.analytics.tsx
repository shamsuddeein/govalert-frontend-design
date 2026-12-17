import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { adminApi } from "../lib/adminApi";

export const Route = createFileRoute("/admin/analytics")({ component: Page });

const ranges = [
  ["24h", "24 hours"],
  ["7d", "7 days"],
  ["30d", "30 days"],
] as const;

function Page() {
  const [range, setRange] = useState("7d");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    setErr("");
    adminApi
      .getAnalytics(range)
      .then((d) => {
        if (live) setData(d);
      })
      .catch(() => {
        if (live) setErr("Could not load analytics. Sign in to admin first.");
      });
    return () => {
      live = false;
    };
  }, [range]);

  const t = data?.totals || {};
  const daily = data?.daily || [];
  const max = Math.max(1, ...daily.map((d: any) => Number(d.pageviews || 0)));
  // Fill empty days so one active day never stretches into a solid block.
  const dayCount = range === "24h" ? 1 : range === "30d" ? 30 : 7;
  const byDay = new Map(daily.map((d: any) => [String(d.day), d]));
  const endDay = daily.length
    ? String(daily[daily.length - 1].day)
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const series = Array.from({ length: dayCount }, (_, i) => {
    const date = new Date(`${endDay}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (dayCount - 1 - i));
    const day = date.toISOString().slice(0, 10);
    const row: any = byDay.get(day) || {};
    return { day, pageviews: Number(row.pageviews || 0), visitors: Number(row.visitors || 0) };
  });
  const cards = [
    ["Visitors", t.visitors],
    ["Sessions", t.sessions],
    ["Page views", t.pageviews],
    ["Returning visitors", t.returning_visitors],
    ["Job views", t.job_views],
    ["Apply clicks", t.apply_clicks],
    ["Sign-ups", t.signups],
    ["Alerts created", t.alerts],
    ["Telegram clicks", t.telegram_clicks],
  ];
  const jobs = (data?.jobs || []).filter((s: any) => String(s.job_slug || "").trim());

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl overflow-x-hidden px-0 py-1 sm:py-2">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">RecruitmentAlert</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl md:text-5xl">Analytics</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        First-party counts from this site. GA4 remains the external check. Apply clicks show intent, not completed
        applications.
      </p>

      <div className="mt-6 min-w-0">
        <div
          className="grid w-full max-w-sm grid-cols-3 items-center gap-1 rounded-full bg-muted p-1"
          role="tablist"
          aria-label="Analytics range"
        >
          {ranges.map(([v, l]) => (
            <button
              key={v}
              onClick={() => setRange(v)}
              className={`h-9 min-w-0 whitespace-nowrap rounded-full px-2 text-[13px] leading-none sm:px-4 sm:text-sm ${
                range === v ? "bg-emerald-700 text-white" : "text-foreground"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <a
          className="mt-3 block text-sm font-medium text-emerald-700"
          href={
            data?.ga4?.realtime_url ||
            "https://analytics.google.com/analytics/web/#/a421223262p570562438/realtime/overview"
          }
          target="_blank"
          rel="noreferrer"
        >
          Open GA4 Realtime ›
        </a>
      </div>

      {err && <p className="mt-8 text-red-600">{err}</p>}
      {!data && !err && <p className="mt-8 text-muted-foreground">Loading…</p>}

      {data && (
        <>
          <section className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
            {cards.map(([l, v]) => (
              <div key={String(l)} className="min-w-0 rounded-2xl bg-muted/50 p-3.5 sm:rounded-3xl sm:p-5">
                <p className="text-[13px] leading-snug text-muted-foreground sm:text-sm">{l}</p>
                <p className="mt-1.5 break-words text-2xl font-semibold tabular-nums sm:mt-2 sm:text-4xl">
                  {Number(v || 0).toLocaleString()}
                </p>
              </div>
            ))}
          </section>

          <section className="mt-8 min-w-0 sm:mt-10">
            <h2 className="text-xl font-semibold sm:text-2xl">Daily page views</h2>
            {daily.length > 0 ? (
              <div className="mt-5 overflow-x-auto pb-1">
                <div className="flex w-max min-w-full items-end justify-start gap-1 border-b px-1 sm:gap-2">
                  {series.map((d) => (
                    <div
                      key={d.day}
                      className="flex w-9 shrink-0 flex-col items-center justify-end sm:w-11"
                      title={`${d.day}: ${d.pageviews} views, ${d.visitors} visitors`}
                    >
                      <span
                        className={`mb-1 text-[11px] font-medium tabular-nums ${
                          d.pageviews ? "text-foreground" : "text-muted-foreground/60"
                        }`}
                      >
                        {d.pageviews}
                      </span>
                      <div
                        className={`w-[18px] rounded-t-md sm:w-5 ${
                          d.pageviews ? "bg-emerald-600" : "bg-muted-foreground/25"
                        }`}
                        style={{
                          height: `${d.pageviews ? Math.max(6, (d.pageviews / max) * 120) : 2}px`,
                        }}
                      />
                      <p className="mt-2 whitespace-nowrap text-center text-[10px] text-muted-foreground">
                        {d.day.slice(5)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-muted-foreground">No events yet in this range. New visits will appear here.</p>
            )}
          </section>

          <div className="mt-8 grid min-w-0 gap-8 sm:mt-10 md:grid-cols-2 md:gap-10">
            <section className="min-w-0">
              <h2 className="text-xl font-semibold sm:text-2xl">Sources</h2>
              {(data.sources || []).map((s: any) => (
                <div
                  key={s.source}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b py-3"
                >
                  <span className="min-w-0 break-words text-sm sm:text-base">{s.source}</span>
                  <strong className="shrink-0 whitespace-nowrap text-sm tabular-nums sm:text-base">
                    {s.sessions} sessions
                  </strong>
                </div>
              ))}
            </section>

            <section className="min-w-0">
              <h2 className="text-xl font-semibold sm:text-2xl">Top pages</h2>
              {(data.pages || []).map((s: any) => (
                <div
                  key={s.path}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b py-3"
                >
                  <span className="min-w-0 break-all text-sm leading-5 sm:text-base">{s.path}</span>
                  <strong className="shrink-0 whitespace-nowrap tabular-nums">{s.views}</strong>
                </div>
              ))}
            </section>
          </div>

          <section className="mt-8 min-w-0 sm:mt-10">
            <h2 className="text-xl font-semibold sm:text-2xl">Jobs</h2>
            {jobs.map((s: any) => (
              <div
                key={s.job_slug}
                className="flex min-w-0 flex-col gap-1 border-b py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <span className="min-w-0 break-all text-sm leading-5 sm:text-base">{s.job_slug}</span>
                <span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-muted-foreground sm:text-base sm:text-foreground">
                  {s.views} views · {s.apply_clicks} apply clicks
                </span>
              </div>
            ))}
          </section>

          <p className="mt-8 break-words text-sm leading-6 text-muted-foreground sm:mt-10">
            Anonymous visitor and session IDs are stored only as hashes. Raw IP addresses and personal details are
            not stored. Events are kept for {data.retention_days} days. GA4 API in admin:{" "}
            {data.ga4?.api_configured ? "configured" : "not configured, first-party data shown"}.
          </p>
        </>
      )}
    </main>
  );
}
