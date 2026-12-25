"use client";

import Link from "next/link";
import { useMemo } from "react";
import { runAction } from "../../lib/actions/registry";
import type { Repeat } from "../../lib/editor/seriesContinuity";
import { diffWords } from "../../lib/editor/wordDiff";
import { Dialog } from "./Dialogs";
import type { EditorSession } from "./useEditorSession";

/** A paragraph of this part beside the one another part says nearly the same way, with the words only one of them has marked. */
export function RepeatDialog({ session, repeat, onClose }: { session: EditorSession; repeat: Repeat; onClose: () => void }) {
  const ops = useMemo(() => diffWords(repeat.there, repeat.here), [repeat]);

  const pointThere = () => {
    const { editor } = session;
    const block = editor?.state.doc.nodeAt(repeat.blockPos);
    if (!editor || block?.textContent !== repeat.here) {
      session.notify({ icon: "alert", tone: "var(--warn)", text: "The draft changed since", detail: "nothing was replaced" });
      return onClose();
    }
    const line = `[[${repeat.otherSlug}|Part ${repeat.otherPart}]] explains this.`;
    runAction("editor.putIn", { from: repeat.blockPos, to: repeat.blockPos + block.nodeSize, markdown: line });
    session.notify({ icon: "check", tone: "var(--grn)", text: `The paragraph points to part ${repeat.otherPart} now`, detail: "⌘Z takes it back" });
    onClose();
  };

  return (
    <Dialog
      title={`${repeat.share}% the same as part ${repeat.otherPart}`}
      onClose={onClose}
      footer={
        <>
          <Link className="k-btn sm look" href={`/admin/edit/${encodeURIComponent(repeat.otherSlug)}`} target="_blank">
            Open part {repeat.otherPart} ↗
          </Link>
          <button className="k-btn sm" type="button" onClick={onClose}>
            Keep both
          </button>
          <button className="k-btn go sm" type="button" onClick={pointThere}>
            Point to part {repeat.otherPart}
          </button>
        </>
      }
    >
      <div className="dside prose">
        <section aria-label={`Part ${repeat.otherPart}`}>
          <b>
            Part {repeat.otherPart} · {repeat.otherTitle}
          </b>
          <p>{ops.map((op, at) => (op.op === "ins" ? null : op.op === "del" ? <mark key={at}>{op.text}</mark> : <span key={at}>{op.text}</span>))}</p>
        </section>
        <section aria-label="This part">
          <b>This part</b>
          <p>{ops.map((op, at) => (op.op === "del" ? null : op.op === "ins" ? <mark key={at}>{op.text}</mark> : <span key={at}>{op.text}</span>))}</p>
        </section>
      </div>
    </Dialog>
  );
}
