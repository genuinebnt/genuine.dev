"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminDocVersion } from "../../lib/admin/client";
import { onPresence } from "../../lib/agent/presence/bus";
import { isSavedElsewhere, type SavedElsewhere } from "../../lib/editor/elsewhere";
import { useSiteChanges } from "../../hooks/useSiteChanges";

const CHECK_EVERY_MS = 30_000;

/**
 * Whether another device has saved the open document since this editor loaded it (M356). The editor
 * holds the version it last loaded or saved; it learns of a newer one when a save is refused and by
 * asking the server every half minute and when the tab comes back into view.
 */
export function useSavedElsewhere(slug: string, loadedVersion: string | undefined) {
  const held = useRef<string | null>(loadedVersion ?? null);
  const [elsewhere, setElsewhere] = useState<SavedElsewhere | null>(null);
  /** Bumped by every save, so an answer to a question asked before a save is not read as another device's. */
  const saves = useRef(0);

  /** This editor's own save, or a load of the server's state: the version to compare against from now on. */
  const adopt = useCallback((version: string) => {
    held.current = version;
    saves.current += 1;
    setElsewhere(null);
  }, []);

  const flag = useCallback((found: SavedElsewhere) => setElsewhere(found), []);

  const check = useCallback(async () => {
    if (!slug) return;
    const savesBefore = saves.current;
    try {
      const server = await adminDocVersion(slug);
      if (saves.current === savesBefore && isSavedElsewhere(held.current, server.version)) {
        setElsewhere({ version: server.version, savedAt: server.saved_at });
      }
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

  return { held, elsewhere, adopt, flag };
}
