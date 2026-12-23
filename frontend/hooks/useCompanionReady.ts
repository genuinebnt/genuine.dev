import { useEffect, useState } from "react";
import { fetchCompanionState } from "../lib/companion/client";

/** Whether a reader can ask the site a question right now. False until that is known, so nothing offers an answer that can't come. */
export function useCompanionReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void fetchCompanionState().then((state) => live && setReady(state === "ready"));
    return () => {
      live = false;
    };
  }, []);
  return ready;
}
