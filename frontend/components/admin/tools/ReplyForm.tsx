"use client";

import { useState } from "react";
import { replyOnReviewLink } from "@/lib/admin/authorTools";
import { adminDraftReply, failureReason } from "@/lib/admin/client";
import { replyMaterial } from "@/lib/admin/reviewThemes";
import { useAiGate } from "@/lib/ai/useAiGate";
import { fieldProps } from "@/lib/fieldKinds";

/** The owner's answer to one reviewer comment, with a drafted one on request; nothing is sent before Send. */
export default function ReplyForm({
  token,
  comment,
  title,
  onSent,
  onError,
}: {
  token: string;
  comment: { author: string; anchor: string; body: string };
  /** The draft's title, for the assistant. */
  title: string;
  onSent: () => void;
  onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"drafting" | "sending" | null>(null);
  const replying = useAiGate("reply");

  const send = async () => {
    setBusy("sending");
    try {
      await replyOnReviewLink(token, comment.anchor, draft);
      onSent();
    } catch (err) {
      onError(failureReason(err, "The reply did not go through."));
    } finally {
      setBusy(null);
    }
  };

  const draftReply = async () => {
    setBusy("drafting");
    try {
      setDraft(await adminDraftReply("comment", replyMaterial(comment), title));
    } catch (err) {
      onError(failureReason(err, "The assistant could not draft a reply."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <form
      className="at-reply-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim() && !busy) void send();
      }}
    >
      <input
        {...fieldProps("text")}
        className="k-inp"
        autoFocus
        value={draft}
        maxLength={2000}
        aria-label={`Reply to ${comment.author}`}
        placeholder={`Reply to ${comment.author}`}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button className="k-btn xs" type="button" disabled={!replying.ready || busy !== null} data-tip={replying.ready ? "A draft for you to edit; nothing is sent" : (replying.reason ?? "Checking")} onClick={() => void draftReply()}>
        {busy === "drafting" ? "Drafting…" : "Draft a reply"}
      </button>
      <button className="k-btn xs" type="submit" disabled={!draft.trim() || busy !== null}>
        Send
      </button>
    </form>
  );
}
