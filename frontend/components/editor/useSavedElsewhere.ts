"use client";

import { useCallback, useRef, useState } from "react";
import { isSavedElsewhere, type SavedElsewhere } from "../../lib/editor/elsewhere";
import type { Asks } from "./useServerWatch";

/**
 * Whether another device has saved the open document since this editor loaded it (M356). The editor
 * holds the version it last loaded or saved; it learns of a newer one when a save is refused and from
 * `useServerWatch`.
 */
export function useSavedElsewhere(loadedVersion: string | undefined) {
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

  const ask: Asks = useCallback(() => {
    const savesBefore = saves.current;
    return (server) => {
      if (saves.current === savesBefore && isSavedElsewhere(held.current, server.version)) {
        setElsewhere({ version: server.version, savedAt: server.saved_at });
      }
    };
  }, []);

  return { held, elsewhere, adopt, flag, ask };
}
