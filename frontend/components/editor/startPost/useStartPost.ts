"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { adminStartFacts, adminStartOutlines, adminStartPromise, adminStartQuestion, adminStartSection, adminStartSource, ApiRequestError, type PromiseReview } from "../../../lib/admin/client";
import { aiErrorMessage } from "../../../lib/editor/aiErrorMessage";
import type { EditorFields } from "../../../lib/editor/formState";
import type { Renderer as MarkdownRenderer } from "../../../lib/editor/renderWasm";
import { currentSection, factKey, flowReducer, flowStorageKey, INITIAL_FLOW, liveFacts, parseFlow, type FlowAction, type Proposal } from "../../../lib/editor/startPost/flow";
import { fetchRecipeChanges, NO_CHANGES, saveRecipeChanges, withChanges, type RecipeChange, type RecipeChanges } from "../../../lib/editor/startPost/recipeChanges";
import { isPostKind, type PostKindId, type Recipe } from "../../../lib/editor/startPost/recipes";
import { blankReference } from "../../../lib/references";
import { applyAnswer } from "../applyAnswer";

/** What the flow is waiting on from the server; one call at a time. */
export type Busy = "facts" | "question" | "outlines" | "section" | "promise" | "source" | null;

/** The Settings → AI cap is monthly; its refusal is the only 403 the flow treats as "the limit is used". */
export const isCapReached = (error: unknown): boolean => error instanceof ApiRequestError && error.status === 403 && /paused|cap/i.test(error.reason ?? "");

/**
 * "Start a post" (docs/AGENT-PLAN.md §68.1): the flow's state, kept in this browser per draft, and the calls that move it.
 * The model only proposes; what reaches the draft is a section the owner accepts, and every sentence in one was checked
 * on the server against the owner's own words.
 */
