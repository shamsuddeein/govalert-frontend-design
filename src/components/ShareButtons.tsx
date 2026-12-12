import { useState } from "react";
import { toast } from "sonner";

// Quiet share row for job and article pages: plain pill text links in
// the site's Apple-style, no brand colours. URLs are always the
// canonical absolute address so shared links never carry a preview
// or localhost origin.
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
    "inline-flex min-h-[36px] items-center rounded-full border border-border bg-white dark:bg-transparent px-4 py-1.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08] hover:text-[#0a5c38] dark:hover:text-[#3fb68e] cursor-pointer";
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
        <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={pill}>
          {l.label} <span aria-hidden="true" className="ml-1">›</span>
        </a>
      ))}
      <button type="button" onClick={copyLink} className={pill}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
