"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { askForCodeFont } from "../../lib/codeFont";

// The palette (search, the calculator and converters, commands, the owner's Ask) is a large part of
// every page's script and nobody needs it before pressing ⌘K, so it arrives once the page is idle.
const SearchPalette = dynamic(() => import("./SearchPalette"), { ssr: false });

type Launch = "waiting" | "closed" | "open";

/**
 * Stands in for the palette until it has loaded. A ⌘K or "open-cmdk" before then mounts it already
 * open; once mounted, the palette listens for those itself. The launcher listens until the palette says
 * it does, because its script takes a moment to arrive and a ⌘K in that moment must not be lost.
 */
export default function PaletteLauncher() {
  const [launch, setLaunch] = useState<Launch>("waiting");
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (listening) return;
    const open = () => setLaunch("open");
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-cmdk", open);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-cmdk", open);
    };
  }, [listening]);

  useEffect(() => {
    const load = () => {
      setLaunch((now) => (now === "waiting" ? "closed" : now));
      // A post opened from the palette is not reached for by its link first (`PageLinks`).
      askForCodeFont();
    };
    // Safari has no requestIdleCallback.
    const hasIdle = "requestIdleCallback" in window;
    const idle = hasIdle ? window.requestIdleCallback(load) : window.setTimeout(load, 2500);
    return () => {
      if (hasIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);

  return launch === "waiting" ? null : <SearchPalette openedByLauncher={launch === "open"} onListening={setListening} />;
}
