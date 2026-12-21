"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createOptimisticRunner, type OptimisticSpec, type Refusal, type Refusals } from "../lib/optimistic";

export interface OptimisticAction<Input> {
  /** Starts the action: the screen changes now, the request follows. Resolves true when the server accepted. */
  run: (input: Input) => Promise<boolean>;
  /** The refusal for an item (by key), if the server turned its last action down. */
  refusalOf: (key: string) => Refusal<Input> | undefined;
  /** Applies the refused action again. */
  retry: (key: string) => Promise<boolean>;
  dismiss: (key: string) => void;
}

/**
 * One way for like, save, approve, reorder and archive to answer at once (M358). `spec` may close over the latest render's state;
 * the item returns to its place with "Couldn't save. Try again" (`components/ui/RefusedNote`) when the server refuses.
 */
export function useOptimisticAction<Input, Result = unknown>(spec: OptimisticSpec<Input, Result>): OptimisticAction<Input> {
  const specRef = useRef(spec);
  specRef.current = spec;
  const [refusals, setRefusals] = useState<Refusals<Input>>(new Map());
  const runner = useMemo(() => createOptimisticRunner(() => specRef.current, setRefusals), []);
  useEffect(() => () => runner.dispose(), [runner]);

  return useMemo(
    () => ({
      run: runner.run,
      retry: runner.retry,
      dismiss: runner.dismiss,
      refusalOf: (key: string) => refusals.get(key),
    }),
    [runner, refusals],
  );
}
