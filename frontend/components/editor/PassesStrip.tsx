"use client";

import { useEffect, useMemo, useReducer, useRef } from "react";
import type { Check } from "../../lib/editor/checks";
import { currentItem, FRESH_PASSES, parsePassState, passItems, passReducer, passStatuses, type PassItem } from "../../lib/editor/passes";
import { doneMeter } from "../../lib/editor/startPost/recipes";
import type { EditorSession } from "./useEditorSession";

/** A post this short has no passes to take yet: there is nothing to order. */
const MIN_WORDS = 300;

/**
 * Edit in passes (board A4, N12): the checks that exist, in the order an editor takes them, one pass at a time, so a finished
 * draft never shows forty suggestions at once. It adds no analysis and runs with the assistant off. Which pass you are in and
 * what you ignored is kept per draft in this browser.
 */
export function PassesStrip({ session, onAction, phone = false }: { session: EditorSession; onAction: (check: Check) => void; phone?: boolean }) {
  const { checks, tab, stats, fields } = session;
  const key = `passes:${tab}`;
  const [state, dispatch] = useReducer(passReducer, FRESH_PASSES);
  const loaded = useRef(false);

  // Read once the draft is open: storage is not there on the server.
  useEffect(() => {
    try {
      dispatch({ type: "load", state: parsePassState(localStorage.getItem(key)) });
    } catch {
      // Storage blocked: the passes start over each visit.
    }
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage blocked: nothing to come back to.
    }
  }, [key, state]);

  const recipes = session.startPost.recipes;
  const needs = useMemo<PassItem[]>(() => {
    const recipe = recipes.find((candidate) => candidate.id === fields.postKind);
    if (!recipe || stats.words < MIN_WORDS) return [];
    return doneMeter(recipe, session.markdown(), null)
      .filter((result) => result.state === "missing")
      .map((result) => ({ id: `need-${result.need.id}`, kind: "need", pass: "structure", title: `The ${recipe.name.toLowerCase()} recipe still needs: ${result.need.label}`, detail: "Nothing in the draft says it yet", check: null }));
    // The markdown is read when the checks settle, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipes, fields.postKind, stats.words, checks]);

  const items = useMemo(() => passItems(checks, needs), [checks, needs]);
  if (stats.words < MIN_WORDS || session.rendered === null) return null;

  const statuses = passStatuses(items, state);
  const now = currentItem(items, state);
  const total = statuses.filter((status) => status.state !== "skipped").reduce((sum, status) => sum + status.left, 0);
  const position = statuses.findIndex((status) => status.state === "on");

  return (
    <div className={`ab-passes${phone ? " phone" : ""}`} data-tile="passes" role="group" aria-label="Edit in passes">
      <div className={`ab-flow${phone ? " phone" : ""}`}>
        {statuses.map((status, index) => (
          <button
            key={status.id}
            type="button"
            className={status.state === "on" ? "on" : status.state}
            aria-current={status.state === "on" ? "step" : undefined}
            aria-label={`${status.label}: ${status.state === "done" ? "done" : `${status.left} left`}`}
            data-tip={`${status.label}: ${status.state === "done" ? "done" : `${status.left} left`}`}
            onClick={() => dispatch({ type: "pick", pass: status.id })}
          >
            <span className={`ab-k ${status.state === "done" ? "g" : status.state === "on" ? "a" : ""}`}>{status.state === "done" ? "✓" : index + 1}</span>
            <b>{status.label}</b>
            <span>{status.state === "done" ? "done" : status.id === "publish" && status.left > 0 ? `report · ${status.left}` : status.state === "skipped" ? "skipped" : `${status.left} left`}</span>
          </button>
        ))}
      </div>
      {now.pass === null ? (
        <p className="ab-m">Every pass is done or skipped: {total === 0 ? "nothing is left to look at." : `${total} left in skipped passes.`}</p>
      ) : now.item === null ? (
        <p className="ab-m">Nothing left in this pass.</p>
      ) : (
        <div className="ab-card">
          <div className="ab-row">
            <span className="ab-k a">
              Pass {position + 1} of {statuses.length} · {now.index + 1} of {now.total}
            </span>
            <button type="button" className="ab-btn sm ghost r" onClick={() => dispatch({ type: "skip", pass: now.pass! })}>
              Skip pass
            </button>
          </div>
          <b>{now.item.title}</b>
          <p>{now.item.detail}</p>
          <div className="ab-btns" data-cloud="">
            {now.item.check?.action && (
              <button type="button" className="ab-btn pri sm" onClick={() => onAction(now.item!.check!)}>
                {now.item.check.action.label}
              </button>
            )}
            {now.item.check?.pos != null && !now.item.check.action && (
              <button type="button" className="ab-btn pri sm" onClick={() => onAction({ ...now.item!.check!, action: { label: "go", ai: false, run: { kind: "goToBlock", pos: now.item!.check!.pos! } } })}>
                Go to it
              </button>
            )}
            {now.item.check?.more?.map((button) => (
              <button key={button.label} type="button" className="ab-btn sm" onClick={() => onAction({ ...now.item!.check!, action: button })}>
                {button.label}
              </button>
            ))}
          </div>
          <div className="ab-btns">
            {now.total > 1 && (
              <button type="button" className="ab-btn sm ghost" onClick={() => dispatch({ type: "next" })}>
                Next item
              </button>
            )}
            <button type="button" className="ab-btn sm ghost" onClick={() => dispatch({ type: "ignoreKind", kind: now.item!.kind })}>
              Ignore this kind
            </button>
          </div>
        </div>
      )}
      <span className="ab-m">Pass ends when its list is empty or ignored</span>
    </div>
  );
}
