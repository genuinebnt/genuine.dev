"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useState } from "react";
import { adminDraftReply } from "../../lib/admin/client";
import { aiErrorMessage } from "../../lib/editor/aiErrorMessage";
import AskAiButton from "./AskAiButton";

/**
 * "Draft a reply" under a reader's message: the draft opens in an editable box with a copy
 * button, since replies are sent from wherever the conversation lives. Nothing is posted; where
 * the reply can be written in place (`onUse`), "Use as reply" hands the text to that box to edit.
 */
export default function ReplyDraft({ source, message, postTitle, onUse }: { source: "comment" | "guestbook"; message: string; postTitle?: string; onUse?: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function write() {
    setBusy(true);
    setError(null);
    try {
      setDraft(await adminDraftReply(source, message, postTitle));
      setCopied(false);
    } catch (failure) {
      setError(aiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the text and copy it by hand.");
    }
  }

  return (
    <div className="rd">
      {draft === null ? (
        <AskAiButton feature="reply" kind="ghost" busy={busy} onAsk={() => void write()}>
          Draft a reply
        </AskAiButton>
      ) : (
        <div className="k-ai-card">
          <div className="h">Draft reply</div>
          <textarea {...areaProps("text")} className="k-inp rd-text" aria-label="Draft reply" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <div className="k-ai-acts">
            {onUse && (
              <button
                className="go"
                type="button"
                onClick={() => {
                  onUse(draft);
                  setDraft(null);
                }}
              >
                Use as reply
              </button>
            )}
            <button className={onUse ? undefined : "go"} type="button" onClick={() => void copy()}>
              {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" disabled={busy} onClick={() => void write()}>
              {busy ? "Thinking…" : "Another draft"}
            </button>
            <button type="button" onClick={() => setDraft(null)}>
              Discard
            </button>
          </div>
        </div>
      )}
      {error && <p className="k-help err">{error}</p>}
    </div>
  );
}
