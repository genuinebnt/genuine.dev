import { useMemo } from "react";
import type { EditorFields } from "../../lib/editor/formState";
import { toList } from "../../lib/editor/formState";
import { useDefaultCover } from "../../lib/useDefaultCover";

/** The drawing the document being edited has: the one its author chose, or the one the site would pick for it. */
export function useDraftCover({ slug, title, summary, topic, tags, glyph: words, cover }: EditorFields) {
  const glyph = words.trim();
  const subject = useMemo(
    () => ({ slug: slug || "draft", title, summary, metadata: { topic, tags: toList(tags).map((tag) => tag.toLowerCase()), ...(glyph && { glyph }) } }),
    [slug, title, summary, topic, tags, glyph],
  );
  const automatic = useDefaultCover(subject);
  return cover ?? automatic;
}
