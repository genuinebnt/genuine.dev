"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLayer } from "../../../hooks/useLayer";
import { firstPair, getWays, type Way } from "../../../lib/agent/ways";
import type { StoredTurn } from "../../../lib/agent/threads";
import { formatTime } from "../../../lib/dates";
import { failureWords } from "../../../lib/failureWords";
import { plural } from "../../../lib/plural";
import { showToast } from "../../../lib/toast";
import RichAnswer from "../../ai/RichAnswer";
import LineIcon from "../../ui/LineIcon";
import { Select } from "../../ui/Select";
import { useAssistantThread } from "./AssistantProvider";
import { SentWith } from "./FileCard";
import { SentWords } from "./PointedAt";
import { useDifferences } from "./useDifferences";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

const timeOf = (way: Way) => formatTime(way.turns[0].created_at, { local: true });

/**
 * Two ways a conversation went from one question, next to each other with all that followed (board UndoAndCompare.html). In a chat
 * too narrow for two columns one is shown at its full width and the other is one press away. Going on with either keeps the other.
 *
 * It is put in the element marked `data-chat` and covers all of it, so that element is positioned and does not scroll itself.
 */
export default function Compare({ thread, run, onClose }: { thread: string; run: string; onClose: () => void }) {
  const { turns, busy, showVersion } = useAssistantThread();
  const [ways, setWays] = useState<Way[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [pair, setPair] = useState<[string, string]>([run, run]);
  /** The side a narrow chat shows. */
  const [side, setSide] = useState(1);
  const [marks, setMarks] = useState(true);
  const [before, setBefore] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useLayer(true, onClose);
  useDifferences(root, marks, `${pair.join(" ")} ${ways?.length}`);

  const load = useCallback(
    (signal?: AbortSignal) => {
      setFailed(null);
      getWays(thread, run, signal)
        .then((found) => {
          const first = firstPair(found, run);
          setWays(found);
          setPair(first);
          setSide(first.indexOf(run));
        })
        .catch((error: unknown) => !signal?.aborted && setFailed(failureWords(error, "The two ways couldn’t be loaded. Try again in a moment.")));
    },
    [thread, run],
  );
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // The chat it lies over stays as it was, out of reach until this closes.
  useEffect(() => {
    const covered = [...(root.current?.parentElement?.children ?? [])].filter((other): other is HTMLElement => other instanceof HTMLElement && other !== root.current && !other.inert);
    const opener = document.activeElement;
    for (const other of covered) other.inert = true;
    back.current?.focus();
    return () => {
      for (const other of covered) other.inert = false;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    // Heard here first: the pane's own Escape would close the whole chat.
    const element = root.current;
    element?.addEventListener("keydown", onKey);
    return () => element?.removeEventListener("keydown", onKey);
  }, [onClose]);

  const split = turns.findIndex((turn) => turn.role === "bot" && turn.view.runId !== undefined && turn.versions?.includes(run));
  const shared = turns.slice(0, Math.max(0, split - 1));
  const openNow = split < 0 ? undefined : (turns[split].role === "bot" && turns[split].view.runId) || undefined;
  const sameBefore = shared.filter((turn) => turn.role === "me").length;
  const numberOf = (id: string) => (ways?.findIndex((way) => way.run_id === id) ?? 0) + 1;

  const goOnWith = (way: Way) => {
    if (way.run_id === openNow) return onClose();
    void showVersion(way.run_id).then(
      () => {
        onClose();
        showToast({ tone: "ok", text: `You are in way ${numberOf(way.run_id)}. ${ways && ways.length > 2 ? "The others are" : "The other one is"} kept` });
      },
      (error: unknown) => showToast({ tone: "error", text: failureWords(error, "That way could not be opened. Try again.") }),
    );
  };
  const choose = (at: number, id: string) => setPair(([left, right]) => (at === 0 ? [id, right === id ? left : right] : [left === id ? right : left, id]));

  return (
    <div className="ag-vs" ref={root} role="dialog" data-stays-open="" aria-label="Two ways, compared">
      <div className="hd">
        <b>Two ways, compared</b>
        <button type="button" className="k-btn" aria-pressed={marks} onClick={() => setMarks(!marks)}>
          {marks ? "Hide what differs" : "Mark what differs"}
        </button>
        <button type="button" className="k-btn" ref={back} onClick={onClose}>
          Back to the chat
        </button>
      </div>
      <div className="scr">
        {failed && (
          <ErrorNote>
            {failed}{" "}
            <button type="button" className="k-btn xs" onClick={() => load()}>
              Try again
            </button>
          </ErrorNote>
        )}
        {!ways && !failed && <RowsWaiting of="both versions" height={56} />}
        {ways && (
          <>
            {sameBefore > 0 && (
              <>
                <button type="button" className="fold" aria-expanded={before} onClick={() => setBefore(!before)}>
                  <LineIcon name={before ? "unfold" : "next"} size={12} />
                  {plural(sameBefore, "question")} before this {sameBefore === 1 ? "is" : "are"} the same in both
                </button>
                {before && (
                  <div className="same">
                    {shared.map((turn) =>
                      turn.role === "me" ? (
                        <p key={turn.id} className="me">
                          <SentWords text={turn.text} files={turn.files} />
                        </p>
                      ) : (
                        turn.view.text && <RichAnswer key={turn.id} text={turn.view.text} streaming={false} />
                      ),
                    )}
                  </div>
                )}
              </>
            )}
            <div className="k-seg wide" role="group" aria-label="Which way is shown">
              {pair.map((id, at) => {
                const way = ways.find((one) => one.run_id === id);
                return (
                  <button key={at} type="button" className={side === at ? "on" : ""} aria-pressed={side === at} onClick={() => setSide(at)}>
                    Way {numberOf(id)}
                    {way && ` · ${timeOf(way)}`}
                  </button>
                );
              })}
            </div>
            <div className="ways">
              {pair.map((id, at) => {
                const way = ways.find((one) => one.run_id === id);
                if (!way) return null;
                const current = id === openNow;
                return (
                  <section key={at} className={`way${current ? " now" : ""}`} data-side={at} data-off={side === at ? undefined : ""} aria-label={`Way ${numberOf(id)}`}>
                    <div className="wh">
                      {ways.length > 2 ? (
                        <Select value={id} ariaLabel={at === 0 ? "The way on the left" : "The way on the right"} options={ways.map((one, index) => ({ value: one.run_id, label: `Way ${index + 1} · ${timeOf(one)}` }))} onChange={(next) => choose(at, next)} />
                      ) : (
                        <>
                          <b>Way {numberOf(id)}</b>
                          <time dateTime={way.turns[0].created_at}>{timeOf(way)}</time>
                        </>
                      )}
                      {current && <em>open now</em>}
                    </div>
                    <div className="wb">
                      {way.turns.map((turn, index) => (
                        <Said key={turn.run_id} turn={turn} part={index} />
                      ))}
                    </div>
                    <div className="wf">
                      <small>{plural(way.turns.length, "question")}</small>
                      <button type="button" className={`k-btn${current ? "" : " go"}`} disabled={busy && !current} onClick={() => goOnWith(way)}>
                        {current ? "Stay with this one" : "Go on with this one"}
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** One question and its answer, as they were kept. */
function Said({ turn, part }: { turn: StoredTurn; part: number }) {
  return (
    <>
      <SentWith files={turn.files} />
      <p className="me" data-part={`${part} question`}>
        <SentWords text={turn.prompt} files={turn.files} />
      </p>
      {turn.answer ? (
        <div data-part={`${part} answer`}>
          <RichAnswer text={turn.answer} streaming={false} />
        </div>
      ) : (
        <p className="ag-cnt">{turn.status === "running" ? "Still being answered." : "It ended without an answer."}</p>
      )}
    </>
  );
}
