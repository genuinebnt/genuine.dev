"use client";

import { useEffect } from "react";
import { BROWSER_COLOR_ATTRIBUTES, syncBrowserColor } from "../lib/browserColor";

/** Keeps the browser bar the colour of the page: follows light/dark, the Appearance settings and a topic page's accent. */
export default function BrowserColor() {
  useEffect(() => {
    syncBrowserColor();
    const observer = new MutationObserver(syncBrowserColor);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: BROWSER_COLOR_ATTRIBUTES });
    return () => observer.disconnect();
  }, []);
  return null;
}
