"use client";

import { useState } from "react";
import { saveAll } from "../../lib/savedPosts";

/** The Read-first header's action: bookmarks every step, which the Articles page lists under Saved. */
export function SaveReadingList({ slugs }: { slugs: string[] }) {
  const [added, setAdded] = useState<number | null>(null);
  return (
    <button type="button" onClick={() => setAdded(saveAll(slugs))}>
      {added === null ? "save as reading list" : added > 0 ? `✓ saved ${added}` : "✓ already saved"}
    </button>
  );
}
