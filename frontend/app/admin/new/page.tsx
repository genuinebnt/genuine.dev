"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { EditorSkeleton } from "../../../components/editor/EditorSkeleton";
import { EditorScreen } from "../../../components/editor/EditorWorkspace";
import { adminListSeries } from "../../../lib/admin/client";
import type { EditDoc } from "../../../lib/admin/types";
import { forgetHandedDraft, handedDraft } from "../../../lib/editor/draftHandoff";
import { newDocument } from "../../../lib/editor/newDocument";
import { fetchWritingDefaults } from "../../../lib/writingDefaults";

/** The query string is only known in the browser; the page waits for it. */
export default function NewDocumentPage() {
  return (
    <Suspense fallback={<EditorSkeleton waitingFor="document" />}>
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
    const handed = params.get("from") === "notes" ? handedDraft() : null;
    // A failed read of the defaults starts a plain blank post rather than blocking the editor.
    const defaults = fetchWritingDefaults().catch(() => undefined);
    const start = async (list: Awaited<ReturnType<typeof adminListSeries>>) => {
      const loaded = await defaults;
      if (cancelled) return;
      setDoc(newDocument({ series, template: params.get("template"), body: handed?.body ?? null, outside: handed?.outside, due: params.get("due") }, list, loaded));
      if (handed) forgetHandedDraft();
    };
    if (series) adminListSeries().then(start, () => start([]));
    else void start([]);
    return () => {
      cancelled = true;
    };
    // `choice` is the params' identity: a new choice is a new document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice]);

  if (!doc) return <EditorSkeleton waitingFor="document" />;
  return <EditorScreen key={choice} initial={doc} />;
}
