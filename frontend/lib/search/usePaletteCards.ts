"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchReaders, type Readers } from "../admin/analytics";
import { adminListNotifications } from "../admin/client";
import type { AdminNotificationList } from "../admin/types";
import type { IndexDocument } from "../api";
import { continueReading, type StartedDocument } from "../readHistory";
import { ownerCards, readerCards, readHiddenCards, shownCards, writeHiddenCards, type CardId, type PaletteCard } from "./cards";

/** The cards ⌘K opens on, asked for again at each opening; the last ones stand until the new facts are in, so nothing jumps. */
export function usePaletteCards(open: boolean, signedIn: boolean, documents: IndexDocument[]): { cards: PaletteCard[]; hidden: CardId[]; toggle: (id: CardId) => void } {
  const [notices, setNotices] = useState<AdminNotificationList | null>(null);
  const [readers, setReaders] = useState<Readers | null>(null);
  const [started, setStarted] = useState<StartedDocument[]>([]);
  const [hidden, setHidden] = useState<CardId[]>([]);
  const [openedAt, setOpenedAt] = useState(() => new Date());

  useEffect(() => {
    if (!open) return;
    setHidden(readHiddenCards());
    setOpenedAt(new Date());
    if (!signedIn) {
      setStarted(continueReading());
      return;
    }
    let current = true;
    adminListNotifications().then((value) => current && setNotices(value), () => undefined);
    fetchReaders({ range: "24h", compare: true, topic: null, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }).then((value) => current && setReaders(value), () => undefined);
    return () => {
      current = false;
    };
  }, [open, signedIn]);

  const cards = useMemo(() => shownCards(signedIn ? ownerCards(notices, readers, openedAt) : readerCards(documents, started), hidden), [signedIn, notices, readers, openedAt, documents, started, hidden]);
  const toggle = useCallback(
    (id: CardId) => {
      const next = hidden.includes(id) ? hidden.filter((one) => one !== id) : [...hidden, id];
      setHidden(next);
      writeHiddenCards(next);
    },
    [hidden],
  );
  return { cards, hidden, toggle };
}
