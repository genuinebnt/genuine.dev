"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useOptimisticAction } from "../../../hooks/useOptimisticAction";
import RefusedNote from "../../ui/RefusedNote";
import { PinnedQuestions } from "./PinnedQuestions";
import { usePinnedAnswers } from "./usePinnedAnswers";
import { countAgain, getPins, noPins, pinCard, pinMeta, unpinCard, type Pin, type Pins } from "../../../lib/admin/pins";
import CloseIcon from "../../ui/CloseIcon";
import LineIcon from "@/components/ui/LineIcon";

/** How often the numbers are asked for again while the home is open; a card counts on its own schedule behind this. */
const REFRESH_MS = 60_000;

/**
 * Live cards on the admin home (board 28, M283): a number the site counts by itself, with when it was last counted.
 * "+ Pin an answer" lists the cards that are not pinned yet; one tap pins it and counts it at once. Under the numbers come the
 * questions pinned from the assistant.
 */
export default function PinnedCards() {
  const [state, setState] = useState<Pins>(noPins);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const pinned = usePinnedAnswers();

  const load = useCallback(() => {
    void getPins().then(setState, () => setState(noPins));
  }, []);
  useEffect(() => {
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  // Unpinning answers at once; a refusal puts the card back where it was (M358).
  const stateNow = useRef(state);
  useEffect(() => {
    stateNow.current = state;
  });
  const unpin = useOptimisticAction<Pin>({
    keyOf: (card) => card.id,
    apply: (card) => setState((current) => ({ ...current, pins: current.pins.filter((pin) => pin.id !== card.id) })),
    send: (card) => unpinCard(card.id),
    rollback: (card) =>
      setState((current) => {
        if (current.pins.some((pin) => pin.id === card.id)) return current;
        const pins = [...current.pins];
        pins.splice(Math.min(pinIndex.current.get(card.id) ?? pins.length, pins.length), 0, card);
        return { ...current, pins };
      }),
    settle: load,
  });
  const pinIndex = useRef(new Map<string, number>());

  async function act(key: string, work: () => Promise<void>) {
    setBusy(key);
    try {
      await work();
      load();
    } finally {
      setBusy(null);
    }
  }

  const pin = (kind: string) =>
    act(kind, async () => {
      await pinCard(kind);
      setChoosing(false);
    });

  if (state.pins.length === 0 && state.available.length === 0 && pinned.answers.length === 0) return null;
  return (
    <section className="ly-pn" data-tile="pins">
      <h5 className="ly-pnh">
        <span>Pinned</span>
      </h5>
      <div className="ag-pins">
        {state.pins.map((card) => (
          <Fragment key={card.id}>
            <PinCard
              card={card}
              busy={busy === card.id}
              onAgain={() => void act(card.id, async () => void (await countAgain(card.id)))}
              onUnpin={() => {
                pinIndex.current.set(card.id, stateNow.current.pins.findIndex((pin) => pin.id === card.id));
                void unpin.run(card);
              }}
            />
            {unpin.refusalOf(card.id) && <RefusedNote reason={unpin.refusalOf(card.id)?.reason} onRetry={() => void unpin.retry(card.id)} />}
          </Fragment>
        ))}
        <PinnedQuestions pinned={pinned} />
        {state.available.length > 0 &&
          (choosing ? (
            <div className="ag-ghost ag-pins-pick" role="group" aria-label="Pin an answer">
              {state.available.map((option) => (
                <button key={option.kind} type="button" disabled={busy === option.kind} onClick={() => void pin(option.kind)}>
                  {option.title}
                </button>
              ))}
              <span className="m">Or any answer of the assistant: More, Pin to your home.</span>
            </div>
          ) : (
            <button type="button" className="ag-ghost ag-pins-add" onClick={() => setChoosing(true)}>
              <b>+ Pin an answer</b>
              <span className="m">pick from list</span>
            </button>
          ))}
      </div>
    </section>
  );
}

function PinCard({ card, busy, onAgain, onUnpin }: { card: Pin; busy: boolean; onAgain: () => void; onUnpin: () => void }) {
  const timed = card.refresh !== "live";
  return (
    <div className="ag-pin" aria-busy={busy}>
      <span className={`k ${card.tone}`}>{card.title}</span>
      <span className="n">{card.value === null ? "–" : card.value.toLocaleString("en")}</span>
      <span className="m">
        {timed && (
          <button type="button" className="ag-pin-again" data-tip={`Count again · ${card.refresh}`} aria-label={`Count ${card.title} again`} disabled={busy} onClick={onAgain}>
            <LineIcon name="retry" size={12} />
          </button>
        )}
        {pinMeta(card)}
      </span>
      <button type="button" className="ag-pin-x" aria-label={`Unpin ${card.title}`} disabled={busy} onClick={onUnpin}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
