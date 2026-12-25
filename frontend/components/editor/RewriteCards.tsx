"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useEditorState } from "@tiptap/react";
import { acceptAllRewrites, aiSuggestion, type DiffLayout, type Rewrite } from "./extensions/aiSuggestion";
import { tweakRewrite } from "./aiTasks";
import { runAction } from "../../lib/actions/registry";
import type { DiffOp } from "../../lib/editor/wordDiff";
import { wordDelta } from "../../lib/editor/wordDiff";
import { Popover } from "./Popover";
import { usePhoneEditor } from "./usePhoneEditor";
import type { EditorSession } from "./useEditorSession";
import { Working } from "../admin/assistant/Progress";
import LineIcon from "../ui/LineIcon";
import { KeyHint, KeyWords } from "../KeyHint";

const LAYOUT_KEY = "ed-diff-layout";

/** The author's choice of how a proposal is shown, kept across sessions. */
function storedLayout(): DiffLayout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === "side" ? "side" : "inline";
  } catch {
    return "inline";
  }
}

/** "41 → 33 words": the proposal's length against the text it replaces. */
function wordCounts(ops: DiffOp[]): string {
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
  const before = ops.reduce((sum, op) => sum + (op.op === "ins" ? 0 : words(op.text)), 0);
  const after = ops.reduce((sum, op) => sum + (op.op === "del" ? 0 : words(op.text)), 0);
  return `${before} → ${after} words`;
}

/** The words of one side of a diff: kept words plain, and the side's own changes marked. */
function Side({ ops, show }: { ops: DiffOp[]; show: "del" | "ins" }) {
  return (
    <span>
      {ops.map((op, index) =>
        op.op === "keep" ? op.text : op.op === show ? <span key={index} className={show === "del" ? "ai-del" : "ai-ins"}>{op.text}</span> : null,
      )}
    </span>
  );
}

/**
 * One card per proposed block, rendered into the empty slot the editor leaves right after that block (Agent
 * board, "Editor · block diff"): Accept, Reject and Tweak for the block, the diff beside it in side-by-side
 * mode, an "out of date" mark when the block was edited since, and Accept all / Reject all once there are
 * several. Nothing reaches the draft until Accept.
 */
export function RewriteCards({ session }: { session: EditorSession }) {
  const { editor } = session;
  const state = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state) : null) });
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({});
  const rewrites = state?.rewrites;
  const layout = state?.layout ?? "inline";

  // On a phone the card holds the whole diff (board 9), so the text itself only marks which block it is about.
  const phone = usePhoneEditor();
  useEffect(() => {
    editor?.commands.setDiffLayout(phone ? "side" : storedLayout());
  }, [editor, phone]);

  // The slots are widgets the editor adds when it draws a proposal; find them once it has.
  useLayoutEffect(() => {
    if (!editor || !rewrites) return;
    const found: Record<string, HTMLElement> = {};
    for (const slot of editor.view.dom.querySelectorAll<HTMLElement>("[data-ai-part]")) found[slot.dataset.aiPart ?? ""] = slot;
    setSlots((current) => {
      const same = Object.keys(found).length === Object.keys(current).length && Object.entries(found).every(([id, slot]) => current[id] === slot);
      return same ? current : found;
    });
  }, [editor, rewrites]);

  if (!editor || !rewrites || rewrites.length === 0) return null;
  const choose = (next: DiffLayout) => {
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // The choice still applies for this session.
    }
    editor.commands.setDiffLayout(next);
  };

  return (
    <>
      {rewrites.map((rewrite, index) => {
        const slot = slots[rewrite.id];
        if (!slot) return null;
        return createPortal(
          <PartCard
            key={rewrite.id}
            session={session}
            rewrite={rewrite}
            position={rewrites.length > 1 ? { index: index + 1, of: rewrites.length } : null}
            layout={layout}
            onLayout={index === 0 ? choose : null}
            summary={index === rewrites.length - 1 && rewrites.length > 1}
            count={rewrites.length}
          />,
          slot,
          rewrite.id,
        );
      })}
    </>
  );
}

