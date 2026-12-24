"use client";

import { useCallback, useEffect, useRef } from "react";
import { adminDocVersion, type DocVersion } from "../../lib/admin/client";
import { onPresence } from "../../lib/agent/presence/bus";
import { useSiteChanges } from "../../hooks/useSiteChanges";

const CHECK_EVERY_MS = 30_000;

/**
 * Called as a question to the server goes out, it gives what judges the answer: the asker notes where it stands, so an answer
 * to a question asked before this editor's own save is not read as someone else's.
 */
export type Asks = () => (server: DocVersion) => void;

/**
 * Asks the server where the open document stands every half minute, when the tab comes back into view, and at once when the
 * assistant or another page of the admin says it changed (M356).
 */
export function useServerWatch(slug: string, saving: () => boolean, asks: Asks[]) {
  const latest = useRef({ saving, asks });
  useEffect(() => {
    latest.current = { saving, asks };
  });

  const check = useCallback(async () => {
    if (!slug) return;
    const judges = latest.current.asks.map((ask) => ask());
    try {
      const server = await adminDocVersion(slug);
      // A save of this editor's own that is still on its way may already be in the answer.
      if (!latest.current.saving()) for (const judge of judges) judge(server);
    } catch {
      // Offline or signed out: the next check, or the save itself, will say so.
    }
  }, [slug]);

  // The assistant saved this document: no need to wait for the next look.
  useEffect(() => onPresence((event) => void (event.t === "check" && event.slug === slug && check())), [slug, check]);
  // And a change of the assistant's made anywhere else: the floating chat, an Undo, a routine, another device.
  useSiteChanges(["documents"], check);

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void check();
    const timer = window.setInterval(onVisible, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);
}
