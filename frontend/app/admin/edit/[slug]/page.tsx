"use client";

import { use, useEffect, useState } from "react";
import EditorForm from "../../../../components/EditorForm";
import { adminGet, type EditDoc } from "../../../../lib/auth";

export default function EditDocPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [doc, setDoc] = useState<EditDoc | null | "error">(null);

  useEffect(() => {
    // Switching `slug` (e.g. via series prev/next) can fire a new fetch before
    // the previous one resolves; without this guard, whichever response lands
    // last wins the race and can overwrite the current doc with a stale one
    // for a slug the user has already navigated away from.
    let cancelled = false;
    setDoc(null);
    adminGet(slug)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch(() => {
        if (!cancelled) setDoc("error");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (doc === "error") return <p className="muted">Not found or not authorized.</p>;
  if (doc === null) return <p className="muted">Loading…</p>;
  return <EditorForm initial={doc} />;
}
