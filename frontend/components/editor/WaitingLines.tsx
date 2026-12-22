"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorState } from "@tiptap/react";
import { KeyHint } from "../KeyHint";
import { lastSigns } from "./extensions/aiSuggestion";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";

/** Under the text an answer is being written for: what was asked, and Stop (board Agent, "working" state of a proposal). */
export function WaitingLines({ session }: { session: EditorSession }) {
  const { editor } = session;
  const signs = useEditorState({ editor, selector: ({ editor: e }) => (e ? lastSigns(e.state) : []) }) ?? [];
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({});
  const asked = signs.map((sign) => sign.request).join(" ");
  // The slots are widgets the editor adds when it draws the signs; find them once it has.
  useLayoutEffect(() => {
    if (!editor || !asked) return;
    setSlots(Object.fromEntries([...editor.view.dom.querySelectorAll<HTMLElement>("[data-ai-wait]")].map((slot) => [slot.dataset.aiWait ?? "", slot])));
  }, [editor, asked]);
  if (!editor) return null;
  return signs.map(({ request, label }) =>
    slots[request]?.isConnected
      ? createPortal(
          <div className="ag-cardx">
            <div className="ph">
              <span>✦ {label}</span>
              <span className="sp" />
              <div className="k-ai-acts">
                <button type="button" onClick={() => editor.commands.stopAsking(request)}>
                  Stop <KeyHint as="span">· esc</KeyHint>
                </button>
              </div>
            </div>
            <Working label="Waiting for the new text" />
            <div className="bar" aria-hidden="true">
              <u />
            </div>
          </div>,
          slots[request],
          request,
        )
      : null,
  );
}
