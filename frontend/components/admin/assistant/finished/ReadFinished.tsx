"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../../../hooks/useLayer";
import type { Asked } from "../../../../lib/agent/finished/open";
import { isIn, isShown, undecided, VIEWS, type Item } from "../../../../lib/agent/finished/session";
import { leaveMotion } from "../../../../lib/leaveMotion";
import RefusedNote from "../../../ui/RefusedNote";
import { Bar } from "../../../ui/Skeleton";
import { useFocusTrap } from "../../../ui/useFocusTrap";
import OpenFindings from "../OpenFindings";
import { useBrowserChecks } from "../useBrowserChecks";
import FinishedText from "./FinishedText";
import { useFinished, type FinishedReading } from "./useFinished";

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * A post with every waiting change in it, read once and answered once (docs/redesign/ReadFinished.html). Small fixes start
 * kept; what changes the meaning waits for Keep and is never applied before it. Apply turns into Undo all in the same place.
 */
export default function ReadFinished({ slug, asked }: { slug: string; asked: Asked[] }) {
  const reading = useFinished(slug, asked);
  const { post, shown, session, failed, close } = reading;
  const dialog = useRef<HTMLDivElement>(null);
  const [unmarked, setUnmarked] = useState<string[]>([]);
  useFocusTrap(dialog);
  const leave = useLayer(true, close);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.focus({ preventScroll: true });
    return () => before?.focus?.();
  }, []);
  // On the document and first, like the other dialogs, so that Escape closes this and not the panel behind it as well.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      void leave();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [leave]);

  const total = session.items.length;
  const selected = session.items.find((item) => item.id === session.selected) ?? null;
  const drawn = post && shown && total > 0;
  return createPortal(
    <div ref={leaveMotion} className="ed-scrim rfn-scrim" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div ref={dialog} className="ed-dialog rfn" role="dialog" aria-modal="true" aria-labelledby="rfn-title" tabIndex={-1}>
        <header className="rfn-top">
          <h1 id="rfn-title">
            {total > 0 ? count(total, "suggestion") : "Suggestions"}
            <small>{post?.title ?? slug}</small>
          </h1>
          <div className="k-seg rfn-seg" role="group" aria-label="What to show">
            {VIEWS.map((view) => (
              <button key={view} type="button" className={session.view === view ? "on" : undefined} aria-pressed={session.view === view} onClick={() => reading.look(view)}>
                {view}
              </button>
            ))}
          </div>
          <button type="button" className="rfn-x" aria-label="Close" onClick={close}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="m4 4 8 8M12 4l-8 8" />
            </svg>
          </button>
        </header>
        <div className="rfn-mid">
          {drawn ? (
            <FinishedText finished={shown} own={post.words.body} session={session} renderer={post.renderer} onSelect={reading.select} onUnmarked={setUnmarked} />
          ) : (
            <div className="rfn-doc">
              {failed ? (
                <RefusedNote reason={failed} onRetry={reading.retry} />
              ) : post && reading.calls.size === 0 ? (
                <p role="status">Nothing waits for you in this post any more.</p>
              ) : (
                <div className="rfn-wait" role="status" aria-label="Putting the changes in">
                  <Bar width="70%" height={26} />
                  {[96, 92, 99, 64, 95, 88].map((width, at) => (
                    <Bar key={at} width={`${width}%`} height={14} delay={at * 80} />
                  ))}
                </div>
              )}
            </div>
          )}
          {drawn && <Side reading={reading} />}
        </div>
        {drawn && failed && <RefusedNote reason={failed} onRetry={reading.retry} />}
        {drawn && selected && <Card key={selected.id} item={selected} reading={reading} unmarked={unmarked.includes(selected.id)} />}
        {drawn && <Foot reading={reading} leave={leave} />}
      </div>
    </div>,
    document.body,
  );
}

const Tick = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2 6.5 5 9l5-6" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

