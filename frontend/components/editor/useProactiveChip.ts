"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { neverSuggest, neverSuggested, offerFor, PAUSE_MS, proactiveEnabled, type ProactiveAction } from "../../lib/editor/proactiveChip";

export type ProactiveSelection = { kind: string; from: number; to: number; text: string };

/**
 * Waits for a selection to sit still and answers with the one action to offer, once per selection (AGENT-PLAN §64.1 S11).
 * `ready` is false while the bar is busy (a menu is open, the mouse is down, a card is showing), which restarts the wait.
 * The setting and the never list are read when the pause ends, so a change in Settings takes effect without a reload.
 */
export function useProactiveChip(selection: ProactiveSelection | null, ready: boolean) {
  const key = selection ? `${selection.from}-${selection.to}` : null;
  const kind = selection?.kind;
  const text = selection?.text;
  const [offer, setOffer] = useState<{ key: string; action: ProactiveAction } | null>(null);
  // The selection the chip was last shown for: it stays set after a dismissal so the same selection never gets a second chip.
  const offeredFor = useRef<string | null>(null);

  useEffect(() => {
    if (key === null) offeredFor.current = null;
    if (key === null || kind === undefined || text === undefined || !ready) return;
    const timer = setTimeout(() => {
      const action = offerFor({ enabled: proactiveEnabled(), kind, text, never: neverSuggested(), alreadyOffered: offeredFor.current === key });
      if (!action) return;
      offeredFor.current = key;
      setOffer({ key, action });
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [key, kind, text, ready]);

  const dismiss = useCallback(() => setOffer(null), []);
  const never = useCallback(() => {
    if (offer) neverSuggest(offer.action);
    setOffer(null);
  }, [offer]);

  return { action: offer && offer.key === key && ready ? offer.action : null, dismiss, never };
}
