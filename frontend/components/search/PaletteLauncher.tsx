"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { askForCodeFont } from "../../lib/codeFont";
import { earlyWords } from "../../lib/search/earlyWords";
import { whenIdle } from "../../lib/whenIdle";

// The palette (search, the calculator and converters, commands, the owner's Ask) is a large part of
// every page's script and nobody needs it before pressing ⌘K, so it arrives once the page is idle.
const SearchPalette = dynamic(() => import("./SearchPalette"), { ssr: false });

type Launch = "waiting" | "closed" | "open";

/**
 * Stands in for the palette until it has loaded. A ⌘K or "open-cmdk" before then mounts it already
 * open; once mounted, the palette listens for those itself. The launcher listens until the palette says
 * it does, because its script takes a moment to arrive and a ⌘K in that moment must not be lost. What is typed after that ⌘K
 * is kept as well and handed to the palette as it opens, or a word typed straight on would lose its first letters.
 */
export default function PaletteLauncher() {
  const [launch, setLaunch] = useState<Launch>("waiting");
  const [listening, setListening] = useState(false);
  const [early] = useState(earlyWords);

  useEffect(() => {
    if (listening) return;
    const open = () => {
      early.begin();
      setLaunch("open");
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        // The palette can be there and listening before this key has reached the end of its way, and would take it as the second ⌘K.
        event.stopImmediatePropagation();
        open();
      } else if (event.key === "Escape") {
        early.hand();
        setLaunch((now) => (now === "open" ? "closed" : now));
      } else if (early.take(event)) {
        // Before the page's own single keys (T for the theme, G to go somewhere) act on a letter of the search.
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener("open-cmdk", open);
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("open-cmdk", open);
    };
  }, [listening, early]);

  useEffect(() => {
    const load = () => {
      setLaunch((now) => (now === "waiting" ? "closed" : now));
      // A post opened from the palette is not reached for by its link first (`PageLinks`).
      askForCodeFont();
    };
    return whenIdle(load, 2500);
  }, []);

  return launch === "waiting" ? null : <SearchPalette openedByLauncher={launch === "open"} typedEarly={early.hand} onListening={setListening} />;
}
