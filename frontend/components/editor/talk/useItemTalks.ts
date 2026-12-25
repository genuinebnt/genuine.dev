"use client";

import { createDocument, type Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { runAction } from "../../../lib/actions/registry";
import { adminDropItemTalk, adminItemTalks, adminKeepItemTalk, type AiComposeReq } from "../../../lib/admin/client";
import { recordOutcome } from "../../../lib/admin/outcomes";
import { previewChanges, type AskedPart } from "../../../lib/editor/askBlock";
import { keepSentence } from "../../../lib/editor/convert";
import { ProposalRefused } from "../../../lib/editor/proposalChecks";
import type { Renderer as MarkdownRenderer } from "../../../lib/editor/renderWasm";
import { answered, asked, decided, ended, inPost, isWriting, lookAt, readStored, textAt, versionName, withVersion, type Talk } from "../../../lib/editor/talk";
import { failureWords } from "../../../lib/failureWords";
import type { ComposeTarget } from "../draftMarkdown";
import { bringBack, closeItem, forget, itemTalks, openItem, openTalk, placeItem, reopen, setOpen, setStep, setTalk, stored, talkOf, type Open } from "../extensions/itemTalks";
import { answerTo, Unusable, type Desk } from "./answer";
import type { Task } from "./task";

/** What was just decided about an item, and what Undo goes back to. */
export type Settled = { said: string; undo?: { talk: Talk; text: string } };

/** How long after the last change a talk is stored. */
const SETTLE_MS = 1_500;
/** What the answers are counted as among the kept and discarded ones, when a tool of its own did not ask. */
const COUNTED_AS = "Ask on an item";

type Last = { task: Task; part: AskedPart | null; words: string | null };

/**
 * Asking about the items of the draft: runs what is asked, keeps the versions that come back with the post, and writes one into the draft
 * only when the author keeps it. The talks themselves are in the editor's state (`extensions/itemTalks`), where they follow their items.
 */
export function useItemTalks({ editor, renderer, post, slug, addressOf, isFirstSave, notify }: {
  editor: Editor;
  renderer: MarkdownRenderer;
  post: () => Pick<AiComposeReq, "document" | "meta">;
  /** The post that was opened, or nothing for a new one. */
  slug: string;
  /** Its address once it has been saved. */
  addressOf: () => string | null | undefined;
  isFirstSave: boolean;
  notify: (toast: { icon: "alert" | "check" | "star"; tone: string; text: string; detail?: string }) => void;
}) {
  const running = useRef(new Map<string, AbortController>());
  const last = useRef(new Map<string, Last>());
  const [settled, setSettled] = useState<Record<string, Settled | undefined>>({});
  const postRef = useRef(post);
  useEffect(() => {
    postRef.current = post;
  });

  const parse = useCallback((markdown: string): Node[] => {
    const doc = createDocument(renderer.parse(markdown), editor.schema);
    return Array.from({ length: doc.childCount }, (_, index) => doc.child(index));
  }, [renderer, editor]);
  useEffect(() => {
    const controllers = running.current;
    return () => controllers.forEach((controller) => controller.abort());
  }, []);
  useKept({ editor, parse, slug, addressOf, isFirstSave, notify });

  const settle = useCallback((id: string, next?: Settled) => setSettled((now) => ({ ...now, [id]: next })), []);

  /** Asks about the item whose box is open. */
  const askOpen = useCallback(
    async (id: string, { task, part, words }: Last) => {
      const item = talkOf(editor.state, id);
      if (!item || isWriting(item.talk)) return;
      const controller = new AbortController();
      const { signal } = controller;
      running.current.set(id, controller);
      last.current.set(id, { task, part, words });
      settle(id);
      const turn = crypto.randomUUID();
      const { talk } = item;
      const about = part?.name ?? (words ? `“${words.length > 60 ? `${words.slice(0, 60)}…` : words}”` : undefined);
      setTalk(editor, id, (now) => asked(now, { id: turn, asked: task.asked, ...(about ? { about } : {}) }));
      if (openTalk(editor.state)?.id === id) setOpen(editor, { part: null, words: null, wants: null, beside: null });
      const desk: Desk = { renderer, parse, assist: editor.storage.bridge.assist, post: () => postRef.current() };
      try {
        const say = (step: string) => !signal.aborted && setStep(editor, id, step);
        const answer = await answerTo(desk, { doc: editor.state.doc, from: item.from, to: item.to, talk, part, words, signal, say }, task);
        if (!signal.aborted) setTalk(editor, id, (now) => answered(now, turn, answer));
      } catch (error) {
        if (signal.aborted) return;
        const why = error instanceof Unusable || error instanceof ProposalRefused ? error.message : failureWords(error, "The assistant could not answer");
        setTalk(editor, id, (now) => ended(now, turn, "failed", why));
        if (openTalk(editor.state)?.id !== id) notify({ icon: "alert", tone: "var(--bad)", text: "A question about an item was not answered", detail: why });
      } finally {
        if (running.current.get(id) === controller) running.current.delete(id);
      }
    },
    [editor, renderer, parse, settle, notify],
  );

  /** Writes `text` in the item's place, as one undo step. */
  const put = useCallback(
    (id: string, text: string): boolean => {
      const item = talkOf(editor.state, id);
      if (!item || item.gone) return false;
      const blocks = text ? parse(text) : [];
      const { from, to } = item;
      if (from === to && blocks.length === 0) return true;
      const result = runAction("editor.putIn", { from, to, content: blocks.map((block) => block.toJSON()), stay: true });
      if (!result.ok) return false;
      placeItem(editor, id, { from, to: from + blocks.reduce((size, block) => size + block.nodeSize, 0) });
      return true;
    },
    [editor, parse],
  );

  return useMemo(() => {
    const current = () => {
      const open = openTalk(editor.state);
      const item = open && talkOf(editor.state, open.id);
      return open && item ? { open, item, talk: item.talk } : null;
    };
    const countedAs = (id: string) => last.current.get(id)?.task.countedAs ?? COUNTED_AS;
    /** Opens the box for `place`, which is widened to whole blocks; what was selected is what the question is about. */
    const open = (place: ComposeTarget, about: Partial<Omit<Open, "id">> = {}): string => {
      const { doc } = editor.state;
      const target = place.mode === "replace" ? widened(doc, place) : place;
      const words = place.mode === "replace" ? partOf(doc, place, target) : null;
      return openItem(editor, target, { words, ...about });
    };
    return {
      settled,
      parse,
      open,
      reopen: (id: string) => reopen(editor, id),
      close: () => closeItem(editor),
      set: (next: Partial<Omit<Open, "id">>) => setOpen(editor, next),
      /** Opens the box there and asks at once. */
      ask: (task: Task, place: ComposeTarget, about: Partial<Omit<Open, "id">> = {}) => {
        const id = open(place, about);
        const now = openTalk(editor.state);
        void askOpen(id, { task, part: now?.part ?? null, words: now?.words ?? null });
      },
      /** Asks about what is open, and about the part or the words it holds. */
      go: (task: Task, part?: AskedPart | null) => {
        const now = current();
        if (now) void askOpen(now.item.id, { task, part: part ?? now.open.part, words: now.open.words });
      },
      again: () => {
        const now = current();
        const before = now && last.current.get(now.item.id);
        if (now && before) void askOpen(now.item.id, before);
      },
      canAskAgain: (id: string) => last.current.has(id),
      stop: () => {
        const now = current();
        if (!now) return;
        running.current.get(now.item.id)?.abort();
        running.current.delete(now.item.id);
        const turn = now.talk.turns.at(-1);
        if (turn?.state === "writing") setTalk(editor, now.item.id, (talk) => ended(talk, turn.id, "stopped", "Stopped. Nothing was changed."));
      },
      lookAt: (at: number) => {
        const now = current();
        if (!now) return;
        settle(now.item.id);
        setTalk(editor, now.item.id, (talk) => lookAt(talk, at));
      },
      tick: (change: number, on: boolean) => {
        const now = current();
        const version = now && now.talk.versions[now.talk.at - 1];
        if (!now || !version?.ticks) return;
        const { ticks } = version;
        const chosen = on ? [...ticks.on, change].toSorted((a, b) => a - b) : ticks.on.filter((one) => one !== change);
        const made = chosen.length > 0 ? previewChanges(renderer, ticks, new Set(chosen)) : null;
        const markdown = chosen.length === 0 ? ticks.base : (made?.block ?? version.markdown);
        settle(now.item.id);
        setTalk(editor, now.item.id, (talk) => withVersion(talk, talk.at, { markdown, ticks: { ...ticks, on: chosen } }));
      },
      /** Puts a sentence the version left out back at its end. */
      putBack: (sentence: string) => {
        const now = current();
        const version = now && now.talk.versions[now.talk.at - 1];
        if (now && version) setTalk(editor, now.item.id, (talk) => withVersion(talk, talk.at, { markdown: keepSentence(version.markdown, sentence), lost: version.lost.filter((one) => one !== sentence) }));
      },
      /** A version made of sentences the author picked from the others. */
      mix: (markdown: string) => {
        const now = current();
        if (!now) return;
        const id = crypto.randomUUID();
        settle(now.item.id);
        setTalk(editor, now.item.id, (talk) => answered(asked(talk, { id, asked: "Mix them" }), id, { said: "The sentences you picked, in your order.", versions: [{ markdown, notes: [], lost: [] }] }));
      },
      /** Puts the version looked at into the draft, or the author's own back into it. */
      keep: () => {
        const now = current();
        if (!now) return;
        const { item, talk } = now;
        if (inPost(talk, item.now) === talk.at) return;
        if (!put(item.id, textAt(talk, talk.at))) return notify({ icon: "alert", tone: "var(--warn)", text: "It does not fit there", detail: "The draft changed since. Ask again." });
        recordOutcome(countedAs(item.id), talk.at > 0 ? "accepted" : "rejected", talk.versions[(talk.at || (inPost(talk, item.now) ?? 0)) - 1]?.by);
        setTalk(editor, item.id, () => decided(talk, talk.at));
        setOpen(editor, { beside: null });
        settle(item.id, { said: talk.at > 0 ? `${versionName(talk.at)} is in your post.` : "Yours is back.", undo: { talk, text: item.now } });
      },
      /** Leaves the draft as it is. The versions stay with the item; for something that was to be added there is no item to stay with. */
      discard: () => {
        const now = current();
        if (!now) return;
        const { item, talk } = now;
        recordOutcome(countedAs(item.id), "rejected", talk.versions[talk.at - 1]?.by);
        if (item.adds && item.from === item.to) return forget(editor, item.id);
        setTalk(editor, item.id, () => decided(talk, inPost(talk, item.now) ?? 0));
        setOpen(editor, { beside: null });
        settle(item.id, { said: "Left as it was. The versions stay here.", undo: { talk, text: item.now } });
      },
      undo: () => {
        const now = current();
        const undo = now && settled[now.item.id]?.undo;
        if (!now || !undo) return;
        if (undo.text !== now.item.now && !put(now.item.id, undo.text)) return;
        setTalk(editor, now.item.id, () => undo.talk);
        settle(now.item.id);
      },
    };
  }, [editor, renderer, parse, askOpen, put, notify, settle, settled]);
}

/** The whole top-level blocks `place` touches. */
function widened(doc: Node, { from, to }: { from: number; to: number }): { from: number; to: number } {
  const [$from, $to] = [doc.resolve(from), doc.resolve(to)];
  return { from: $from.depth > 0 ? $from.before(1) : from, to: $to.depth > 0 ? $to.after(1) : to };
}

/** The words `place` covers when that is less than the text of the blocks in `target`. */
function partOf(doc: Node, place: { from: number; to: number }, target: { from: number; to: number }): string | null {
  const read = ({ from, to }: { from: number; to: number }) => doc.textBetween(from, to, "\n").trim();
  const words = read(place);
  return words && words !== read(target) ? words : null;
}

/** Stores each talk with the post a moment after it changes, and brings them back when the post is opened. */
function useKept({ editor, parse, slug, addressOf, isFirstSave, notify }: Pick<Parameters<typeof useItemTalks>[0], "editor" | "slug" | "addressOf" | "isFirstSave" | "notify"> & { parse: (markdown: string) => Node[] }) {
  /** What the server has of each talk, by the item's id. */
  const kept = useRef(new Map<string, string>());
  const isTold = useRef(false);

  const send = useCallback(() => {
    const address = addressOf();
    if (!address) return;
    const failed = () => {
      if (isTold.current) return;
      isTold.current = true;
      notify({ icon: "alert", tone: "var(--warn)", text: "What was asked could not be stored", detail: "The versions stay here until you leave the page." });
    };
    const { items } = itemTalks(editor.state);
    for (const item of items) {
      if (item.talk.turns.length === 0) continue;
      // An item that is out of the draft just now is stored as it last stood, for an undo to bring it back.
      const talk = stored(editor.state.doc, item);
      const text = JSON.stringify(talk);
      if (kept.current.get(item.id) === text) continue;
      kept.current.set(item.id, text);
      adminKeepItemTalk(address, item.id, talk).catch(() => {
        kept.current.delete(item.id);
        failed();
      });
    }
    for (const id of kept.current.keys()) {
      if (items.some((item) => item.id === id)) continue;
      kept.current.delete(id);
      adminDropItemTalk(address, id).catch(failed);
    }
  }, [editor, addressOf, notify]);

  useEffect(() => {
    let timer = 0;
    let seen = itemTalks(editor.state).items;
    const onTransaction = () => {
      const { items } = itemTalks(editor.state);
      if (items === seen) return;
      seen = items;
      window.clearTimeout(timer);
      timer = window.setTimeout(send, SETTLE_MS);
    };
    const now = () => {
      window.clearTimeout(timer);
      send();
    };
    const onHide = () => document.visibilityState === "hidden" && now();
    editor.on("transaction", onTransaction);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", now);
    return () => {
      editor.off("transaction", onTransaction);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", now);
      if (!editor.isDestroyed) now();
    };
  }, [editor, send]);

  // A new post has no address until its first save.
  useEffect(() => {
    if (isFirstSave) send();
  }, [isFirstSave, send]);

  useEffect(() => {
    if (!slug) return;
    let isLeft = false;
    adminItemTalks(slug)
      .then((found) => {
        if (isLeft) return;
        const read = found.flatMap(({ id, talk }) => {
          const one = readStored(talk);
          return one ? [{ id, talk: one }] : [];
        });
        bringBack(editor, read, parse);
        for (const item of itemTalks(editor.state).items) if (read.some(({ id }) => id === item.id)) kept.current.set(item.id, JSON.stringify(stored(editor.state.doc, item)));
      })
      .catch((error) => !isLeft && notify({ icon: "alert", tone: "var(--warn)", text: "What was asked before could not be read", detail: failureWords(error, "Reload to try again") }));
    return () => {
      isLeft = true;
    };
  }, [slug, editor, parse, notify]);
}
