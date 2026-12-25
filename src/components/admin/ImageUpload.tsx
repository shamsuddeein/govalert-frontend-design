import { useEffect, useId, useRef, useState } from "react";

type UploadKind = "logo" | "cover";

const LIMITS: Record<UploadKind, { maxW: number; maxH: number; maxBytes: number; label: string }> = {
  logo: { maxW: 320, maxH: 320, maxBytes: 240 * 1024, label: "250 KB" },
  cover: { maxW: 1200, maxH: 675, maxBytes: 1400 * 1024, label: "1.5 MB" },
};

function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return 0;
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

async function optimizeImageFile(
  file: File,
  kind: UploadKind,
): Promise<{ dataUrl: string; width: number; height: number; bytes: number }> {
  const limit = LIMITS[kind];
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });

  // Preserve animated GIFs untouched if already under the limit.
  if (file.type === "image/gif") {
    const bytes = estimateDataUrlBytes(rawDataUrl);
    if (bytes > limit.maxBytes) {
      throw new Error(`GIF is too large. Keep uploads under ${limit.label}.`);
    }
    return { dataUrl: rawDataUrl, width: 0, height: 0, bytes };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode that image file."));
    el.src = rawDataUrl;
  });

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const scale = Math.min(1, limit.maxW / Math.max(1, naturalW), limit.maxH / Math.max(1, naturalH));
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));
  const rawBytes = estimateDataUrlBytes(rawDataUrl);

  // If already within dimension bounds and comfortably under size cap, keep original bytes.
  if (scale >= 1 && rawBytes <= Math.min(limit.maxBytes, kind === "logo" ? 80 * 1024 : 350 * 1024)) {
    return { dataUrl: rawDataUrl, width: naturalW, height: naturalH, bytes: rawBytes };
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    if (rawBytes > limit.maxBytes) {
      throw new Error(`Image is too large. Keep uploads under ${limit.label}.`);
    }
    return { dataUrl: rawDataUrl, width: naturalW, height: naturalH, bytes: rawBytes };
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Prefer WebP (supports alpha & high compression); fall back to PNG for logos or JPEG for covers.
  const candidates: Array<{ mime: string; quality?: number }> =
    kind === "logo"
      ? [
          { mime: "image/webp", quality: 0.88 },
          { mime: "image/webp", quality: 0.78 },
          { mime: "image/png" },
          { mime: "image/jpeg", quality: 0.82 },
        ]
      : [
          { mime: "image/webp", quality: 0.85 },
          { mime: "image/jpeg", quality: 0.84 },
          { mime: "image/webp", quality: 0.72 },
          { mime: "image/jpeg", quality: 0.72 },
        ];

  let bestUrl = rawDataUrl;
  let bestBytes = rawBytes;

  for (const c of candidates) {
    const out = canvas.toDataURL(c.mime, c.quality);
    if (!out.startsWith(`data:${c.mime};base64,`)) continue;
    const outBytes = estimateDataUrlBytes(out);
    if (outBytes < bestBytes) {
      bestUrl = out;
      bestBytes = outBytes;
    }
    if (outBytes <= limit.maxBytes && (kind === "logo" ? outBytes <= 120 * 1024 : outBytes <= 450 * 1024)) {
      return { dataUrl: out, width: targetW, height: targetH, bytes: outBytes };
    }
  }

  if (bestBytes > limit.maxBytes) {
    throw new Error(`Image is still too large after resizing. Keep uploads under ${limit.label}.`);
  }

  return { dataUrl: bestUrl, width: targetW, height: targetH, bytes: bestBytes };
}

