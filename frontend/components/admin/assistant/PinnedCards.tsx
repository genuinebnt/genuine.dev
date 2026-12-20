"use client";

import { useCallback, useEffect, useState } from "react";
import { countAgain, getPins, noPins, pinCard, pinMeta, unpinCard, type Pin, type Pins } from "../../../lib/admin/pins";

/** How often the numbers are asked for again while the home is open; a card counts on its own schedule behind this. */
const REFRESH_MS = 60_000;

/**
 * Live cards on the admin home (board 28, M283): a number the site counts by itself, with when it was last counted.
 * "+ Pin an answer" lists the cards that are not pinned yet; one tap pins it and counts it at once.
 */
export default function PinnedCards() {
  const [state, setState] = useState<Pins>(noPins);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    void getPins().then(setState, () => setState(noPins));
  }, []);
  useEffect(() => {
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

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

  if (state.pins.length === 0 && state.available.length === 0) return null;
  return (
    <section className="ly-pn" data-tile="pins">
      <h5 className="ly-pnh">
        <span>Pinned</span>
      </h5>
      <div className="ag-pins">
        {state.pins.map((card) => (
          <PinCard key={card.id} card={card} busy={busy === card.id} onAgain={() => void act(card.id, async () => void (await countAgain(card.id)))} onUnpin={() => void act(card.id, () => unpinCard(card.id))} />
        ))}
        {state.available.length > 0 &&
          (choosing ? (
            <div className="ag-ghost ag-pins-pick" role="group" aria-label="Pin an answer">
              {state.available.map((option) => (
                <button key={option.kind} type="button" disabled={busy === option.kind} onClick={() => void pin(option.kind)}>
                  {option.title}
                </button>
              ))}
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
            <i>↻</i>
          </button>
        )}
        {pinMeta(card)}
      </span>
      <button type="button" className="ag-pin-x" aria-label={`Unpin ${card.title}`} disabled={busy} onClick={onUnpin}>
        ✕
      </button>
    </div>
  );
}
