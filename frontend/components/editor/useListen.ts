"use client";

import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { useCallback, useEffect, useRef } from "react";
import { draftSentences, sentenceAt, type SpokenSentence } from "../../lib/editor/spokenDraft";
import { passageOf, useSpeech, type ReadAloud } from "../post/useSpeech";

/**
 * Reads the draft to its author, sentence by sentence, marking the one being read: a clumsy sentence is easier to hear than to
 * see. It starts from the caret when the author has moved it, and from where it stopped otherwise; an edit stops the voice, so
 * the author can fix what they heard and press play again from there.
 */
export function useListen(editor: Editor | null): ReadAloud {
  const sentences = useRef<SpokenSentence[]>([]);
  /** Where the caret was when the voice last started: a caret still there says nothing about where to start. */
  const caret = useRef<number | null>(null);

  const collect = useCallback(() => {
    if (!editor) return null;
    sentences.current = draftSentences(editor.state.doc);
    if (sentences.current.length === 0) return null;
    const { from } = editor.state.selection;
    const startAt = from === caret.current ? undefined : sentenceAt(sentences.current, from);
    caret.current = from;
    return { passages: sentences.current.map((sentence) => passageOf(sentence.text)), startAt };
  }, [editor]);

  const show = useCallback(
    (index: number | null) => {
      if (!editor || editor.isDestroyed) return;
      const sentence = index === null ? undefined : sentences.current[index];
      editor.commands.showSpoken(sentence ?? null);
      if (sentence) keepInView(editor, sentence.from);
    },
    [editor],
  );

  const listen = useSpeech({ collect, show });
  const { playing, stop } = listen;
  useEffect(() => {
    if (!editor || !playing) return;
    const onChange = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.docChanged) stop();
    };
    editor.on("transaction", onChange);
    return () => void editor.off("transaction", onChange);
  }, [editor, playing, stop]);
  return listen;
}

function keepInView(editor: Editor, pos: number) {
  const { node } = editor.view.domAtPos(pos);
  (node instanceof HTMLElement ? node : node.parentElement)?.scrollIntoView({ block: "nearest" });
}