/** The list beside the text on a wide screen: what to look at first, then the small fixes, each with its tick. */
function Side({ reading }: { reading: FinishedReading }) {
  const { session, applied, busy, select, decide, put, takeBack } = reading;
  const locked = useLocked(reading);
  const press = (item: Item) => {
    select(item.id);
    if (!applied) decide(item.id, session.keep[item.id] !== true);
    else if (isIn(session, item.id)) void takeBack([item]);
    else void put([item]);
  };
  const list = (kind: Item["kind"]) => {
    const own = session.items.filter((item) => item.kind === kind);
    if (own.length === 0) return null;
    return (
      <>
        <h3>{kind === "look" ? "Look at these" : "Small fixes"}</h3>
        <ul>
          {own.map((item) => {
            const open = !applied && session.keep[item.id] === null;
            const kept = applied ? isShown(session, item.id) : session.keep[item.id] === true;
            return (
              <li key={item.id} className={`rfn-row${session.selected === item.id ? " sel" : ""}`}>
                <button type="button" className="rfn-tick" role="checkbox" aria-checked={open ? "mixed" : kept} aria-label={`Keep: ${item.name}`} disabled={busy || (locked(item) && !isIn(session, item.id))} onClick={() => press(item)}>
                  <i>{open ? "?" : kept ? <Tick /> : null}</i>
                </button>
                <button type="button" className="rfn-name" aria-current={session.selected === item.id || undefined} onClick={() => select(item.id)}>
                  {item.name}
                </button>
              </li>
            );
          })}
        </ul>
      </>
    );
  };
  return (
    <aside className="rfn-side" aria-label="All suggestions" tabIndex={0}>
      {list("look")}
      {list("small")}
    </aside>
  );
}

/** Whether a change cannot be kept as things stand: it is not in the text, or this browser finds it broken. */
function useLocked({ session, apart, calls }: FinishedReading): (item: Item) => boolean {
  const gate = useBrowserChecks(session.items.flatMap((item) => calls.get(item.id) ?? []));
  return (item) => {
    const call = calls.get(item.id);
    return apart.some((one) => one.change === item.id) || Boolean(call && gate(call).blocked);
  };
}

