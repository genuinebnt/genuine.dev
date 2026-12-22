"use client";

import { createDocument } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { adminCuttings } from "../../lib/admin/client";
import { insertTargetAt } from "../../lib/editor/composeTargets";
import { placeFor } from "../../lib/editor/cuttings";
import { CuttingsKeeper, type Cutting } from "../../lib/editor/cuttingsKeeper";
import { queueCutting, sendCuttings } from "../../lib/editor/cuttingsOutbox";
import { isAcceptance } from "./extensions/aiSuggestion";
import { REFILL } from "./refill";
import type { EditorSession } from "./useEditorSession";

/** How long the author pauses before what left the page counts as cut. */
const SETTLE_MS = 1200;

/** `list` is what waits, newest first; `failed` when an earlier visit's cuttings could not be fetched. */
export type CuttingsState = {
  list: Cutting[];
  failed: boolean;
  retry: () => void;
  /** Whether the place it was cut from is still there. */
  hasPlace: (cutting: Cutting) => boolean;
  /** Puts it back in the text. Without `atCursor` it goes where it was. */
  putBack: (cutting: Cutting, atCursor?: boolean) => void;
  markdownOf: (cutting: Cutting) => string;
  remove: (cutting: Cutting) => void;
};

const childrenOf = (doc: Node): Node[] => Array.from({ length: doc.childCount }, (_, index) => doc.child(index));

/** Undo and redo, and a text taken from somewhere else (a version, another device), are not cuts. */
function isNotACut(tr: Transaction): boolean {
  if (tr.getMeta("history$")) return true;
  return tr.getMeta("preventUpdate") !== undefined && !tr.getMeta(REFILL);
}

/** What was cut from this draft (EditorRoom board, section 3). It watches the page, keeps what leaves it with the document, and puts it back. */
export function useCuttings(session: EditorSession): CuttingsState {
  const { editor, renderer, initial, markdownText, editMarkdown, historyVersion, savedSlug, notify } = session;
  const [list, setList] = useState<Cutting[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const parse = useCallback((markdown: string) => createDocument(renderer.parse(markdown), editor.schema), [renderer, editor]);
  const serialize = useCallback((blocks: Node[]) => renderer.serialize(editor.schema.topNodeType.create(null, blocks)), [renderer, editor]);
  const [keeper] = useState(
    () =>
      new CuttingsKeeper(editor.state.doc, {
        markdownOf: serialize,
        // A new document has no address yet; its cuttings are sent with its first save.
        store: (id, body) => savedSlug.current && queueCutting(savedSlug.current, id, body),
        changed: setList,
      }),
  );

  const markdownRef = useRef(markdownText);
  useLayoutEffect(() => {
    markdownRef.current = markdownText;
  });
  /** The document on screen, from whichever view owns it. */
  const page = useCallback(() => (markdownRef.current === null ? editor.state.doc : parse(markdownRef.current)), [editor, parse]);
  const timer = useRef(0);
  const settle = useCallback(() => {
    window.clearTimeout(timer.current);
    keeper.settle(page());
  }, [keeper, page]);
  const settleSoon = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(settle, SETTLE_MS);
  }, [settle]);

  useEffect(() => {
    const onTransaction = ({ transaction }: { transaction: Transaction }) => {
      // Behind the Markdown view the document is not what the author sees; that view's text is watched instead.
      if (!transaction.docChanged || markdownRef.current !== null) return;
      if (isAcceptance(transaction)) keeper.rebase(editor.state.doc);
      else if (isNotACut(transaction)) {
        window.clearTimeout(timer.current);
        keeper.settle(transaction.before, editor.state.doc);
      } else settleSoon();
    };
    const { aiSuggestion } = editor.storage;
    aiSuggestion.accepting = ({ from, to, text, cutAs }) => {
      settle();
      if (cutAs) keeper.aboutToDrop(editor.state.doc, { from, to, text, origin: cutAs });
    };
    // Leaving, or switching away, does not wait for the pause.
    const onHide = () => document.visibilityState === "hidden" && settle();
    const onOnline = () => void sendCuttings();
    editor.on("transaction", onTransaction);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", settle);
    window.addEventListener("online", onOnline);
    return () => {
      editor.off("transaction", onTransaction);
      aiSuggestion.accepting = null;
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", settle);
      window.removeEventListener("online", onOnline);
      settle();
    };
  }, [editor, keeper, settle, settleSoon]);

  useEffect(() => {
    if (markdownText !== null) settleSoon();
  }, [markdownText, settleSoon]);

  useEffect(() => {
    if (!initial.slug) return;
    let cancelled = false;
    // What the last visit left behind goes first, so that it is in the answer.
    sendCuttings()
      .then(() => adminCuttings(initial.slug))
      .then((items) => {
        if (cancelled) return;
        keeper.load(items, (markdown) => childrenOf(parse(markdown)));
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [initial.slug, keeper, parse, attempt]);

  // The first save gave the document its address.
  const firstSave = !initial.slug && historyVersion === 1;
  useEffect(() => {
    if (firstSave) keeper.storeAll();
  }, [firstSave, keeper]);

  const hasPlace = useCallback((cutting: Cutting) => placeFor(page(), cutting) !== null, [page]);
  const putBack = useCallback(
    (cutting: Cutting, atCursor = false) => {
      settle();
      const doc = page();
      const place = placeFor(doc, cutting);
      const target = atCursor ? insertTargetAt(doc, editor.state.selection.from) : place === null ? null : { from: place, to: place };
      if (!target) return;
      if (markdownRef.current !== null) {
        const next = doc.replace(target.from, target.to, new Slice(Fragment.from(cutting.blocks), 0, 0));
        editMarkdown(renderer.serialize(next));
        keeper.settle(next);
        return;
      }
      const tr = closeHistory(editor.state.tr).replaceWith(target.from, target.to, cutting.blocks);
      const end = target.from + cutting.blocks.reduce((size, block) => size + block.nodeSize, 0);
      editor.view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(end), -1)).scrollIntoView());
      editor.view.focus();
      settle();
    },
    [settle, page, editor, editMarkdown, renderer, keeper],
  );
  const remove = useCallback(
    ({ id }: Cutting) => {
      keeper.setDeleted(id, true);
      notify({ icon: "✕", tone: "var(--dim)", text: "Cutting deleted", action: { label: "Undo", run: () => keeper.setDeleted(id, false) } });
    },
    [keeper, notify],
  );
  const markdownOf = useCallback((cutting: Cutting) => serialize(cutting.blocks), [serialize]);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((count) => count + 1);
  }, []);
  return { list, failed, retry, hasPlace, putBack, markdownOf, remove };
}
