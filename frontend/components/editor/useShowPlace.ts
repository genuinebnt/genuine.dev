import { useEffect } from "react";
import { placeOf } from "../../lib/editor/showPlace";
import { runAction } from "../../lib/actions/registry";
import type { EditorSession } from "./useEditorSession";

/**
 * Opens the post on the place a link named (`?show=`, see `placeHref`), then cleans the address so a reload keeps the
 * writer where they were.
 */
export function useShowPlace({ editor }: Pick<EditorSession, "editor">) {
  useEffect(() => {
    if (!editor) return;
    const url = new URL(window.location.href);
    const words = url.searchParams.get("show");
    if (words === null) return;
    // After the first paint, when the blocks have their height.
    const frame = requestAnimationFrame(() => {
      url.searchParams.delete("show");
      window.history.replaceState(window.history.state, "", url);
      const place = placeOf(editor.state.doc, words);
      if (place) runAction("editor.goTo", place);
    });
    return () => cancelAnimationFrame(frame);
  }, [editor]);
}