function PartCard({
  session,
  rewrite,
  position,
  layout,
  onLayout,
  summary,
  count,
}: {
  session: EditorSession;
  rewrite: Rewrite;
  position: { index: number; of: number } | null;
  layout: DiffLayout;
  /** Given to the first card only: the Inline / Side by side switch sits above it. */
  onLayout: ((layout: DiffLayout) => void) | null;
  /** True on the last card of several: the Accept all row sits under it. */
  summary: boolean;
  count: number;
}) {
  const { editor, aiModel } = session;
  const phone = usePhoneEditor();
  const [busy, setBusy] = useState(false);
  const [tweak, setTweak] = useState("");
  const delta = wordDelta(rewrite.ops);
  const tweakable = Boolean(rewrite.instruction);

  if (!editor) return null;
  const doTweak = () => {
    const asked = tweak.trim();
    if (!asked || busy) return;
    setBusy(true);
    setTweak("");
    tweakRewrite(session, rewrite, asked)
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };
  return (
    <div className="ag-bk">
      {onLayout && (
        <div className="k-seg" role="group" aria-label="How a proposal is shown">
          {(["inline", "side"] as const).map((option) => (
            <button key={option} type="button" className={layout === option ? "on" : undefined} aria-pressed={layout === option} onClick={() => onLayout(option)}>
              {option === "inline" ? "Inline" : "Side by side"}
            </button>
          ))}
        </div>
      )}
      {phone ? (
        <div className="hd ph">
          <span>
            ✦ {rewrite.kind} · ¶ {editor.state.doc.resolve(Math.min(rewrite.from, editor.state.doc.content.size)).index(0) + 1}
          </span>
          <span>{wordCounts(rewrite.ops)}</span>
        </div>
      ) : (
      <div className="hd">
        <span className="tp" style={{ "--c": "var(--vio)" } as CSSProperties}>
          {rewrite.kind.toLowerCase()}
        </span>
        <b>{position ? `Block ${position.index} of ${position.of}` : "Selection"}</b>
        <span className="sp" />
        {aiModel && <span className="cap">{aiModel}</span>}
        <span>{delta === 0 ? "same length" : `${delta < 0 ? "−" : "+"}${Math.abs(delta)} words`}</span>
      </div>
      )}
      {phone && (
        <div className="ag-md">
          {rewrite.ops.map((op, index) => (op.op === "keep" ? op.text : <span key={index} className={op.op === "del" ? "ai-del" : "ai-ins"}>{op.text}</span>))}
        </div>
      )}
      {!phone && layout === "side" && (
        <div className="ag-df">
          <div>
            <span className="lb">Now</span>
            <Side ops={rewrite.ops} show="del" />
          </div>
          <div>
            <span className="lb">Proposed</span>
            <Side ops={rewrite.ops} show="ins" />
          </div>
        </div>
      )}
      <div className="k-ai-acts ag-tw">
        <button type="button" className="go" onClick={() => void runAction("editor.acceptRewrite", { id: rewrite.id })}>
          Accept <KeyHint>⌘↵</KeyHint>
        </button>
        <button type="button" onClick={() => editor.chain().focus().rejectRewrite(rewrite.id).run()}>
          Reject <KeyHint>esc</KeyHint>
        </button>
        {tweakable && (
          <div className="ag-tweak">
            <input
              {...fieldProps("chat")}
              value={tweak}
              disabled={busy}
              onChange={(event) => setTweak(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  doTweak();
                }
              }}
              placeholder="Tweak this block: shorter, plainer, add an example"
              aria-label="Tweak this block"
            />
            <button type="button" disabled={busy || !tweak.trim()} onClick={doTweak}>
              {busy ? "Asking…" : "Tweak"}
            </button>
          </div>
        )}
        {rewrite.warning && (
          <span className="tp" style={{ "--c": "var(--warn)" } as CSSProperties}>
            {rewrite.warning}
          </span>
        )}
        {rewrite.stale && (
          <span className="tp" style={{ "--c": "var(--warn)" } as CSSProperties}>
            you edited this block
          </span>
        )}
      </div>
      {busy && <Working label="Rewriting this block" />}
      {summary && (
        <div className="k-ai-acts ag-tw">
          <button type="button" className="go" onClick={() => acceptAllRewrites(editor)}>
            Accept all {count} <KeyHint>⇧⌘↵</KeyHint>
          </button>
          <button type="button" onClick={() => editor.chain().focus().dismissSuggestion().run()}>
            Reject all
          </button>
          <span className="ag-cnt">
            <KeyWords>⌘Z undoes one block</KeyWords>
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * On a phone the proposal's buttons are one 44px bar above the toolbar, where the thumb is (board 9 "the answer", M49):
 * Accept, Reject and a ⋯ menu for what the card's row holds on a desktop (tweak, accept or reject every block).
 */
export function PhoneRewriteBar({ session }: { session: EditorSession }) {
  const { editor } = session;
  const state = useEditorState({ editor, selector: ({ editor: e }) => (e ? aiSuggestion(e.state) : null) });
  const [more, setMore] = useState<HTMLElement | null>(null);
  const [tweak, setTweak] = useState("");
  const [busy, setBusy] = useState(false);
  const rewrites = state?.rewrites ?? [];
  const first = rewrites[0];
  if (!editor || !first) return null;

  const doTweak = () => {
    const asked = tweak.trim();
    if (!asked || busy) return;
    setBusy(true);
    setTweak("");
    setMore(null);
    tweakRewrite(session, first, asked)
      .catch(session.aiFailed)
      .finally(() => setBusy(false));
  };
  const tweakable = Boolean(first.instruction);
  return (
    <div className="ed-mrbar" role="group" aria-label="Proposed change">
      <button type="button" className="go" onClick={() => void runAction("editor.acceptRewrite", { id: first.id })}>
        Accept
      </button>
      <button type="button" onClick={() => editor.chain().focus().rejectRewrite(first.id).run()}>
        Reject
      </button>
      {(tweakable || rewrites.length > 1) && (
        <button type="button" className="more" aria-label="More" aria-haspopup="dialog" onClick={(event) => setMore(more ? null : event.currentTarget)}>
          <LineIcon name="more" />
        </button>
      )}
      {more && (
        <Popover anchor={more} align="end" onClose={() => setMore(null)} className="ed-why">
          {tweakable && (
            <div className="ed-tweak">
              <input {...fieldProps("chat")} className="k-inp" value={tweak} onChange={(event) => setTweak(event.target.value)} onKeyDown={(event) => event.key === "Enter" && doTweak()} placeholder="Tweak: shorter, plainer, add an example" aria-label="Tweak this block" />
              <button type="button" className="k-btn go sm" disabled={!tweak.trim()} onClick={doTweak}>
                Tweak
              </button>
            </div>
          )}
          {rewrites.length > 1 && (
            <>
              <button
                type="button"
                className="k-btn sm"
                onClick={() => {
                  runAction("editor.acceptRewrites");
                  setMore(null);
                }}
              >
                Accept all {rewrites.length}
              </button>
              <button
                type="button"
                className="k-btn sm"
                onClick={() => {
                  editor.chain().focus().dismissSuggestion().run();
                  setMore(null);
                }}
              >
                Reject all
              </button>
            </>
          )}
        </Popover>
      )}
    </div>
  );
}
