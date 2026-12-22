"use client";

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { rebaseDraft } from "../lib/admin/settingsDraft";

/** Takes in a saved value read again under an open form, keeping what the owner has typed (see {@link rebaseDraft}). */
export function useAdopt<T>(
  saved: T,
  setSaved: (value: T) => void,
  setDraft: Dispatch<SetStateAction<T>>,
  rebase: (saved: T, draft: T, fresh: T) => T = rebaseDraft,
): (fresh: T) => void {
  const latest = useRef(saved);
  useEffect(() => {
    latest.current = saved;
  });
  const merge = useRef(rebase);
  useEffect(() => {
    merge.current = rebase;
  });
  return useCallback(
    (fresh: T) => {
      const was = latest.current;
      latest.current = fresh;
      const rebaseOnto = merge.current;
      setDraft((draft) => rebaseOnto(was, draft, fresh));
      setSaved(fresh);
    },
    [setSaved, setDraft],
  );
}
