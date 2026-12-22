"use client";

import { useEffect } from "react";
import type { Editor } from "@tiptap/core";
import { dropStaged, listStaged, stageEdit, type StagedEdit } from "../../lib/agent/staged";
import type { Renderer as MarkdownRenderer } from "../../lib/editor/renderWasm";
import { locateQuote } from "../../lib/editor/rewriteTargets";
import { inlineAnswer } from "./aiTasks";
import { aiSuggestion, appliedStaged, createRewrite } from "./extensions/aiSuggestion";
import { refill } from "./refill";
import type { EditorSession } from "./useEditorSession";

/**
 * Keeps the server's staged edits in step with their cards. An edit is named by the id its card was made with, also after an
 * undone rejection has staged it again under a new one.
 */
function stagedOnServer(slug: string) {
  const entries = new Map<string, { edit: StagedEdit; onServer: boolean; id: Promise<string | null> }>();
  return {
    add(edit: StagedEdit) {
      entries.set(edit.id, { edit, onServer: true, id: Promise.resolve(edit.id) });
    },
    want(key: string, onServer: boolean) {
      const entry = entries.get(key);
      if (!entry || entry.onServer === onServer) return;
      entry.onServer = onServer;
      // One request at a time for each edit, so a quick undo cannot overtake the delete it answers.
      entry.id = entry.id
        .then(async (id) => {
          if (onServer) return id ?? (await stageEdit(slug, entry.edit.quote, entry.edit.replacement)).id;
          if (id) await dropStaged(slug, id);
          return null;
        })
        .catch(() => null);
    },
  };
}

/**
 * Edits the assistant staged for this post (it never saves a change to a live post): each appears as a rewrite card when the
 * editor opens, goes live only when the owner applies it and presses Save, and is dropped from the server only when its card
 * is rejected (undoing that stages it again) or applied and saved (`stagedInSave`). An edit whose words are no longer in the
 * draft is said so and stays staged for the next time.
 */
export function useStagedEdits(session: EditorSession): void {
  const { editor, initial, notify } = session;

  useEffect(() => {
    if (!editor || !initial.slug) return;
    const server = stagedOnServer(initial.slug);
    editor.storage.aiSuggestion.staged = server;
    const follow = () => {
      const { rewrites, rejected } = aiSuggestion(editor.state);
      for (const { staged } of rejected) if (staged) server.want(staged, false);
      for (const { staged } of rewrites) if (staged) server.want(staged, true);
    };
    editor.on("transaction", follow);
    let cancelled = false;
    void listStaged(initial.slug)
      .then((edits) => {
        if (cancelled) return;
        let missing = 0;
        for (const edit of edits) {
          const place = locateQuote(editor.state.doc, edit.quote, { from: 0, to: 0 });
          const content = place ? inlineAnswer(session, edit.replacement) : null;
          if (!place || typeof content === "string" || content === null) {
            missing += 1;
            continue;
          }
          server.add(edit);
          editor.commands.putRewrites([{ ...createRewrite(editor.state.doc, { ...place, content, kind: "Assistant" }), staged: edit.id }]);
        }
        if (missing > 0) {
          notify({ icon: "✦", tone: "var(--warn)", text: `${missing} suggested edit${missing > 1 ? "s" : ""} from the assistant no longer fit`, detail: "the words changed since it read the post" });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      editor.off("transaction", follow);
    };
    // The edits are read once when the post opens; `session` only supplies the renderer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, initial.slug]);
}

/**
 * Called as a save starts, with the Markdown when the Markdown view holds the body. What it returns is called once the save
 * has succeeded, and drops the staged edits that save put live: those applied to the draft and not undone since.
 */
export function stagedInSave(editor: Editor, renderer: MarkdownRenderer, markdownBody: string | null): () => void {
  const state = markdownBody === null ? editor.state : editor.state.apply(refill(editor.state, renderer.parse(markdownBody)));
  const ids = appliedStaged(state);
  return () => {
    if (ids.length === 0) return;
    for (const id of ids) editor.storage.aiSuggestion.staged?.want(id, false);
    if (!editor.isDestroyed) editor.commands.forgetStaged(ids);
  };
}
