"use client";

import { useEffect, useState } from "react";
import { showInMode } from "../../lib/theme";
import { PREVIEW_READY, type DraftPreviewMessage } from "../../lib/editor/draftPreview";
import { isReadPage, type PageReadMessage } from "../../lib/editor/readerPass";
import { readPage } from "../../lib/editor/readPage";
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
      if (event.origin !== window.location.origin) return;
      if (isDraftMessage(event.data)) setDraft(event.data);
      if (!isReadPage(event.data)) return;
      const { round } = event.data;
      const answer = (message: PageReadMessage) => window.parent.postMessage(message, window.location.origin);
      readPage().then(
        (problems) => answer({ type: "page-read", round, problems }),
        () => answer({ type: "page-read", round, failed: true }),
      );
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Light or dark for the frame only, as the reader has it.
  useEffect(() => {
    if (!draft) return;
    showInMode(draft.theme === "light" ? "light" : "dark");
  }, [draft?.theme]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!draft) return <p className="cap" style={{ padding: 24 }}>Waiting for the draft…</p>;
  return <PostPage doc={draft.doc} posts={[]} series={draft.series} seriesList={[]} commentsEnabled={false} preview />;
}
