import { useMemo } from "react";
import { previewMessage, type DraftPreviewMessage, type PreviewTheme } from "../../lib/editor/draftPreview";
import { buildDocMetadata } from "../../lib/editor/formState";
import type { EditorSession } from "./useEditorSession";

/** The open draft as the preview frame takes it, in the theme a reader would have; `null` until the renderer has read it. */
export function useDraftMessage({ fields, rendered, stats, initial }: EditorSession, theme: PreviewTheme): DraftPreviewMessage | null {
  return useMemo(() => {
    if (!rendered) return null;
    return previewMessage(
      {
        slug: fields.slug,
        title: fields.title,
        summary: fields.summary,
        html: rendered.html,
        readingMinutes: rendered.reading_min,
        words: stats.words,
        kind: fields.kind,
        coverImage: fields.coverImage,
        metadata: buildDocMetadata(initial.metadata ?? {}, fields),
        series: fields.seriesName.trim() ? { name: fields.seriesName.trim(), part: Math.max(1, Math.trunc(Number(fields.seriesPart)) || 1), label: fields.seriesLabel.trim() || null } : null,
      },
      theme,
      new Date().toISOString().slice(0, 10),
    );
  }, [rendered, fields, stats.words, initial.metadata, theme]);
}
