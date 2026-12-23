import { useEffect } from "react";

/** Closing a panel over the block hands the keyboard back to where it was (the code area), so the next shortcut still reaches the block. */
export function useFocusBack() {
  useEffect(() => {
    const before = document.activeElement;
    const block = before?.closest(".cpe");
    return () => {
      // The file may have changed meanwhile (a new file opens), so the code area is looked up again.
      requestAnimationFrame(() => {
        if (before instanceof HTMLElement && before.isConnected) before.focus();
        else block?.querySelector<HTMLElement>(".cpe-ta")?.focus();
      });
    };
  }, []);
}
