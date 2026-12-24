"use client";

import { useEffect, useRef } from "react";
import { BROWSER_COLOR_ATTRIBUTES, syncBrowserColor } from "../lib/browserColor";

/** Keeps the browser bar the colour of the page: follows light/dark, the Appearance settings and a topic page's accent. */
export default function BrowserColor() {
  const probe = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const sync = () => probe.current && syncBrowserColor(probe.current);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: BROWSER_COLOR_ATTRIBUTES });
    return () => observer.disconnect();
  }, []);
  return <span ref={probe} hidden style={{ background: "var(--bg)", color: "var(--acc)" }} />;
}
