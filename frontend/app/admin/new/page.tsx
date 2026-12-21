"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { EditorScreen } from "../../../components/editor/EditorWorkspace";
import { adminListSeries } from "../../../lib/admin/client";
import type { EditDoc } from "../../../lib/admin/types";
import { newDocument } from "../../../lib/editor/newDocument";
import { fetchWritingDefaults } from "../../../lib/writingDefaults";

const DRAFT_KEY = "editor-draft-from-notes";

const Opening = () => (
  <div className="ed-ws ed-state" aria-busy="true">
    <span className="cap">Opening the editor…</span>
  </div>
);

/** The query string is only known in the browser; the page waits for it. */
export default function NewDocumentPage() {
  return (
    <Suspense fallback={<Opening />}>
      <NewDocument />
    </Suspense>
  );
}

/** A new document, started from the New document menu's choice (`?series=`, `?template=`, `?from=notes`). */
function NewDocument() {
  const params = useSearchParams();
  const [doc, setDoc] = useState<EditDoc | null>(null);
  const choice = params.toString();

  useEffect(() => {
    let cancelled = false;
    const series = params.get("series");
    let body: string | null = null;
    if (params.get("from") === "notes") {
      try {
        body = sessionStorage.getItem(DRAFT_KEY);
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // Blocked storage: start blank.
      }
    }
    // A failed read of the defaults starts a plain blank post rather than blocking the editor.
    const defaults = fetchWritingDefaults().catch(() => undefined);
    const start = async (list: Awaited<ReturnType<typeof adminListSeries>>) => {
      const loaded = await defaults;
      if (!cancelled) setDoc(newDocument({ series, template: params.get("template"), body, due: params.get("due") }, list, loaded));
    };
    if (series) adminListSeries().then(start, () => start([]));
    else void start([]);
    return () => {
      cancelled = true;
    };
    // `choice` is the params' identity: a new choice is a new document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);

  if (!doc) return <Opening />;
  return <EditorScreen key={choice} initial={doc} />;
}
