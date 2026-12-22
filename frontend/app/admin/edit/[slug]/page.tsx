"use client";

import { use, useEffect, useState } from "react";
import { EditorSkeleton } from "../../../../components/editor/EditorSkeleton";
import { EditorScreen } from "../../../../components/editor/EditorWorkspace";
import { adminOpenDoc } from "../../../../lib/admin/client";
import type { EditDoc } from "../../../../lib/admin/types";

export default function EditDocumentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [doc, setDoc] = useState<EditDoc | null | "error">(null);

  useEffect(() => {
    // Switching documents (a tab, the Explorer) can start a fetch before the last one lands;
    // without the guard the slower response wins and opens the wrong document.
    let cancelled = false;
    setDoc(null);
    adminOpenDoc(slug)
      .then((loaded) => !cancelled && setDoc(loaded))
      .catch(() => !cancelled && setDoc("error"));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (doc === "error") {
    return (
      <div className="ed-ws ed-state">
        <b>No document called “{slug}”</b>
        <span className="cap">It may have been renamed or deleted, or your session ended.</span>
      </div>
    );
  }
  if (doc === null) return <EditorSkeleton waitingFor="document" />;
  // A new key per document: the editor, its history and its timers belong to one document.
  return <EditorScreen key={doc.slug} initial={doc} />;
}
