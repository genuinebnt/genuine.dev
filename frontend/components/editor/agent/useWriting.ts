"use client";

/**
 * Draws the words of a change in the draft while the model is still writing them (docs/redesign/AgentMotion.dc.html, "Streaming").
 * They are only looked at: the change itself comes with the save, or with the card that asks for a yes, and takes their place.
 */

import { useCallback, useEffect, useRef } from "react";
import type { RunView } from "../../../lib/agent/reducer";
import type { ToolCall } from "../../../lib/agent/wire";
import { blocksOf, findPassage, headingOf, plainBlocks, textMap, type Placed } from "../../../lib/agent/presence/blocks";
import { against, isCallOf, showable, writtenIn, type Written } from "../../../lib/agent/presence/written";
import { motionIsReduced } from "../../../lib/motion";
import { presence, type Span, type Writing } from "../extensions/presence";
import type { EditorSession } from "../useEditorSession";
import { lookAt } from "./motion";

/** How long the words of a change that was made stay up when no save of it reaches this editor (a live post keeps it aside). */
const LANDS_WITHIN_MS = 4000;

type Drawn = Writing & { ring: Span | null; words: string; doing: string };

export function useWriting({
  session,
  view,
  runId,
  isWatched,
  isPaused,
  onShown,
  onDoing,
}: {
  session: EditorSession;
  view: RunView | undefined;
  runId: string | undefined;
  isWatched: boolean;
  /** A paused run has no ring; what the model was writing stays readable. */
  isPaused: boolean;
  /** The first words of a change are about to show at this element. */
  onShown: (element: HTMLElement) => void;
  onDoing: (doing: string | null) => void;
}) {
  const { editor, renderer } = session;
  const slug = session.initial.slug;
  const held = useRef(new Map<string, Written>());
  /** What was drawn and is over: a later piece of the same answer must not bring it back. */
  const over = useRef(new Set<string>());
  const looked = useRef(new Set<string>());
  const ringed = useRef(false);
  const frame = useRef(0);
  const known = useRef<{ doc: unknown; blocks: Placed[] }>({ doc: null, blocks: [] });

  const draw = useCallback(() => {
    if (!editor || editor.isDestroyed) return;
    const { doc } = editor.state;
    if (known.current.doc !== doc) known.current = { doc, blocks: blocksOf(doc) };
    const { blocks } = known.current;
    const plain = (markdown: string) => {
      try {
        // The lines that open and close a `:::` block are how it is written, not what it says.
        return plainBlocks(renderer.parse(markdown.replace(/^:::.*$/gm, "")));
      } catch {
        return [];
      }
    };

    const place = (item: Written): Drawn | null => {
      const soFar = plain(showable(item.text, motionIsReduced()));
      if (item.quote === null) {
        const words = soFar.join("\n\n");
        // Already saved and taken in: the draft ends with it.
        if (!words || (item.text.whole && blocks.at(-1)?.text.trim() === soFar.at(-1))) return null;
        return { id: item.id, struck: null, at: doc.content.size, shape: "block", ring: null, words, doing: "Writing at the end of your draft" };
      }
      const quote = plain(item.quote);
      const found = findPassage(blocks, quote);
      if (!found) return null;
      const [first, last] = [blocks[found.first], blocks[found.last]];
      const ring = { from: first.from, to: last.to };
      const doing = `Rewriting “${headingOf(blocks, found.first) ?? "your draft"}”`;
      const start = first.text.indexOf(quote[0]);
      if (quote.length === 1 && first === last && start >= 0 && first.node.isTextblock) {
        const { stands, words } = against(quote[0], soFar.join("\n"), item.text.whole);
        const { at } = textMap(first.node, first.from);
        const position = (index: number) => at.slice(index).find((pos) => pos >= 0) ?? first.to - 1;
        const end = (at[start + quote[0].length - 1] ?? first.to - 2) + 1;
        const struck = stands < quote[0].length ? { from: position(start + stands), to: end, whole: false } : null;
        return { id: item.id, struck, at: end, shape: "line", ring, words, doing };
      }
      const words = soFar.join("\n");
      return { id: item.id, struck: words || item.text.whole ? { ...ring, whole: true } : null, at: last.to, shape: "block", ring, words, doing };
    };

    const drawn = [...held.current.values()].flatMap((item) => place(item) ?? []);
    const shown = presence.state(editor.state).writing;
    const same = shown.length === drawn.length && drawn.every((item, index) => item.id === shown[index].id && item.at === shown[index].at && item.struck?.from === shown[index].struck?.from && item.struck?.to === shown[index].struck?.to);
    for (const item of drawn) presence.say(editor, item.id, item.words);
    if (!same) presence.write(editor, drawn.map(({ id, struck, at, shape }) => ({ id, struck, at, shape })));

    const latest = drawn.at(-1);
    if (!latest) return;
    onDoing(latest.doing);
    if (latest.ring && !isPaused && !presence.state(editor.state).ring) {
      ringed.current = true;
      presence.ring(editor, { ...latest.ring, still: motionIsReduced(), tag: "Assistant · rewriting" });
    }
    if (looked.current.has(latest.id)) return;
    const dom = latest.ring ? editor.view.nodeDOM(latest.ring.from) : editor.storage.presence.boxes.get(latest.id);
    if (!(dom instanceof HTMLElement) || !dom.isConnected) return;
    looked.current.add(latest.id);
    lookAt(dom);
    onShown(dom);
  }, [editor, renderer, isPaused, onDoing, onShown]);

  /** Takes the words of the changes `ends` picks off the page. True when there were any. */
  const finish = useCallback(
    (ends: (item: Written) => boolean): boolean => {
      const ended = [...held.current.values()].filter(ends);
      if (ended.length === 0) return false;
      window.cancelAnimationFrame(frame.current);
      for (const item of ended) {
        over.current.add(item.id);
        held.current.delete(item.id);
      }
      if (editor && !editor.isDestroyed) {
        if (held.current.size === 0) {
          onDoing(null);
          if (ringed.current) presence.ring(editor, null);
          ringed.current = false;
        }
        presence.write(editor, presence.state(editor.state).writing.filter((item) => held.current.has(item.id)));
        for (const item of ended) presence.say(editor, item.id, null);
      }
      return true;
    },
    [editor, onDoing],
  );

  const finishCall = useCallback((call: Pick<ToolCall, "tool" | "args">) => finish((item) => isCallOf(item, call)), [finish]);
  const finishAll = useCallback(() => finish(() => true), [finish]);

  useEffect(() => {
    if (!editor || !runId || !isWatched) return;
    for (const item of writtenIn(view?.composing, runId)) if (item.slug === slug && !over.current.has(item.id)) held.current.set(item.id, item);
    if (held.current.size === 0) return;
    window.cancelAnimationFrame(frame.current);
    frame.current = window.requestAnimationFrame(draw);
  }, [editor, runId, isWatched, slug, view?.composing, draw]);

  // Refused, failed, or never made: there is nothing to wait for.
  const steps = view?.steps;
  const denied = view?.denied;
  const going = view?.status === "streaming";
  useEffect(() => {
    for (const { call } of denied ?? []) finishCall(call);
    const made = (steps ?? []).filter((step) => step.state === "ok");
    for (const step of steps ?? []) if (step.state === "failed") finishCall(step.call);
    if (!going) finish((item) => !made.some((step) => isCallOf(item, step.call)));
    if (!made.some((step) => [...held.current.values()].some((item) => isCallOf(item, step.call)))) return;
    const timer = window.setTimeout(() => finish((item) => made.some((step) => isCallOf(item, step.call))), LANDS_WITHIN_MS);
    return () => window.clearTimeout(timer);
  }, [steps, denied, going, finish, finishCall]);

  useEffect(() => () => window.cancelAnimationFrame(frame.current), []);

  return { finish, finishCall, finishAll, draw };
}
