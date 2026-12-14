import { useEffect, useRef, useState } from "react";

// Admin image upload: pick a file, it is read as a data URL and sent
// with the form payload (cover_data_url / logo_data_url). The server
// stores it in the database media_assets table — posting = uploading,
// no code deploy for images ever again.
export function ImageUpload({
  label,
  currentUrl,
  onChange,
  hint,
}: {
  label: string;
  currentUrl?: string | null;
  onChange: (dataUrl: string | null) => void;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setPreview(null);
    setError("");
  }, [currentUrl]);

  const shown = preview || currentUrl || "";

  return (
    <div>
      <label className="text-xs font-semibold text-foreground">{label}</label>
      <div className="mt-1.5 flex items-center gap-3">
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
            onClick={() => inputRef.current?.click()}
            className="rounded-full border border-border bg-background text-foreground px-4 py-2 text-xs font-semibold hover:bg-muted cursor-pointer"
          >
            {shown ? "Replace image" : "Upload image"}
          </button>
          {preview && (
            <button
              type="button"
              onClick={() => {
                setPreview(null);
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
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 3 * 1024 * 1024) {
            setError("Image is too large. Keep uploads under 3 MB.");
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result || "");
            setPreview(dataUrl);
            setError("");
            onChange(dataUrl);
          };
          reader.onerror = () => setError("Could not read that file.");
          reader.readAsDataURL(file);
        }}
      />
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
      {error && <p className="mt-1 text-[11px] font-semibold text-red-600">{error}</p>}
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
