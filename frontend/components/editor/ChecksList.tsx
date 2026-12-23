"use client";

import { useState, type CSSProperties } from "react";
import type { Check, CheckSeverity } from "../../lib/editor/checks";
import { groupByTitle, type CheckGroup } from "../../lib/editor/passes";
import { mendDirectives } from "./aiTasks";
import type { EditorSession } from "./useEditorSession";
import type { Passes } from "./usePasses";

/** How many places of one finding show before the rest are asked for. */
const PLACES_SHOWN = 3;

const TONE: Record<CheckSeverity, string> = { error: "var(--bad)", warning: "var(--warn)", note: "var(--fnc)" };

/**
 * What the checks found (board A4, N12). What stops a publish is always on top; the rest comes one pass at a time, in the order an
 * editor takes them, and a finding that repeats is said once with its places under it. It adds no analysis and runs with the
 * assistant off. The passes themselves are the steps of the readiness card above it.
 */
export function ChecksList({ session, passes, onAction }: { session: EditorSession; passes: Passes; onAction: (check: Check) => void }) {
  const { checks } = session;
  const { statuses, current, blockers, shown, ignored, dispatch } = passes;
  const mendable = checks.filter((check) => check.action?.run.kind === "mendDirective").length;
  const mendableShown = shown.some((item) => item.check?.action?.run.kind === "mendDirective");
  const skippedLeft = statuses.reduce((sum, status) => sum + (status.state === "skipped" ? status.left : 0), 0);

  return (
    <div className="ed-passes" data-tile="passes" role="group" aria-label="What the checks found">
      {blockers.map((group) => (
        <Finding key={group.title} group={group} session={session} onAction={onAction} />
      ))}
      {current && (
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
        <button type="button" className="k-btn xs ed-vio" onClick={() => mendDirectives(session)}>
          Fix {mendable} blocks at once
        </button>
      )}
      {groupByTitle(shown).map((group) => (
        <Finding key={group.title} group={group} session={session} onAction={onAction} onIgnore={() => dispatch({ type: "ignoreKind", kind: group.kind })} />
      ))}
      {session.rendered !== null && shown.length === 0 && blockers.length === 0 && (
        <p className="ed-passes-n">{current ? "Nothing left in this pass." : skippedLeft > 0 ? `Every pass is done or skipped, with ${skippedLeft} left in the skipped ones.` : "Nothing left to look at."}</p>
      )}
      {ignored > 0 && (
        <button type="button" className="ed-quiet" onClick={() => dispatch({ type: "showIgnored" })}>
          Show {ignored} ignored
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
