"use client";

import { useEffect } from "react";
import { ringIcon } from "../../lib/tabRing";
import { useScrollProgress } from "../../lib/useReadingPosition";

/** The icon is 16 to 32 pixels wide: a smaller step is not seen, and each one is a picture to draw and for the browser to read. */
const STEP = 4;

/** Swaps the tab's icon for the progress ring while a post is open and puts the page's own icon back after (M268). */
export function TabRing() {
  const percent = useScrollProgress("", STEP);

  useEffect(() => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')];
    if (links.length === 0) return;
    const originals = links.map((link) => ({ href: link.href, type: link.type, sizes: link.getAttribute("sizes") }));
    return () => {
      links.forEach((link, i) => {
        link.href = originals[i].href;
        link.type = originals[i].type;
        if (originals[i].sizes) link.setAttribute("sizes", originals[i].sizes as string);
      });
    };
  }, []);

  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    const url = ringIcon(percent, {
      track: styles.getPropertyValue("--line").trim() || "#999",
      fill: styles.getPropertyValue("--acc").trim() || "#7b61ff",
    });
    if (!url) return;
    for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) {
      link.type = "image/png";
      link.setAttribute("sizes", "32x32");
      link.href = url;
    }
  }, [percent]);

  return null;
}
