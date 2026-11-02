"use client";

import { useEffect, useState } from "react";
import { familyOfVariant, resolveFamily } from "../../lib/theme";
import { PREVIEW_READY, type DraftPreviewMessage } from "../../lib/editor/draftPreview";
import { PostPage } from "../post/PostPage";

const isDraftMessage = (data: unknown): data is DraftPreviewMessage => typeof data === "object" && data !== null && (data as { type?: unknown }).type === "draft-preview";

/**
 * What the editor's preview shows inside its frame: the site's own post page, fed the draft the
 * editor posts. Same-origin only, so no other page can put words on this one.
 */
export function DraftPreviewFrame() {
  const [draft, setDraft] = useState<DraftPreviewMessage | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !isDraftMessage(event.data)) return;
      setDraft(event.data);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Light or dark for the frame only, inside the reader's own theme family.
  useEffect(() => {
    if (!draft) return;
    const root = document.documentElement;
    root.dataset.theme = resolveFamily(familyOfVariant(root.dataset.theme ?? ""), draft.theme === "light");
  }, [draft?.theme]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!draft) return <p className="cap" style={{ padding: 24 }}>Waiting for the draft…</p>;
  return <PostPage doc={draft.doc} posts={[]} series={draft.series} seriesList={[]} commentsEnabled={false} preview />;
}