// Admin image upload: pick a file, it is automatically resized & compressed
// in the browser and sent as a data URL with the form payload (cover_data_url /
// logo_data_url). The server stores it in the database media_assets table —
// posting = uploading, no code deploy for images ever again.
export function ImageUpload({
  label,
  currentUrl,
  onChange,
  hint,
  kind = "cover",
}: {
  label: string;
  currentUrl?: string | null;
  onChange: (dataUrl: string | null) => void;
  hint?: string;
  kind?: UploadKind;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [metaText, setMetaText] = useState<string>("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPreview(null);
    setMetaText("");
    setError("");
  }, [currentUrl]);

  const shown = preview || currentUrl || "";

  return (
    <div>
      <label htmlFor={inputId} className="text-xs font-semibold text-foreground">{label}</label>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        {shown ? (
          <img
            src={shown}
            alt={`${label} preview`}
            className="h-14 w-24 rounded-[10px] border border-border bg-[#f5f5f7] dark:bg-white/[0.06] object-contain"
          />
        ) : (
          <span className="flex h-14 w-24 items-center justify-center rounded-[10px] border border-dashed border-border bg-[#f5f5f7] dark:bg-white/[0.04] text-[11px] text-muted-foreground">
            No image
          </span>
        )}
        <div className="space-y-1">
          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="min-h-[44px] rounded-full border border-border bg-background text-foreground px-4 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50 cursor-pointer"
          >
            {processing ? "Optimising..." : shown ? "Replace image" : "Upload image"}
          </button>
          {preview && (
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setMetaText("");
                onChange(null);
              }}
              className="block text-[11px] font-semibold text-muted-foreground hover:underline cursor-pointer"
            >
              Undo new image
            </button>
          )}
        </div>
      </div>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) {
            setError("Source image exceeds 10 MB. Please choose a smaller file.");
            return;
          }
          setProcessing(true);
          setError("");
          try {
            const optimized = await optimizeImageFile(file, kind);
            setPreview(optimized.dataUrl);
            const kb = Math.max(1, Math.round(optimized.bytes / 1024));
            setMetaText(
              optimized.width > 0
                ? `Optimised: ${optimized.width}×${optimized.height}px (${kb} KB)`
                : `Ready (${kb} KB)`,
            );
            onChange(optimized.dataUrl);
          } catch (err: any) {
            setError(err?.message || "Could not process that image.");
          } finally {
            setProcessing(false);
          }
        }}
      />
      {metaText && <p className="mt-1 text-[11px] font-medium text-primary">{metaText}</p>}
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-[11px] font-semibold text-destructive">{error}</p>}
    </div>
  );
}

// Compose the structured job description from the admin form fields.
// Same format the job page renders: intro, ## headings, - bullets,
// 1. steps, > callouts. One field per section so every post comes
// out clean automatically — never a wall of extracted text.
export function composeJobDescription(fields: {
  intro: string;
  positions: string;
  whoCanApply: string;
  howToApply: string;
  whatToSubmit: string;
  deadlineNote: string;
  important: string;
}): string {
  const bullets = (text: string) =>
    text
      .split("\n")
      .map((l) => l.trim().replace(/^[-•]\s*/, ""))
      .filter(Boolean)
      .map((l) => `- ${l}`)
      .join("\n");
  const steps = (text: string) =>
    text
      .split("\n")
      .map((l) => l.trim().replace(/^\d+[.)]\s*/, ""))
      .filter(Boolean)
      .map((l, i) => `${i + 1}. ${l}`)
      .join("\n");
  const parts: string[] = [];
  if (fields.intro.trim()) parts.push(fields.intro.trim());
  if (fields.positions.trim()) parts.push(`## Positions available\n\n${bullets(fields.positions)}`);
  if (fields.whoCanApply.trim()) parts.push(`## Who can apply\n\n${bullets(fields.whoCanApply)}`);
  if (fields.howToApply.trim()) parts.push(`## How to apply\n\n${steps(fields.howToApply)}`);
  if (fields.whatToSubmit.trim()) parts.push(`## What to submit\n\n${bullets(fields.whatToSubmit)}`);
  if (fields.deadlineNote.trim()) parts.push(`## Deadline\n\n${fields.deadlineNote.trim()}`);
  if (fields.important.trim()) {
    parts.push(
      fields.important
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => `> ${l}`)
        .join("\n"),
    );
  }
  return parts.join("\n\n");
}
