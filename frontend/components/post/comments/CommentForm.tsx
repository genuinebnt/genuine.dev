"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Bar } from "@/components/ui/Skeleton";
import { previewComment } from "@/lib/discussions";
import { areaProps } from "@/lib/fieldKinds";
import ErrorNote from "../../ui/ErrorNote";

/** Write and Preview for a new comment, a reply or an edit. */
export function CommentForm({
  label,
  placeholder,
  submitLabel,
  submit,
  initial = "",
  autoFocus,
  note,
  onDone,
  onCancel,
}: {
  label: string;
  placeholder: string;
  submitLabel: string;
  /** Resolves with what went wrong, or `null`. The text is kept when it fails. */
  submit: (body: string) => Promise<string | null>;
  initial?: string;
  autoFocus?: boolean;
  note?: ReactNode;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [preview, setPreview] = useState<{ html: string; failed: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (autoFocus) areaRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  useEffect(() => {
    if (tab !== "preview") return;
    setPreview(null);
    if (!body.trim()) return;
    let current = true;
    previewComment(body)
      .then((html) => current && setPreview({ html, failed: false }))
      .catch(() => current && setPreview({ html: "", failed: true }));
    return () => {
      current = false;
    };
  }, [tab, body]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    setError(null);
    const problem = await submit(body);
    setSending(false);
    setError(problem);
    if (problem) return;
    setBody("");
    setTab("write");
    onDone?.();
  }

  return (
    <form className="cm-form" onSubmit={send}>
      <div className="k-seg cm-tabs" role="tablist" aria-label="Write or preview">
        <button type="button" role="tab" aria-selected={tab === "write"} className={tab === "write" ? "on" : ""} onClick={() => setTab("write")}>
          Write
        </button>
        <button type="button" role="tab" aria-selected={tab === "preview"} className={tab === "preview" ? "on" : ""} onClick={() => setTab("preview")}>
          Preview
        </button>
      </div>
      {tab === "write" ? (
        <textarea {...areaProps("text")} ref={areaRef} aria-label={label} placeholder={placeholder} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={8000} />
      ) : (
        <div className="cm-pv" aria-live="polite">
          <div className="h">PREVIEW</div>
          {!body.trim() ? (
            <p className="cm-b dim">Nothing to preview yet.</p>
          ) : preview === null ? (
            <Bar height={14} radius={10} />
          ) : preview.failed ? (
            <p className="cm-b dim">The preview could not load. Your text is kept; try again in a moment.</p>
          ) : (
            <div className="cm-b" dangerouslySetInnerHTML={{ __html: preview.html }} />
          )}
        </div>
      )}
      {error && (
        <ErrorNote className="cm-err">
          {error}
        </ErrorNote>
      )}
      <div className="cm-send">
        <button className="k-btn fg" type="submit" disabled={sending}>
          {sending ? "Sending…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="k-btn ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        {note && <span className="cm-note">{note}</span>}
      </div>
    </form>
  );
}
