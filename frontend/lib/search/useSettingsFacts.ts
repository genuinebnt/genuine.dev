"use client";

import { useEffect, useState } from "react";
import { loadRailFacts, type RailFacts } from "../admin/settingsFacts";

/** Settings change while the owner works, so values older than this are asked for again the next time the palette opens. */
const FRESH_MS = 60_000;

/** What each Settings section holds, asked when the owner opens the palette and again once it has gone stale. */
export function useSettingsFacts(open: boolean, owner: boolean): RailFacts | null {
  const [facts, setFacts] = useState<{ at: number; value: RailFacts } | null>(null);

  useEffect(() => {
    if (!open || !owner || (facts && Date.now() - facts.at < FRESH_MS)) return;
    let current = true;
    loadRailFacts().then((value) => current && setFacts({ at: Date.now(), value }), () => undefined);
    return () => {
      current = false;
    };
    // `facts` is read only to decide whether to ask; asking is what changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, owner]);

  return facts?.value ?? null;
}