export function useStartPost(deps: {
  tab: string;
  editor: Editor | null;
  renderer: MarkdownRenderer;
  fields: () => EditorFields;
  setField: <K extends keyof EditorFields>(key: K, value: EditorFields[K]) => void;
  markdown: () => string;
  aiReady: boolean;
  notify: (toast: { icon: string; tone: string; text: string; detail?: string }) => void;
  onActiveChange: (active: boolean) => void;
}) {
  const { tab, editor, renderer, fields, setField, markdown, notify, onActiveChange } = deps;
  const [flow, dispatchFlow] = useReducer(flowReducer, INITIAL_FLOW);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ message: string; cap: boolean } | null>(null);
  const [removed, setRemoved] = useState<{ kind: string; preview: string }[]>([]);
  const [interviewDone, setInterviewDone] = useState(false);
  const [review, setReview] = useState<PromiseReview | null>(null);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);
  const flowRef = useRef(flow);
  // Callbacks read the flow as it is when they run, not as it was when they were made.
  useEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  // Read once per draft after mount (storage is not there on the server), then written on every change.
  const key = flowStorageKey(tab);
  useEffect(() => {
    let stored = INITIAL_FLOW;
    try {
      stored = parseFlow(localStorage.getItem(key));
    } catch {
      // Storage blocked: the flow lives for this visit only.
    }
    const draft = fields();
    // A draft opened elsewhere still knows its kind and promise: they are in its metadata.
    dispatchFlow({ type: "load", state: { ...stored, kind: stored.kind ?? (isPostKind(draft.postKind) ? draft.postKind : null), promise: stored.promise || draft.promise } });
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(key, JSON.stringify(flow));
    } catch {
      // Storage blocked: the change holds for this visit only.
    }
  }, [flow, key, loaded]);
  useEffect(() => onActiveChange(flow.active), [flow.active, onActiveChange]);

  const [changes, setChanges] = useState<RecipeChanges>(NO_CHANGES);
  const recipes = useMemo(() => withChanges(changes), [changes]);
  // The owner's recipe changes are read once, when the flow first opens.
  const readChanges = useRef(false);
  useEffect(() => {
    if (!flow.active || readChanges.current) return;
    readChanges.current = true;
    fetchRecipeChanges().then(setChanges, () => undefined);
  }, [flow.active]);
  /** Saves one kind's change (null puts the shipped recipe back); rejects with the server's reason. */
  const changeRecipe = useCallback(
    async (kind: PostKindId, change: RecipeChange | null) => {
      const kinds = { ...changes.kinds };
      if (change) kinds[kind] = change;
      else delete kinds[kind];
      await saveRecipeChanges({ kinds });
      setChanges({ kinds });
    },
    [changes],
  );
  const recipe: Recipe | null = flow.kind ? (recipes.find((candidate) => candidate.id === flow.kind) ?? null) : null;
  const context = useCallback(() => ({ kind: flow.kind ?? "", promise: flow.promise, needs: recipe ? recipe.needs.map((need) => need.label) : [] }), [flow.kind, flow.promise, recipe]);

  const dispatch = useCallback(
    (action: FlowAction) => {
      dispatchFlow(action);
      // The kind and promise belong to the draft (its metadata), so they are saved with it and seen from another device.
      if (action.type === "chooseKind") setField("postKind", action.kind);
      if (action.type === "setPromise") setField("promise", action.promise);
      if (action.type === "reset") {
        setField("postKind", "");
        setField("promise", "");
      }
    },
    [setField],
  );

  /** Runs one server call: a stale answer (the flow moved on) is dropped, and a refusal is shown on the step, not as a toast. */
  const call = useCallback(async <T,>(what: Exclude<Busy, null>, work: () => Promise<T>, then: (value: T) => void) => {
    const ticket = ++latest.current;
    setBusy(what);
    setError(null);
    try {
      const value = await work();
      if (ticket === latest.current) then(value);
    } catch (failure) {
      if (ticket === latest.current) setError({ message: aiErrorMessage(failure), cap: isCapReached(failure) });
    } finally {
      if (ticket === latest.current) setBusy(null);
    }
  }, []);

  const cancel = useCallback(() => {
    latest.current += 1;
    setBusy(null);
  }, []);

  const [unread, setUnread] = useState<string | null>(null);
  /** Reads one source (pasted text, or an arXiv id) into research notes kept in this draft's flow. */
  const readSource = useCallback(
    (input: { text?: string; id?: string }) => {
      setUnread(null);
      return call(
        "source",
        () => adminStartSource(input),
        (read) => {
          if (read.unverifiable || !read.notes) {
            setUnread(read.unverifiable ?? "Nothing could be read from that.");
            return;
          }
          const sourceCount = flowRef.current.sources.length + 1;
          dispatchFlow({ type: "sourceRead", note: { id: `s${sourceCount}`, label: read.reference?.title ?? (input.text ?? "").trim().slice(0, 48), notes: read.notes, reference: read.reference, removed: read.removed.length } });
        },
      );
    },
    [call],
  );
  /** Adds the paper a source was read from to the post's references. */
  const addSourceAsReference = useCallback(
    (reference: { title: string; author: string; url: string }) => {
      const references = fields().references;
      if (references.some((existing) => existing.url === reference.url)) {
        notify({ icon: "✓", tone: "var(--grn)", text: "Already in the references", detail: reference.title });
        return;
      }
      setField("references", [...references, { ...blankReference(), kind: "paper", title: reference.title, url: reference.url, author: reference.author }]);
      notify({ icon: "✓", tone: "var(--grn)", text: "Added to references", detail: reference.title });
    },
    [fields, setField, notify],
  );

  const findFacts = useCallback(
    () =>
      call(
        "facts",
        () => adminStartFacts({ ...context(), pieces: flowRef.current.pieces.map((piece) => ({ id: piece.id, question: piece.question, text: piece.text })) }),
        (out) => {
          setRemoved(out.pieces.flatMap((piece) => piece.removed));
          const scrubbed = new Map(out.pieces.map((piece) => [piece.id, piece.text]));
          dispatchFlow({
            type: "factsLoaded",
            pieces: flowRef.current.pieces.map((piece) => ({ ...piece, text: scrubbed.get(piece.id) ?? piece.text })),
            facts: out.facts,
            gaps: out.gaps,
          });
        },
      ),
    [call, context],
  );

  const askNext = useCallback(
    () =>
      call(
        "question",
        () => adminStartQuestion({ ...context(), asked: flowRef.current.turns.map((turn) => ({ question: turn.question, answer: turn.answer })) }),
        (out) => {
          if (out.done || !out.question) setInterviewDone(true);
          else dispatchFlow({ type: "askQuestion", question: out.question });
        },
      ),
    [call, context],
  );

  const makeOutlines = useCallback(
    () =>
      call(
        "outlines",
        () => adminStartOutlines({ ...context(), facts: liveFacts(flowRef.current).map((fact) => ({ id: fact.id, text: fact.text })) }),
        (out) => {
          dispatchFlow({ type: "shapesLoaded", shapes: out.shapes.map((shape) => ({ name: shape.name, leavesOut: shape.leaves_out, sections: shape.sections.map((section) => ({ title: section.title, factIds: section.fact_ids, purpose: section.purpose })) })) });
        },
      ),
    [call, context],
  );

  /** A section with no facts waits for the owner, so no model is asked and nothing is made up. */
  const draftSection = useCallback(
    (index: number) => {
      const state = flowRef.current;
      const section = state.outline?.[index];
      if (!section) return Promise.resolve();
      if (section.factIds.length === 0) {
        const value: Proposal = { markdown: `## ${section.title}\n\nTODO: you say what belongs in this section`, sources: [], todos: ["say what belongs in this section"], refused: [] };
        dispatchFlow({ type: "proposed", index, value });
        return Promise.resolve();
      }
      const facts = liveFacts(state).filter((fact) => section.factIds.includes(fact.id));
      return call(
        "section",
        () => adminStartSection({ kind: state.kind ?? "", promise: state.promise, title: section.title, facts: facts.map((fact) => ({ id: fact.id, text: fact.text, quote: fact.quote, class: fact.class })), previous: markdown() }),
        (out) => dispatchFlow({ type: "proposed", index, value: out }),
      );
    },
    [call, markdown],
  );

  /** Writes the proposed section at the end of the draft; one undo step. */
  const accept = useCallback(() => {
    const proposal = flowRef.current.proposal;
    if (!editor || !proposal) return;
    const end = editor.state.doc.content.size;
    const plan = flowRef.current.outline?.[proposal.index];
    applyAnswer(editor, renderer, { mode: "insert", from: end, to: end }, proposal.value.markdown, "here", plan?.purpose ? [{ heading: plan.title, line: plan.purpose }] : []);
    dispatchFlow({ type: "accept" });
    notify({ icon: "✦", tone: "var(--vio)", text: "Section added", detail: "⌘Z undoes it" });
  }, [editor, renderer, notify]);

  const checkPromise = useCallback(
    () =>
      call(
        "promise",
        async () => {
          const sections = markdown()
            .split(/^(?=##\s)/m)
            .map((part) => ({ anchor: /^##\s+(.+)$/m.exec(part)?.[1]?.trim() ?? "", text: part.replace(/^##\s+.+$/m, "").trim() }))
            .filter((section) => section.anchor);
          return adminStartPromise({ promise: flowRef.current.promise, sections });
        },
        setReview,
      ),
    [call, markdown],
  );

  const progress = { section: currentSection(flow), total: flow.outline?.length ?? 0 };
  return { flow, dispatch, recipe, recipes, changeRecipe, readSource, addSourceAsReference, unread, busy, error, setError, removed, interviewDone, review, progress, cancel, findFacts, askNext, makeOutlines, draftSection, accept, checkPromise, factKey };
}

export type StartPost = ReturnType<typeof useStartPost>;
