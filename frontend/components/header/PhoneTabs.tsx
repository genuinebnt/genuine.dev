"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import type { PhoneTab } from "../../lib/navigation";
import { followPhonePages, onPhonePages, pillAt, readPhonePages } from "../../lib/phonePages";

const none = () => null;

/**
 * An area's tabs on a phone. Where the page holds the tabs' pages side by side, one tinted pill goes with the finger from tab to
 * tab; elsewhere they are links to the area's page, open on that tab.
 */
export function PhoneTabs({ tabs: plain, current, color }: { tabs: PhoneTab[]; current: number; color: string }) {
  const pages = useSyncExternalStore(onPhonePages, readPhonePages, none);
  const tabs = pages?.tabs ?? plain;
  const at = pages?.at ?? current;
  const strip = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const names = tabs.map((tab) => `${tab.label}${tab.count ?? ""}`).join("|");

  const place = (to: number, held: boolean) => {
    const box = strip.current;
    const mark = pill.current;
    if (!box || !mark) return;
    const spans = Array.from(box.querySelectorAll<HTMLElement>(":scope > a"), (tab) => ({ left: tab.offsetLeft, width: tab.offsetWidth }));
    const span = pillAt(spans, to);
    if (!span) return;
    mark.style.transform = `translateX(${span.left}px)`;
    mark.style.inlineSize = `${span.width}px`;
    if (held) mark.dataset.held = "";
    else delete mark.dataset.held;
    box.scrollTo({ left: span.left + span.width / 2 - box.clientWidth / 2, behavior: "instant" });
  };

  useLayoutEffect(() => {
    place(at, false);
    let stale = false;
    // The mono font arrives after the first paint and widens every tab.
    void document.fonts.ready.then(() => !stale && place(at, false));
    return () => {
      stale = true;
    };
  }, [at, names]);
  useEffect(() => followPhonePages(place), []);

  return (
    <div className="pht" ref={strip} style={{ "--c": color } as CSSProperties}>
      <span className="pht-pill" ref={pill} aria-hidden="true" />
      {tabs.map((tab, index) => (
        <Link
          key={tab.href}
          className={index === at ? "on" : undefined}
          href={tab.href}
          aria-current={index === at ? "page" : undefined}
          onClick={(event) => {
            if (!pages || event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            pages.go(index);
          }}
        >
          {tab.label}
          {tab.count !== undefined && <small>{tab.count}</small>}
        </Link>
      ))}
    </div>
  );
}