/** The change that is selected: what it is, why, and its answer. */
function Card({ item, reading, unmarked }: { item: Item; reading: FinishedReading; unmarked: boolean }) {
  const { session, shown, apart, applied, busy, refusal, findings, calls, step, decide, put, takeBack, select } = reading;
  const call = calls.get(item.id);
  const gate = useBrowserChecks(call ? [call] : []);
  const checked = call ? gate(call) : { blocked: false };
  const out = apart.find((one) => one.change === item.id);
  const other = session.items.find((one) => one.id === out?.touches);
  const outcome = session.outcomes[item.id];
  const inDraft = isIn(session, item.id);
  const keep = session.keep[item.id];
  const at = session.items.indexOf(item);
  // What the page cannot show is said here: where a link goes, a picture's description, a change with no place in the text.
  const places = shown?.places.filter((place) => place.change === item.id) ?? [];
  const words = item.hidden ?? (unmarked ? { was: places.map((place) => place.was).join("\n"), now: places.map((place) => place.now).join("\n") } : null);
  const problems = [...(findings.get(item.id) ?? []), ...(checked.finding ? [checked.finding] : [])];
  const refused = refusal?.id === item.id ? refusal.reason : outcome?.state === "failed" ? outcome.reason : null;

  const answer = (value: boolean) => {
    if (applied && value) void put([item]);
    decide(item.id, value);
  };
  return (
    <section className="rfn-card" aria-label={item.name}>
      <div className="h">
        <h2>{item.name}</h2>
        {session.items.length > 1 && (
          <span className="rfn-nav">
            <button type="button" aria-label="Previous change" onClick={() => step(-1)}>
              ‹
            </button>
            <span>
              {at + 1} of {session.items.length}
            </span>
            <button type="button" aria-label="Next change" onClick={() => step(1)}>
              ›
            </button>
          </span>
        )}
      </div>
      <p>{item.reason}</p>
      {words && (words.was || words.now) && (
        <p className="rfn-words" tabIndex={0} role="group" aria-label="The change">
          {words.was && <del>{words.was}</del>}
          {words.now && <ins>{words.now}</ins>}
        </p>
      )}
      {out && !inDraft && (
        <p>
          {other ? (
            <>
              It is about the same words as{" "}
              <button type="button" className="rfn-ref" onClick={() => select(other.id)}>
                {other.name}
              </button>
              . Leave that one out to use this one.
            </>
          ) : (
            `It can’t be made any more: ${out.reason ?? "its words are gone"}.`
          )}
        </p>
      )}
      <OpenFindings findings={problems} />
      {refused && <RefusedNote reason={refused} onRetry={() => void (inDraft ? takeBack([item]) : put([item]))} />}
      <div className="rfn-acts">
        {outcome?.state === "staged" ? (
          <p>It waits in the editor for you.</p>
        ) : inDraft ? (
          outcome?.state === "made" && !outcome.canUndo ? (
            <p>This one can’t be taken back by itself. The version before it is in the post’s History.</p>
          ) : (
            <button type="button" className="k-btn" disabled={busy} onClick={() => void takeBack([item])}>
              Undo this one
            </button>
          )
        ) : applied && keep !== null ? (
          <button type="button" className="k-btn" disabled={busy || Boolean(out) || checked.blocked} onClick={() => void put([item])}>
            Put it back
          </button>
        ) : (
          <>
            <button type="button" className={`k-btn${keep === true ? " on" : ""}`} aria-pressed={keep === true} disabled={busy || Boolean(out) || checked.blocked} onClick={() => answer(true)}>
              Keep
            </button>
            <button type="button" className={`k-btn${keep === false ? " on" : ""}`} aria-pressed={keep === false} disabled={busy} onClick={() => answer(false)}>
              Leave out
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** One button in one place: Apply, and after it Undo all. */
function Foot({ reading, leave }: { reading: FinishedReading; leave: () => Promise<void> }) {
  const { post, session, applied, inDraft, ready, busy, put, takeBack, slug } = reading;
  const router = useRouter();
  const open = undecided(session).length;
  const sending = session.items.some((item) => session.outcomes[item.id]?.state === "sending");
  if (sending || !applied) {
    return (
      <footer className="rfn-foot">
        <p role="status">
          {sending ? (
            <>
              <b>Applying</b>One after another, in the order they were asked
            </>
          ) : open > 0 ? (
            <>
              <b>{open} to look at</b>They wait if you apply now
            </>
          ) : (
            <>
              <b>All looked at</b>
              {post?.live ? "They go to the editor, not to the site" : "Undo stays right here"}
            </>
          )}
        </p>
        <button type="button" className="k-btn go" disabled={busy || ready.length === 0} onClick={() => void put(ready)}>
          Apply{ready.length > 0 && !sending ? ` ${ready.length}` : ""}
        </button>
      </footer>
    );
  }
  const waiting = open > 0 ? `${open} still waiting for you` : null;
  if (post?.live) {
    return (
      <footer className="rfn-foot done">
        <p role="status">
          <b>{count(inDraft.length, "change")} in the editor</b>
          {waiting ?? "The site changes when you save there"}
        </p>
        <button type="button" className="k-btn" onClick={() => void leave().then(() => router.push(`/admin/edit/${encodeURIComponent(slug)}`))}>
          Open the editor
        </button>
      </footer>
    );
  }
  return (
    <footer className="rfn-foot done">
      <p role="status">
        <b>{count(inDraft.length, "change")} applied</b>
        {waiting ?? "Saved in your draft"}
      </p>
      <button type="button" className="k-btn" disabled={busy} onClick={() => void takeBack(inDraft)}>
        Undo all
      </button>
    </footer>
  );
}
