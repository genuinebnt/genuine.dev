"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";

// The palette (search, the calculator and converters, commands, the owner's Ask) is a large part of
// every page's script and nobody needs it before pressing ⌘K, so it arrives once the page is idle.
const SearchPalette = dynamic(() => import("./SearchPalette"), { ssr: false });

type Launch = "waiting" | "loading" | "open";

/**
 * Stands in for the palette until it is on the page. A ⌘K or "open-cmdk" before then mounts it already open, also while its code is
 * still on the way: on a slow connection that takes seconds, and a tap on Search in them must not be lost. From then on the palette
 * listens for those itself.
 */
export default function PaletteLauncher() {
  const [launch, setLaunch] = useState<Launch>("waiting");
  const [mounted, setMounted] = useState(false);
  const noteMounted = useCallback(() => setMounted(true), []);

  useEffect(() => {
    if (mounted) return;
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
  }, [mounted]);

  useEffect(() => {
    const load = () => setLaunch((now) => (now === "waiting" ? "loading" : now));
    // Safari has no requestIdleCallback.
    const hasIdle = "requestIdleCallback" in window;
    const idle = hasIdle ? window.requestIdleCallback(load) : window.setTimeout(load, 2500);
    return () => {
      if (hasIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);

  return launch === "waiting" ? null : <SearchPalette openedByLauncher={launch === "open"} onMounted={noteMounted} />;
}
