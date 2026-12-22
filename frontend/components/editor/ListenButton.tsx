"use client";

import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { ListenPanel } from "../post/ListenPanel";
import { Popover } from "./Popover";
import { useListen } from "./useListen";

/** The status bar's Listen: the draft read aloud with the reader's own player, and where the voice is while it reads. */
export function ListenButton({ editor }: { editor: Editor }) {
  const listen = useListen(editor);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!listen.supported) return null;
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={anchor !== null} data-tip="Hear the draft from the caret, sentence by sentence" onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}>
        {listen.playing ? `❚❚ sentence ${listen.index + 1} of ${listen.count}` : "▸ listen"}
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} className="ed-listen">
          <ListenPanel listen={listen} unit="sentence" className="" />
        </Popover>
      )}
    </>
  );
}
