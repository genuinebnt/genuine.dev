"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { askForCodeFont } from "../../lib/codeFont";
import { leadsToPage, navigatesInPlace } from "../../lib/navMotion";
import { MEANS_IT_AFTER_MS, WHOLE_PAGE, connectionHint, mayReadAhead } from "../../lib/readAhead";

const PLAIN_PRESS = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

const linkUnder = (event: Event) => (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]") ?? null;
const opensPageHere = (link: HTMLAnchorElement, press = PLAIN_PRESS) =>
  leadsToPage(new URL(link.href).pathname) && navigatesInPlace(press, { href: link.href, target: link.target, download: link.hasAttribute("download") }, window.location);

/**
 * Makes the next page quick, whichever link leads to it.
 *
 * It asks for the page as soon as someone reaches for the link: a mouse that rests on it, a finger that touches it, the keyboard's
 * focus. The way to the server and back then runs before the press and not after it. And a plain link, as an article's own text has
 * them, changes the page in place like every other one, where the browser would load the whole site again.
 */
export default function PageLinks() {
  const router = useRouter();

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // In the admin a plain link is one on purpose: it asks about unsaved words before it leaves, or stands in a text being written.
      const link = event.defaultPrevented || window.location.pathname.startsWith("/admin") ? null : linkUnder(event);
      if (!link || !opensPageHere(link, event)) return;
      event.preventDefault();
      router.push(link.href);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [router]);

  useEffect(() => {
    if (!mayReadAhead(connectionHint())) return;
    let reached: HTMLAnchorElement | null = null;
    let timer = 0;
    const fetchPage = (link: HTMLAnchorElement) => {
      if (!opensPageHere(link)) return;
      router.prefetch(link.href, WHOLE_PAGE);
      askForCodeFont();
    };
    // Crossing a link on the way to another is not reaching for it.
    const onReach = (event: Event) => {
      const link = linkUnder(event);
      if (link === reached) return;
      reached = link;
      window.clearTimeout(timer);
      if (link) timer = window.setTimeout(() => fetchPage(link), MEANS_IT_AFTER_MS);
    };
    const onPress = (event: Event) => {
      window.clearTimeout(timer);
      const link = linkUnder(event);
      if (link) fetchPage(link);
    };

    const quietly = { capture: true, passive: true };
    document.addEventListener("pointerover", onReach, quietly);
    document.addEventListener("focusin", onReach, quietly);
    document.addEventListener("pointerdown", onPress, quietly);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", onReach, quietly);
      document.removeEventListener("focusin", onReach, quietly);
      document.removeEventListener("pointerdown", onPress, quietly);
    };
  }, [router]);

  return null;
}
