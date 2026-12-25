"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { runAction } from "../../../lib/actions/registry";
import { adminStartFacts, adminStartOutlines, adminStartPromise, adminStartQuestion, adminStartSection, adminStartSource, ApiRequestError, type PromiseReview, type SourceReference } from "../../../lib/admin/client";
import { aiErrorMessage } from "../../../lib/editor/aiErrorMessage";
import type { EditorFields } from "../../../lib/editor/formState";
import type { Renderer as MarkdownRenderer } from "../../../lib/editor/renderWasm";
import { currentSection, factKey, flowReducer, flowStorageKey, INITIAL_FLOW, liveFacts, parseFlow, type FlowAction, type Proposal } from "../../../lib/editor/startPost/flow";
import { fetchRecipeChanges, NO_CHANGES, saveRecipeChanges, withChanges, type RecipeChange, type RecipeChanges } from "../../../lib/editor/startPost/recipeChanges";
import { isPostKind, type PostKindId, type Recipe } from "../../../lib/editor/startPost/recipes";
import { blankReference, kindForUrl } from "../../../lib/references";
import { applyAnswer } from "../applyAnswer";
import type { MenuIconName } from "../../ui/menuIcons";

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
  markdown: () => string;
  aiReady: boolean;
  notify: (toast: { icon: MenuIconName; tone: string; text: string; detail?: string }) => void;
  onActiveChange: (active: boolean) => void;
}) {
  const { tab, editor, renderer, fields, markdown, notify, onActiveChange } = deps;
  const [flow, setFlow] = useState(INITIAL_FLOW);
  // The ref moves with the action, not with the render after it, so a call made right after an action reads what the action did.
  const flowRef = useRef(flow);
  const dispatchFlow = useCallback((action: FlowAction) => {
    flowRef.current = flowReducer(flowRef.current, action);
    setFlow(flowRef.current);
  }, []);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ message: string; cap: boolean } | null>(null);
  const [removed, setRemoved] = useState<{ kind: string; preview: string }[]>([]);
  const [interviewDone, setInterviewDone] = useState(false);
  const [review, setReview] = useState<PromiseReview | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);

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
  const cancel = useCallback(() => {
    latest.current += 1;
    setBusy(null);
  }, []);

  const context = useCallback(() => ({ kind: flow.kind ?? "", promise: flow.promise, needs: recipe ? recipe.needs.map((need) => need.label) : [] }), [flow.kind, flow.promise, recipe]);

  const dispatch = useCallback(
    (action: FlowAction) => {
      dispatchFlow(action);
      // The kind and promise belong to the draft (its metadata), so they are saved with it and seen from another device.
      if (action.type === "chooseKind") runAction("editor.setFields", { fields: { postKind: action.kind } });
      if (action.type === "setPromise") runAction("editor.setFields", { fields: { promise: action.promise } });
      if (action.type === "reset") {
        runAction("editor.setFields", { fields: { postKind: "", promise: "" } });
        cancel();
        setError(null);
        setRemoved([]);
        setInterviewDone(false);
        setReview(null);
        setUnread(null);
      }
    },
    [dispatchFlow, cancel],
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

  /** Reads one source (pasted text, a page or an arXiv id) into research notes kept in this draft's flow. True when there are notes. */
  const readSource = useCallback(
    async (input: { text?: string; id?: string }): Promise<boolean> => {
      setUnread(null);
      let kept = false;
      await call(
        "source",
        () => adminStartSource(input),
        (read) => {
          if (read.unverifiable || !read.notes) {
            setUnread(read.unverifiable ?? "Nothing could be read from that.");
            return;
          }
          kept = true;
          dispatchFlow({ type: "sourceRead", note: { label: read.reference?.title ?? (input.text ?? "").trim().slice(0, 48), notes: read.notes, reference: read.reference, removed: read.removed.length, cut: read.cut } });
        },
      );
      return kept;
    },
    [call, dispatchFlow],
  );
  /** Adds the paper or page a source was read from to the post's references. */
  const addSourceAsReference = useCallback(
    (reference: SourceReference) => {
      const references = fields().references;
      if (references.some((existing) => existing.url === reference.url)) {
        notify({ icon: "check", tone: "var(--grn)", text: "Already in the references", detail: reference.title });
        return;
      }
      // Notes kept in this browser before pages could be read say no kind; they were all papers.
      const added = { ...blankReference(), kind: kindForUrl(reference.url, reference.kind ?? "paper"), title: reference.title, url: reference.url, author: reference.author };
      runAction("editor.setFields", { fields: { references: [...references, added] } });
      notify({ icon: "check", tone: "var(--grn)", text: "Added to references", detail: reference.title });
    },
    [fields, notify],
  );

  const findFacts = useCallback(
    () =>
      call(
        "facts",
        () => adminStartFacts({ ...context(), pieces: flowRef.current.pieces.map((piece) => ({ id: piece.id, question: piece.question, path: piece.path, text: piece.text })) }),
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
    [call, context, dispatchFlow],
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
    [call, context, dispatchFlow],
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
    [call, context, dispatchFlow],
  );

  /** A section with no facts waits for the owner, so no model is asked and nothing is made up. */
  const draftSection = useCallback(
    (index: number) => {
      const state = flowRef.current;
      const section = state.outline?.[index];
      if (!section) return Promise.resolve();
      const facts = liveFacts(state).filter((fact) => section.factIds.includes(fact.id));
      if (facts.length === 0) {
        const value: Proposal = { markdown: `## ${section.title}\n\nTODO: you say what belongs in this section`, sources: [], todos: ["say what belongs in this section"], refused: [] };
        dispatchFlow({ type: "proposed", index, value });
        return Promise.resolve();
      }
      return call(
        "section",
        () => adminStartSection({ kind: state.kind ?? "", promise: state.promise, title: section.title, facts: facts.map((fact) => ({ id: fact.id, text: fact.text, quote: fact.quote, class: fact.class, path: fact.path })), previous: markdown() }),
        (out) => dispatchFlow({ type: "proposed", index, value: out }),
      );
    },
    [call, markdown, dispatchFlow],
  );

  /** Writes the proposed section, as the owner left it, at the end of the draft; one undo step. */
  const accept = useCallback((text: string) => {
    const proposal = flowRef.current.proposal;
    if (!editor || !proposal) return;
    const end = editor.state.doc.content.size;
    const plan = flowRef.current.outline?.[proposal.index];
    applyAnswer(editor, renderer, { mode: "insert", from: end, to: end }, text, "here", plan?.purpose ? [{ heading: plan.title, line: plan.purpose }] : []);
    dispatchFlow({ type: "accept" });
    notify({ icon: "star", tone: "var(--vio)", text: "Section added", detail: "⌘Z undoes it" });
  }, [editor, renderer, notify, dispatchFlow]);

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
  return { flow, loaded, dispatch, recipe, recipes, changeRecipe, readSource, addSourceAsReference, unread, busy, error, setError, removed, interviewDone, review, progress, cancel, findFacts, askNext, makeOutlines, draftSection, accept, checkPromise, factKey };
}

export type StartPost = ReturnType<typeof useStartPost>;
