import { useCallback, useEffect, useRef, useState } from "react";
import { COPIED_MS, copyText } from "../../lib/copyCheck";

/** How the last copy went. `null` once the button shows its own label again. */
export type CopyOutcome = "copied" | "failed" | null;

/**
 * A copy button's state: `copy` puts text on the clipboard, `outcome` says how it went until the button changes back, and `said`
 * is the button's label. `which` tells buttons that share one state apart. Every copy button uses this, so none fails in silence.
 */
export function useCopied() {
  const [last, setLast] = useState<{ which: string; outcome: CopyOutcome }>({ which: "", outcome: null });
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** For a copy made elsewhere, such as text fetched first. */
  const tell = useCallback((copied: boolean, which = "") => {
    setLast({ which, outcome: copied ? "copied" : "failed" });
    window.clearTimeout(timer.current);
    // A failure stays longer: it is words to read, not a tick to notice.
    timer.current = window.setTimeout(() => setLast({ which: "", outcome: null }), copied ? COPIED_MS : COPIED_MS * 2);
    return copied;
  }, []);
  const copy = useCallback(async (text: string, which = "") => tell(await copyText(text), which), [tell]);
  const outcomeOf = (which = ""): CopyOutcome => (last.which === which ? last.outcome : null);
  const said = (label: string, { which = "", done = "Copied" }: { which?: string; done?: string } = {}) => {
    const outcome = outcomeOf(which);
    return outcome === "copied" ? done : outcome === "failed" ? "Couldn't copy" : label;
  };
  return { outcome: last.outcome, outcomeOf, copy, tell, said };
}
