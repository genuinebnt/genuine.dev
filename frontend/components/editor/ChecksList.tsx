"use client";

import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import type { Check, CheckSeverity } from "../../lib/editor/checks";
import { FRESH_PASSES, groupByTitle, openItems, parsePassState, passItems, passReducer, passStatuses, type CheckGroup, type PassItem } from "../../lib/editor/passes";
import { doneMeter } from "../../lib/editor/startPost/recipes";
import { mendDirectives } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";

/** A post this short has no passes to take yet: there is nothing to order. */
const MIN_WORDS = 300;
/** How many places of one finding show before the rest are asked for. */
const PLACES_SHOWN = 3;

const TONE: Record<CheckSeverity, string> = { error: "var(--bad)", warning: "var(--warn)", note: "var(--fnc)" };

/**
 * What the checks found (board A4, N12). What stops a publish is always on top; the rest comes one pass at a time, in the order an
 * editor takes them, and a finding that repeats is said once with its places under it. It adds no analysis and runs with the
 * assistant off. Which pass you are in and what you ignored is kept per draft in this browser.
 */
export function ChecksList({ session, onAction }: { session: EditorSession; onAction: (check: Check) => void }) {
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

  const blockers = useMemo(() => groupByTitle(passItems(checks.filter((check) => check.severity === "error"))), [checks]);
  const items = useMemo(() => passItems(checks.filter((check) => check.severity !== "error"), needs), [checks, needs]);
  const open = openItems(items, state);
  const inPasses = stats.words >= MIN_WORDS && session.rendered !== null;
  const statuses = passStatuses(items, state);
  const current = statuses.find((status) => status.state === "on");
  const shown = !inPasses ? Object.values(open).flat() : current ? open[current.id] : [];
  const mendable = checks.filter((check) => check.action?.run.kind === "mendDirective").length;
  const mendableShown = shown.some((item) => item.check?.action?.run.kind === "mendDirective");
  const hidden = items.filter((item) => state.ignoredKinds.includes(item.kind)).length;
  const skippedLeft = statuses.reduce((sum, status) => sum + (status.state === "skipped" ? status.left : 0), 0);

  return (
    <div className="ed-passes" data-tile="passes" role="group" aria-label="What the checks found">
      {blockers.map((group) => (
        <Finding key={group.title} group={group} session={session} onAction={onAction} />
      ))}
      {inPasses && (
        <div className="ed-steps" role="group" aria-label="Edit in passes">
          {statuses.map((status) => (
            <button
              key={status.id}
              type="button"
              className={status.state}
              aria-current={status.state === "on" ? "step" : undefined}
              aria-label={`${status.label}: ${status.left === 0 ? "nothing left" : `${status.left} left`}${status.state === "skipped" ? ", skipped" : ""}`}
              onClick={() => dispatch({ type: "pick", pass: status.id })}
            >
              <span>{status.short}</span>
              <small>{status.left === 0 ? "✓" : status.left}</small>
            </button>
          ))}
        </div>
      )}
      {inPasses && current && (
        <div className="ed-passes-h">
          <b>{current.label}</b>
          {current.left > 0 && (
            <button type="button" className="ed-quiet" onClick={() => dispatch({ type: "skip", pass: current.id })}>
              Skip this pass
            </button>
          )}
        </div>
      )}
      {mendableShown && mendable > 1 && (
        <button type="button" className="k-btn xs ed-passes-mend" onClick={() => mendDirectives(session)}>
          Fix {mendable} blocks at once
        </button>
      )}
      {groupByTitle(shown).map((group) => (
        <Finding key={group.title} group={group} session={session} onAction={onAction} onIgnore={() => dispatch({ type: "ignoreKind", kind: group.kind })} />
      ))}
      {session.rendered !== null && shown.length === 0 && blockers.length === 0 && (
        <p className="ed-passes-n">{current ? "Nothing left in this pass." : skippedLeft > 0 ? `Every pass is done or skipped, with ${skippedLeft} left in the skipped ones.` : "Nothing left to look at."}</p>
      )}
      {hidden > 0 && (
        <button type="button" className="ed-quiet" onClick={() => dispatch({ type: "showIgnored" })}>
          Show {hidden} ignored
        </button>
      )}
    </div>
  );
}

/** What pressing a place does: its own fix, or going to the block it is about. */
function actionOf(check: Check | null): Check | null {
  if (!check || check.action) return check;
  return check.pos === null ? null : { ...check, action: { label: "go to", ai: false, run: { kind: "goToBlock", pos: check.pos } } };
}

function Finding({ group, session, onAction, onIgnore }: { group: CheckGroup; session: EditorSession; onAction: (check: Check) => void; onIgnore?: () => void }) {
  const [all, setAll] = useState(false);
  const places = all ? group.items : group.items.slice(0, PLACES_SHOWN);
  const severity = group.items[0].check?.severity ?? "note";
  return (
    <section className="ed-issue" style={{ "--c": TONE[severity] } as CSSProperties}>
      <div className="ed-issue-h">
        <i aria-hidden="true" />
        <b>{group.title}</b>
        {group.items.length > 1 && <em>{group.items.length}</em>}
        {onIgnore && (
          <button type="button" className="ed-quiet" aria-label={`Ignore: ${group.title}`} data-tip="Stop showing this kind for this draft" onClick={onIgnore}>
            Ignore
          </button>
        )}
      </div>
      {places.map((item) => {
        const check = actionOf(item.check);
        return (
          <div key={item.id} className="ed-issue-p">
            {check?.action ? (
              <button type="button" onClick={() => onAction(check)}>
                <span>{item.detail}</span>
                <em className={check.action.ai ? "ai" : ""}>{check.action.label}</em>
              </button>
            ) : (
              <p>{item.detail}</p>
            )}
            {check?.more && check.more.length > 0 && (
              <div className="ed-issue-m" data-cloud="">
                {check.more.map((button) => (
                  <button key={button.label} type="button" disabled={button.ai && !session.aiModel} onClick={() => onAction({ ...check, action: button })}>
                    {button.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {places.length < group.items.length && (
        <button type="button" className="ed-quiet" onClick={() => setAll(true)}>
          {group.items.length - places.length} more
        </button>
      )}
    </section>
  );
}
