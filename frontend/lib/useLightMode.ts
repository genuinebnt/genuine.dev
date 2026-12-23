"use client";

import { useEffect, useState } from "react";
import { isLightTheme } from "./theme";

/** Whether the page is light, whichever theme family it wears; follows every switch. False until the page has mounted. */
export function useLightMode(): boolean {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const sync = () => setLight(isLightTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return light;
}
