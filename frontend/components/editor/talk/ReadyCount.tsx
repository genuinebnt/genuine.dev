"use client";

import { useEditorState } from "@tiptap/react";
import { isReady } from "../../../lib/editor/talk";
import { itemTalks } from "../extensions/itemTalks";
import type { EditorSession } from "../useEditorSession";

/** How many items have a version nobody has decided about yet. A press goes to the first of them, and on to the next one after it. */
export function ReadyCount({ session }: { session: EditorSession }) {
  const { editor, talks } = session;
  const { items, open } = useEditorState({ editor, selector: ({ editor: e }) => itemTalks(e.state) });
  const ready = items.filter((item) => !item.gone && item.id !== open?.id && isReady(item.talk)).toSorted((a, b) => a.from - b.from);
  if (ready.length === 0) return null;
  const next = () => {
    const here = items.find(({ id }) => id === open?.id)?.from ?? -1;
    const to = ready.find(({ from }) => from > here) ?? ready[0];
    editor.storage.bridge.uncoverPage();
    talks.reopen(to.id);
    requestAnimationFrame(() => editor.view.dom.querySelector(`[data-talk="${to.id}"]`)?.scrollIntoView({ block: "center" }));
  };
  return (
    <button type="button" className="it-wait" onClick={next}>
      {ready.length} ready
    </button>
  );
}
