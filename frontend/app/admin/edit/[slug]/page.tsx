"use client";

import { use, useEffect, useState } from "react";
import { EditorSkeleton } from "../../../../components/editor/EditorSkeleton";
import { EditorScreen } from "../../../../components/editor/EditorWorkspace";
import { adminOpenDoc, ApiRequestError } from "../../../../lib/admin/client";
import type { EditDoc } from "../../../../lib/admin/types";
import { warmRenderer } from "../../../../lib/editor/renderWasm";

export default function EditDocumentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [doc, setDoc] = useState<EditDoc | null | "missing" | "unread">(null);
  const [attempt, setAttempt] = useState(0);

  // The workspace opens once it has both the document and the renderer, so neither waits for the other.
  useEffect(warmRenderer, []);

  useEffect(() => {
    // Switching documents (a tab, the Explorer) can start a fetch before the last one lands;
    // without the guard the slower response wins and opens the wrong document.
    let cancelled = false;
    setDoc(null);
    adminOpenDoc(slug)
      .then((loaded) => !cancelled && setDoc(loaded))
      .catch((error: unknown) => !cancelled && setDoc(error instanceof ApiRequestError && error.status === 404 ? "missing" : "unread"));
    return () => {
      cancelled = true;
    };
  }, [slug, attempt]);

  if (doc === "unread") {
    return (
      <div className="ed-ws ed-state" role="alert">
        <b>Couldn’t open “{slug}”</b>
        <span className="cap">The server didn’t answer, or your session ended. Nothing was changed.</span>
        <button type="button" className="k-btn sm" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </div>
    );
  }
  if (doc === "missing") {
    return (
      <div className="ed-ws ed-state">
        <b>No document called “{slug}”</b>
        <span className="cap">It may have been renamed or deleted.</span>
      </div>
    );
  }
  if (doc === null) return <EditorSkeleton waitingFor="document" />;
  // A new key per document: the editor, its history and its timers belong to one document.
  return <EditorScreen key={doc.slug} initial={doc} />;
}
