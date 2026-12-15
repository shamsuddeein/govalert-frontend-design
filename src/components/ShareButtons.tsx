import { useState } from "react";
import { toast } from "sonner";

export function ShareButtons({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = `https://www.recruitmentalert.com.ng${path.startsWith("/") ? path : `/${path}`}`;
  const text = `${title} — RecruitmentAlert`;
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}` },
    { label: "Telegram", href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}` },
    { label: "X", href: `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  ];
  const pill =
    "inline-flex min-h-[40px] items-center rounded-full border border-border bg-card px-4 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-muted hover:text-primary cursor-pointer";
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the link — copy it from the address bar.");
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2 font-sans" aria-label="Share this page">
      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground mr-1">Share</span>
      {links.map((l) => (
        <a
          key={l.label}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Share on ${l.label} (opens in new tab)`}
          className={pill}
        >
          {l.label} <span aria-hidden="true" className="ml-1">›</span>
        </a>
      ))}
      <button type="button" onClick={copyLink} className={pill}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
